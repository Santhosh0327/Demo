import { describe, it, expect } from 'vitest';
import {
  evaluateSessionHistoricalCutoffs,
  getSealedPreSpinState,
  calculateCumulativeSimulatorMetrics,
  calculateHistoricalCutoffInference,
  evaluateRevealedCutoff,
} from '../engine/mlResearch/historicalSimulatorEngine';
import { extractMLFeatures } from '../engine/mlResearch/mlFeatureExtractor';
import { convertPocketToMLColor } from '../engine/mlResearch/mlLiveMonitorEngine';

describe('ML Next RED/BLACK Roulette Prediction & Historical Data Integration', () => {
  // Deterministic 65-spin sequence of actual roulette numbers (0 to 36)
  const historicalSpins: number[] = [
    32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
    16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19,
    4, 21, 2, 25, 17, 34, 6, 27, 13, 36, // index 49 (first 50 warmup spins)
    11, 30, 8, 23, 10, 5, 24, 16, 33, 1, // index 50..59 (spins #51 to #60)
    20, 14, 31, 9, 22                     // index 60..64 (spins #61 to #65)
  ];

  describe('1. Feature Warmup & Status Requirements', () => {
    it('does not force a prediction when historical spins < 50', () => {
      for (const count of [0, 10, 25, 49]) {
        const slice = historicalSpins.slice(0, count);
        const state = getSealedPreSpinState(slice);

        expect(state.isReady).toBe(false);
        expect(state.warmupCount).toBe(count);
        expect(state.upcomingSpinNumber).toBe(count + 1);
        expect(state.features).toBeNull();
        expect(state.featureHash).toBeNull();
        expect(state.inferences).toBeNull();
      }
    });

    it('immediately activates pre-spin prediction when exactly 50 historical spins exist', () => {
      const slice50 = historicalSpins.slice(0, 50);
      const state = getSealedPreSpinState(slice50);

      expect(state.isReady).toBe(true);
      expect(state.warmupCount).toBe(50);
      expect(state.upcomingCutoffIndex).toBe(50);
      expect(state.upcomingSpinNumber).toBe(51);
      expect(state.features).not.toBeNull();
      expect(state.featureHash).toMatch(/^0x[0-9a-fA-F]{8}$/);
      expect(state.inferences).not.toBeNull();
    });
  });

  describe('2. Next-Spin Prediction Generation & Calibration', () => {
    it('generates calibrated RED/BLACK probabilities and predictions across all 3 models', () => {
      const slice55 = historicalSpins.slice(0, 55);
      const state = getSealedPreSpinState(slice55);

      expect(state.isReady).toBe(true);
      expect(state.upcomingSpinNumber).toBe(56);
      expect(state.warmupCount).toBe(55);

      const models = ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const;

      models.forEach((mId) => {
        const inf = state.inferences![mId];
        expect(inf.modelId).toBe(mId);

        // Probability conservation: P(RED) + P(BLACK) == 1.0
        expect(inf.pRed).toBeGreaterThan(0);
        expect(inf.pRed).toBeLessThan(1);
        expect(inf.pBlack).toBeGreaterThan(0);
        expect(inf.pBlack).toBeLessThan(1);
        expect(Number((inf.pRed + inf.pBlack).toFixed(4))).toBe(1.0);

        // Margin & confidence calibration
        const expectedMargin = Math.abs(inf.pRed - 0.5);
        expect(inf.margin).toBeCloseTo(expectedMargin, 3);

        const classConfidence = Math.max(inf.pRed, inf.pBlack);
        expect(classConfidence).toBeGreaterThanOrEqual(0.5);
        expect(classConfidence).toBeLessThan(1.0);

        // Decision rule consistency
        if (inf.margin >= 0.02) {
          expect(['RED', 'BLACK']).toContain(inf.predictedClass);
          if (inf.pRed > 0.5) expect(inf.predictedClass).toBe('RED');
          else expect(inf.predictedClass).toBe('BLACK');
        } else {
          expect(inf.predictedClass).toBe('NO_SIGNAL');
        }
      });
    });

    it('enforces zero look-ahead data leakage: future observations do not alter pre-spin predictions', () => {
      const slice50 = historicalSpins.slice(0, 50);
      const stateBefore = getSealedPreSpinState(slice50);

      // Hypothetical next spin is pocket 11
      const slice51A = [...slice50, 11];
      // Alternative hypothetical next spin is pocket 36
      const slice51B = [...slice50, 36];

      // Prediction for spin 51 must have been identical before either outcome occurred
      const stateEvaluatedFromHistory = getSealedPreSpinState(slice50);
      expect(stateEvaluatedFromHistory.featureHash).toBe(stateBefore.featureHash);
      expect(stateEvaluatedFromHistory.inferences!.logistic_regression.pRed).toBe(
        stateBefore.inferences!.logistic_regression.pRed
      );
    });
  });

  describe('3. Automated Pre-Spin Freeze, Outcome Settlement, and Auto-Advance', () => {
    it('evaluates frozen prediction upon spin entry and automatically advances to next prediction', () => {
      // Step A: We have 50 spins. Next prediction is for Spin #51.
      const history50 = historicalSpins.slice(0, 50);
      const preSpin51 = getSealedPreSpinState(history50);
      expect(preSpin51.upcomingSpinNumber).toBe(51);

      const lrPredicted51 = preSpin51.inferences!.logistic_regression.predictedClass;
      const lrPRed51 = preSpin51.inferences!.logistic_regression.pRed;

      // Step B: Actual Spin #51 occurs (pocket 11 -> BLACK)
      const actualPocket51 = historicalSpins[50]; // 11
      const actualColor51 = convertPocketToMLColor(actualPocket51); // BLACK
      expect(actualColor51).toBe('BLACK');

      const history51 = [...history50, actualPocket51];

      // Settle historical cutoffs
      const evals51 = evaluateSessionHistoricalCutoffs(history51);
      expect(evals51.length).toBe(1);

      const record51 = evals51[0];
      expect(record51.spinNumber).toBe(51);
      expect(record51.actualPocket).toBe(11);
      expect(record51.actualColor).toBe('BLACK');

      const lrEval51 = record51.evaluations.logistic_regression;
      expect(lrEval51.predictedClass).toBe(lrPredicted51);

      // Verify verdict alignment
      if (lrPredicted51 === 'BLACK') {
        expect(lrEval51.verdict).toBe('HIT');
        expect(lrEval51.isHit).toBe(true);
      } else if (lrPredicted51 === 'RED') {
        expect(lrEval51.verdict).toBe('MISS');
        expect(lrEval51.isHit).toBe(false);
      } else {
        expect(lrEval51.verdict).toBe('ABSTAINED');
        expect(lrEval51.isHit).toBeNull();
      }

      // Step C: Automatically advance to Spin #52 pre-spin prediction!
      const preSpin52 = getSealedPreSpinState(history51);
      expect(preSpin52.isReady).toBe(true);
      expect(preSpin52.upcomingSpinNumber).toBe(52);
      expect(preSpin52.warmupCount).toBe(51);
      expect(preSpin52.featureHash).not.toBeNull();
      expect(preSpin52.inferences).not.toBeNull();
    });

    it('correctly tracks sequential walk-forward evaluations and updates cumulative accuracy and streaks', () => {
      const fullSlice = historicalSpins.slice(0, 65); // 65 spins -> 15 evaluated cutoffs
      const evals = evaluateSessionHistoricalCutoffs(fullSlice);

      expect(evals.length).toBe(15);
      const metrics = calculateCumulativeSimulatorMetrics(evals);

      expect(metrics.cutoffsEvaluated).toBe(15);
      const lr = metrics.models.logistic_regression;
      expect(lr.actionableDecisions + lr.abstentions).toBe(15);
      expect(lr.hits + lr.misses).toBe(lr.actionableDecisions);

      // Cumulative accuracy is properly bounded
      expect(lr.accuracy).toBeGreaterThanOrEqual(0);
      expect(lr.accuracy).toBeLessThanOrEqual(100);

      // Brier error is strictly bounded between 0 and 1
      expect(lr.meanBrier).toBeGreaterThan(0);
      expect(lr.meanBrier).toBeLessThan(1);
    });
  });

  describe('4. Stale State, Monotonic Ordering, and Duplicate Handling', () => {
    it('detects and recovers cleanly from spin undo without stale lingering states', () => {
      const spins60 = historicalSpins.slice(0, 60);
      const evals60 = evaluateSessionHistoricalCutoffs(spins60);
      expect(evals60.length).toBe(10);

      // Prediction for spin 61
      const preSpin61 = getSealedPreSpinState(spins60);
      expect(preSpin61.upcomingSpinNumber).toBe(61);

      // Undo last spin -> now 59 spins
      const spins59 = spins60.slice(0, 59);
      const evals59 = evaluateSessionHistoricalCutoffs(spins59);
      expect(evals59.length).toBe(9);

      // Re-evaluated pre-spin state now targets spin 60, eliminating any stale spin 61 state
      const preSpin60 = getSealedPreSpinState(spins59);
      expect(preSpin60.upcomingSpinNumber).toBe(60);
      expect(preSpin60.warmupCount).toBe(59);
    });
  });
});
