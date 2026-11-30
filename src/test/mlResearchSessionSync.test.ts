import { describe, it, expect, beforeEach } from 'vitest';
import {
  evaluateSessionHistoricalCutoffs,
  getSealedPreSpinState,
  calculateCumulativeSimulatorMetrics,
} from '../engine/mlResearch/historicalSimulatorEngine';
import { useRouletteStore } from '../store/useRouletteStore';
import { SpinItem } from '../types/roulette';

describe('ML Research Panel — Automatic Session Sync and Evaluation Workflow', () => {
  // Deterministic 60-spin sequence
  const sample60 = [
    32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
    16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19,
    4, 21, 2, 25, 17, 34, 6, 27, 13, 36, // index 49 (50th spin)
    11, 30, 8, 23, 10, 5, 24, 16, 33, 1   // index 50 to 59 (10 additional spins)
  ];

  describe('Workflow Step 1 & 2: Single Source of Truth & Session Reading', () => {
    it('automatically reads and preserves chronological order from session spins', () => {
      const spinsSlice = sample60.slice(0, 50);
      const preSpin = getSealedPreSpinState(spinsSlice);

      // At exactly 50 warmup spins, pre-spin features are ready for cutoff #50 (spin #51)
      expect(preSpin.isReady).toBe(true);
      expect(preSpin.warmupCount).toBe(50);
      expect(preSpin.upcomingCutoffIndex).toBe(50);
      expect(preSpin.upcomingSpinNumber).toBe(51);
      expect(preSpin.features).not.toBeNull();
      expect(preSpin.featureHash).toBeDefined();

      // No evaluated records yet because no outcomes beyond cutoff 50 have occurred
      const evaluations = evaluateSessionHistoricalCutoffs(spinsSlice);
      expect(evaluations.length).toBe(0);
    });

    it('requires at least 50 observations before pre-spin feature extraction unlocks', () => {
      const under50 = sample60.slice(0, 49);
      const preSpin = getSealedPreSpinState(under50);

      expect(preSpin.isReady).toBe(false);
      expect(preSpin.warmupCount).toBe(49);
      expect(preSpin.features).toBeNull();

      const evaluations = evaluateSessionHistoricalCutoffs(under50);
      expect(evaluations.length).toBe(0);
    });
  });

  describe('Workflow Step 3: One-Time Research Initialization & Benchmarks', () => {
    it('initializes ML models and verifies reference benchmark metrics', () => {
      const preSpin = getSealedPreSpinState(sample60.slice(0, 55));
      expect(preSpin.isReady).toBe(true);
      expect(preSpin.inferences).not.toBeNull();

      const lr = preSpin.inferences!.logistic_regression;
      const nb = preSpin.inferences!.gaussian_naive_bayes;
      const gbm = preSpin.inferences!.gradient_boosted_trees;

      expect(lr.modelVersion).toContain('1.0');
      expect(nb.modelVersion).toContain('1.0');
      expect(gbm.modelVersion).toContain('1.0');

      // Normalized probabilities summing to 1.0
      expect(Number((lr.pRed + lr.pBlack).toFixed(4))).toBe(1.0);
      expect(Number((nb.pRed + nb.pBlack).toFixed(4))).toBe(1.0);
      expect(Number((gbm.pRed + gbm.pBlack).toFixed(4))).toBe(1.0);
    });
  });

  describe('Workflow Step 4 & 5: Automatic Real-Time Updates On New Spin Entry', () => {
    it('automatically generates new historical evaluation when a new spin is added', () => {
      // 55 spins initially -> evaluated cutoffs: 50, 51, 52, 53, 54 (5 cutoffs)
      const currentSpins = sample60.slice(0, 55);
      const evals55 = evaluateSessionHistoricalCutoffs(currentSpins);
      expect(evals55.length).toBe(5);
      expect(evals55[0].cutoffIndex).toBe(50);
      expect(evals55[4].cutoffIndex).toBe(54);

      // Now add 56th spin (sample60[55] = 5)
      const updatedSpins = [...currentSpins, sample60[55]];
      const evals56 = evaluateSessionHistoricalCutoffs(updatedSpins);

      // Automatically updates to 6 cutoffs without manual regeneration
      expect(evals56.length).toBe(6);
      expect(evals56[5].cutoffIndex).toBe(55);
      expect(evals56[5].actualPocket).toBe(sample60[55]);
      expect(evals56[5].spinNumber).toBe(56);

      // Previous 5 evaluations remain 100% identical
      for (let i = 0; i < 5; i++) {
        expect(evals56[i].featureHash).toBe(evals55[i].featureHash);
        expect(evals56[i].actualPocket).toBe(evals55[i].actualPocket);
        expect(evals56[i].evaluations.logistic_regression.verdict).toBe(
          evals55[i].evaluations.logistic_regression.verdict
        );
      }
    });
  });

  describe('Workflow Step 6 & 7: Reconciling Corrections and Undo Operations', () => {
    it('correctly prunes the latest evaluation when undoing the last spin', () => {
      const spins60 = [...sample60];
      const evals60 = evaluateSessionHistoricalCutoffs(spins60);
      expect(evals60.length).toBe(10); // cutoffs 50 to 59

      // Undo last spin (pop spin 60)
      const spins59 = spins60.slice(0, 59);
      const evals59 = evaluateSessionHistoricalCutoffs(spins59);

      // Automatically reconciles to 9 cutoffs without duplicate records
      expect(evals59.length).toBe(9);
      expect(evals59[evals59.length - 1].cutoffIndex).toBe(58);

      // Preceding 9 cutoffs are preserved intact
      for (let i = 0; i < 9; i++) {
        expect(evals59[i].cutoffIndex).toBe(evals60[i].cutoffIndex);
        expect(evals59[i].featureHash).toBe(evals60[i].featureHash);
      }
    });

    it('correctly reconciles evaluations when a past spin is corrected', () => {
      const originalSpins = sample60.slice(0, 55);
      const originalEvals = evaluateSessionHistoricalCutoffs(originalSpins);

      // Correct spin at index 53 (pocket 23 -> changed to 0)
      const correctedSpins = [...originalSpins];
      correctedSpins[53] = 0;

      const correctedEvals = evaluateSessionHistoricalCutoffs(correctedSpins);
      expect(correctedEvals.length).toBe(originalEvals.length);

      // Cutoffs before index 53 (cutoffs 50, 51, 52) are completely unaffected
      for (let i = 0; i < 3; i++) {
        expect(correctedEvals[i].featureHash).toBe(originalEvals[i].featureHash);
        expect(correctedEvals[i].actualPocket).toBe(originalEvals[i].actualPocket);
      }

      // Cutoff 53 reflects the corrected actual outcome (0 -> ZERO_LOSS)
      expect(correctedEvals[3].actualPocket).toBe(0);
      expect(correctedEvals[3].actualColor).toBe('ZERO');
      expect(correctedEvals[3].evaluations.logistic_regression.verdict).toBe('ZERO_LOSS');

      // Cutoff 54 has modified feature vector because spin 53 preceding it changed
      expect(correctedEvals[4].featureHash).not.toBe(originalEvals[4].featureHash);
    });
  });

  describe('Workflow Step 8: Strict Non-Lookahead Invariant Protection', () => {
    it('guarantees that evaluation at cutoff t is sealed before spin t occurs and is unaffected by future spins', () => {
      const spins55 = sample60.slice(0, 55);
      const evals55 = evaluateSessionHistoricalCutoffs(spins55);

      // Evaluate with 10 additional future spins
      const spins65 = [...sample60, 26, 0, 32, 15, 19];
      const evals65 = evaluateSessionHistoricalCutoffs(spins65);

      // Check each of the first 5 cutoffs (50 to 54)
      for (let i = 0; i < 5; i++) {
        const e55 = evals55[i];
        const e65 = evals65[i];

        // Sealed features and predictions must be identical
        expect(e65.featureHash).toBe(e55.featureHash);
        expect(e65.cutoffIndex).toBe(e55.cutoffIndex);
        expect(e65.spinNumber).toBe(e55.spinNumber);
        expect(e65.actualPocket).toBe(e55.actualPocket);
        expect(e65.evaluations.logistic_regression.verdict).toBe(
          e55.evaluations.logistic_regression.verdict
        );
        expect(e65.evaluations.logistic_regression.brierError).toBe(
          e55.evaluations.logistic_regression.brierError
        );
        expect(e65.evaluations.gaussian_naive_bayes.verdict).toBe(
          e55.evaluations.gaussian_naive_bayes.verdict
        );
        expect(e65.evaluations.gradient_boosted_trees.verdict).toBe(
          e55.evaluations.gradient_boosted_trees.verdict
        );
      }
    });

    it('correctly computes cumulative metrics across evaluated session cutoffs', () => {
      const evals = evaluateSessionHistoricalCutoffs(sample60);
      const metrics = calculateCumulativeSimulatorMetrics(evals);

      expect(metrics.cutoffsEvaluated).toBe(10);
      const models = ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const;
      models.forEach((mId) => {
        const m = metrics.models[mId];
        expect(m.actionableDecisions + m.abstentions).toBe(10);
        expect(m.hits + m.misses).toBe(m.actionableDecisions);
        expect(m.accuracy).toBeGreaterThanOrEqual(0);
        expect(m.accuracy).toBeLessThanOrEqual(100);
        expect(m.meanBrier).toBeGreaterThan(0);
        expect(m.meanLogLoss).toBeGreaterThan(0);
      });
    });
  });
});
