import { describe, it, expect } from 'vitest';
import {
  parseAndValidateSpinSequence,
  calculateHistoricalCutoffInference,
  evaluateRevealedCutoff,
  calculateCumulativeSimulatorMetrics,
} from '../engine/mlResearch/historicalSimulatorEngine';

describe('Interactive Historical Prediction Simulator Test Suite', () => {
  // Helper to generate a valid sequence of roulette numbers
  const generateNumberSequence = (count: number): number[] => {
    const pattern = [32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26, 0];
    const seq: number[] = [];
    for (let i = 0; i < count; i++) {
      seq.push(pattern[i % pattern.length]);
    }
    return seq;
  };

  describe('1. Input Validation & Parsing', () => {
    it('parses valid comma-separated and whitespace-delimited roulette numbers', () => {
      const input = '32, 15, 19, 4, 21, 2, 25, 0, 26, 35';
      const result = parseAndValidateSpinSequence(input);

      expect(result.validSpins.length).toBe(10);
      expect(result.validSpins[0]).toBe(32);
      expect(result.validSpins[9]).toBe(35);
      expect(result.zeroCount).toBe(1);
      expect(result.errors.length).toBe(0);
    });

    it('flags and rejects invalid numbers (>36, negative, or non-numeric)', () => {
      const input = '32, 99, -5, abc, 17, 0, 36';
      const result = parseAndValidateSpinSequence(input);

      expect(result.validSpins).toEqual([32, 17, 0, 36]);
      expect(result.errors.length).toBe(3);
      expect(result.errors[0]).toContain('99');
      expect(result.errors[1]).toContain('-5');
      expect(result.errors[2]).toContain('abc');
    });

    it('requires at least 51 spins for interactive simulation (50 warmup + 1 target)', () => {
      const shortInput = generateNumberSequence(50).join(', ');
      const shortResult = parseAndValidateSpinSequence(shortInput);
      expect(shortResult.isValid).toBe(false);

      const validLengthInput = generateNumberSequence(51).join(', ');
      const validResult = parseAndValidateSpinSequence(validLengthInput);
      expect(validResult.isValid).toBe(true);
      expect(validResult.validSpins.length).toBe(51);
    });
  });

  describe('2. Chronological Integrity & Look-Ahead Protection', () => {
    it('preserves exact chronological order of parsed observations', () => {
      const original = [7, 28, 12, 35, 3, 26, 0, 32, 15, 19];
      const result = parseAndValidateSpinSequence(original.join(', '));
      expect(result.validSpins).toEqual(original);
    });

    it('guarantees that modifying future observations leaves pre-spin cutoff features unchanged', () => {
      const baseSpins = generateNumberSequence(60);
      const cutoff = 50;

      // Inference on base sequence
      const resBase = calculateHistoricalCutoffInference(baseSpins, cutoff);

      // Create mutated sequence altering future spins (index 51 to 59)
      const mutatedSpins = [...baseSpins];
      mutatedSpins[55] = 0;
      mutatedSpins[58] = 0;

      const resMutated = calculateHistoricalCutoffInference(mutatedSpins, cutoff);

      // Pre-spin feature vector and hash must be 100% identical
      expect(resBase.featureHash).toBe(resMutated.featureHash);
      expect(resBase.features).toEqual(resMutated.features);
      expect(resBase.inferences.logistic_regression.pRed).toBe(resMutated.inferences.logistic_regression.pRed);
    });
  });

  describe('3. Genuine Model Inference (Non-Hardcoded Probabilities)', () => {
    it('generates genuine normalized probabilities in [0, 1] summing to 1.0', () => {
      const spins = generateNumberSequence(70);
      const cutoff = 55;
      const res = calculateHistoricalCutoffInference(spins, cutoff, 0.02);

      const models = ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const;
      models.forEach((mId) => {
        const inf = res.inferences[mId];
        expect(inf.pRed).toBeGreaterThan(0.0);
        expect(inf.pRed).toBeLessThan(1.0);
        expect(inf.pBlack).toBeGreaterThan(0.0);
        expect(inf.pBlack).toBeLessThan(1.0);
        expect(Number((inf.pRed + inf.pBlack).toFixed(4))).toBe(1.0);
        expect(inf.modelVersion).toBeDefined();
        expect(inf.trainingPartition).toContain('Train');
      });
    });

    it('calculates different probability distributions for contrasting historical runs', () => {
      // Sequence A: Heavy RED runs
      const seqRed = [...new Array(50).fill(1), 1, 1]; // Pocket 1 is RED
      const resRed = calculateHistoricalCutoffInference(seqRed, 50);

      // Sequence B: Heavy BLACK runs
      const seqBlack = [...new Array(50).fill(2), 2, 2]; // Pocket 2 is BLACK
      const resBlack = calculateHistoricalCutoffInference(seqBlack, 50);

      expect(resRed.inferences.logistic_regression.pRed).not.toBe(
        resBlack.inferences.logistic_regression.pRed
      );
      expect(resRed.featureHash).not.toBe(resBlack.featureHash);
    });
  });

  describe('4. Hidden-Outcome Reveal & Evaluation', () => {
    it('reveals hidden outcome and evaluates hits and misses correctly', () => {
      const spins = generateNumberSequence(60);
      const cutoff = 50;
      const inference = calculateHistoricalCutoffInference(spins, cutoff, 0.0); // force actionable decision

      const revealed = evaluateRevealedCutoff(inference);
      expect(revealed.actualPocket).toBe(spins[cutoff]);
      expect(revealed.spinNumber).toBe(cutoff + 1);

      const lrEval = revealed.evaluations.logistic_regression;
      expect(['HIT', 'MISS', 'ZERO_LOSS']).toContain(lrEval.verdict);
      expect(lrEval.brierError).toBeGreaterThanOrEqual(0.0);
      expect(lrEval.brierError).toBeLessThanOrEqual(1.0);
      expect(lrEval.logLoss).toBeGreaterThan(0.0);
    });

    it('explicitly handles ZERO outcomes as ZERO_LOSS (never a hit for color bets)', () => {
      const spins = generateNumberSequence(50);
      spins.push(0); // Cutoff 50 is ZERO
      spins.push(32);

      const inference = calculateHistoricalCutoffInference(spins, 50, 0.0); // force decision
      const revealed = evaluateRevealedCutoff(inference);

      expect(revealed.actualPocket).toBe(0);
      expect(revealed.actualColor).toBe('ZERO');

      const lrEval = revealed.evaluations.logistic_regression;
      expect(lrEval.verdict).toBe('ZERO_LOSS');
      expect(lrEval.isHit).toBe(false);
    });

    it('classifies low-margin predictions as ABSTAINED on ZERO without penalty', () => {
      const spins = generateNumberSequence(50);
      spins.push(0); // Cutoff 50 is ZERO
      spins.push(32);

      const inference = calculateHistoricalCutoffInference(spins, 50, 0.49); // force abstention
      const revealed = evaluateRevealedCutoff(inference);

      const lrEval = revealed.evaluations.logistic_regression;
      expect(lrEval.verdict).toBe('ABSTAINED');
      expect(lrEval.isHit).toBeNull();
    });
  });

  describe('5. Cumulative Multi-Cutoff Evaluation History', () => {
    it('computes cumulative accuracy, Brier score, and Wilson CIs across revealed cutoffs', () => {
      const spins = generateNumberSequence(70);
      const revealedList = [];

      // Evaluate 5 distinct cutoffs (50, 51, 52, 53, 54)
      for (let c = 50; c <= 54; c++) {
        const inf = calculateHistoricalCutoffInference(spins, c, 0.01);
        revealedList.push(evaluateRevealedCutoff(inf));
      }

      const summary = calculateCumulativeSimulatorMetrics(revealedList);
      expect(summary.cutoffsEvaluated).toBe(5);

      const lrStats = summary.models.logistic_regression;
      expect(lrStats.actionableDecisions + lrStats.abstentions).toBe(5);
      expect(lrStats.hits + lrStats.misses).toBe(lrStats.actionableDecisions);
      expect(lrStats.meanBrier).toBeGreaterThan(0.0);
      expect(lrStats.meanLogLoss).toBeGreaterThan(0.0);
      expect(lrStats.wilsonCi95[0]).toBeLessThanOrEqual(lrStats.wilsonCi95[1]);
    });
  });
});
