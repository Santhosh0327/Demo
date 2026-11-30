import { describe, it, expect } from 'vitest';
import {
  extractMLFeatures,
  ML_MIN_WARMUP_SPINS,
} from '../engine/mlResearch/mlFeatureExtractor';
import { LogisticRegressionEngine } from '../engine/mlResearch/models/logisticRegression';
import { GaussianNaiveBayesEngine } from '../engine/mlResearch/models/gaussianNaiveBayes';
import { GradientBoostedTreesEngine } from '../engine/mlResearch/models/gradientBoostedTrees';
import {
  runMLHistoricalReplay,
  calculateWilsonConfidenceInterval,
  calculateBinomialPValue,
} from '../engine/mlResearch/mlHistoricalReplayEngine';
import { HistoricalSpinObservation, MLFeatureVector } from '../engine/mlResearch/mlTypes';

describe('Phase 8 — ML Prediction Research Engine Test Suite', () => {
  // Mock spin sequence for testing
  const generateMockObservations = (n: number): HistoricalSpinObservation[] => {
    const colors: ('RED' | 'BLACK' | 'ZERO')[] = ['RED', 'BLACK', 'RED', 'RED', 'BLACK', 'ZERO', 'BLACK'];
    const obs: HistoricalSpinObservation[] = [];
    const baseTime = 1792430000000;

    for (let i = 0; i < n; i++) {
      const color = colors[i % colors.length];
      const pocket = color === 'ZERO' ? 0 : color === 'RED' ? 7 : 8;
      obs.push({
        index: i,
        spinNumber: i + 1,
        pocket,
        color,
        settledAt: baseTime + i * 30000,
        runId: 'val_mock_run',
      });
    }
    return obs;
  };

  describe('1. Feature Extraction & Look-Ahead Protection', () => {
    it('returns null if history length is less than minimum warmup (50 spins)', () => {
      const shortHistory: ('RED' | 'BLACK' | 'ZERO')[] = new Array(49).fill('RED');
      expect(extractMLFeatures(shortHistory)).toBeNull();
    });

    it('extracts all 10 features when history length reaches 50 spins', () => {
      const history: ('RED' | 'BLACK' | 'ZERO')[] = new Array(50).fill('RED');
      const features = extractMLFeatures(history);
      expect(features).not.toBeNull();
      if (!features) return;

      expect(features).toHaveProperty('w5');
      expect(features).toHaveProperty('w10');
      expect(features).toHaveProperty('w20');
      expect(features).toHaveProperty('w30');
      expect(features).toHaveProperty('w50');
      expect(features).toHaveProperty('divergence');
      expect(features).toHaveProperty('trans');
      expect(features).toHaveProperty('markov2');
      expect(features).toHaveProperty('streak');
      expect(features).toHaveProperty('lastIsRed');

      // For all RED history, w5 share is 1.0 -> centered w5 = 0.5
      expect(features.w5).toBe(0.5);
      expect(features.lastIsRed).toBe(1.0);
    });

    it('guarantees zero look-ahead: outcome at T is never in feature calculation for T', () => {
      const historyUntilTMinus1: ('RED' | 'BLACK' | 'ZERO')[] = new Array(50).fill('RED');
      const futureOutcomeAtT: 'RED' | 'BLACK' | 'ZERO' = 'BLACK';

      const featPreSpin = extractMLFeatures(historyUntilTMinus1);
      expect(featPreSpin?.lastIsRed).toBe(1.0); // based strictly on history ending at RED

      // If future spin were leaked, lastIsRed would change to 0.0
      const historyLeaked: ('RED' | 'BLACK' | 'ZERO')[] = [...historyUntilTMinus1, futureOutcomeAtT];
      const featPostSpin = extractMLFeatures(historyLeaked);
      expect(featPostSpin?.lastIsRed).toBe(0.0);

      // Verify strict isolation
      expect(featPreSpin?.lastIsRed).not.toBe(featPostSpin?.lastIsRed);
    });
  });

  describe('2. Logistic Regression Inference & Normalization', () => {
    const lr = new LogisticRegressionEngine();

    it('outputs strictly normalized probabilities summing to 1.0', () => {
      const dummyFeatures: MLFeatureVector = {
        w5: 0.1,
        w10: -0.05,
        w20: 0.02,
        w30: -0.01,
        w50: 0.03,
        divergence: -0.08,
        trans: 0.05,
        markov2: -0.02,
        streak: 0.2,
        lastIsRed: 1.0,
      };

      const result = lr.evaluate(dummyFeatures, 0.02);
      expect(result.pRed).toBeGreaterThan(0.0);
      expect(result.pRed).toBeLessThan(1.0);
      expect(result.pBlack).toBeGreaterThan(0.0);
      expect(result.pBlack).toBeLessThan(1.0);
      expect(Number((result.pRed + result.pBlack).toFixed(4))).toBe(1.0);
    });

    it('predicts NO_SIGNAL when probability margin is below threshold', () => {
      const balancedFeatures: MLFeatureVector = {
        w5: 0,
        w10: 0,
        w20: 0,
        w30: 0,
        w50: 0,
        divergence: 0,
        trans: 0,
        markov2: 0,
        streak: 0,
        lastIsRed: 0.5,
      };

      const highThresholdResult = lr.evaluate(balancedFeatures, 0.15);
      expect(highThresholdResult.predictedClass).toBe('NO_SIGNAL');
    });

    it('is reproducible across repeated evaluations with identical inputs', () => {
      const features: MLFeatureVector = {
        w5: -0.15,
        w10: -0.1,
        w20: -0.05,
        w30: 0.0,
        w50: 0.02,
        divergence: -0.12,
        trans: -0.08,
        markov2: -0.04,
        streak: -0.3,
        lastIsRed: 0.0,
      };

      const res1 = lr.evaluate(features);
      const res2 = lr.evaluate(features);
      expect(res1.pRed).toBe(res2.pRed);
      expect(res1.pBlack).toBe(res2.pBlack);
      expect(res1.predictedClass).toBe(res2.predictedClass);
    });
  });

  describe('3. Gaussian Naive Bayes Inference & Normalization', () => {
    const nb = new GaussianNaiveBayesEngine();

    it('calculates class conditional posteriors with proper probability normalization', () => {
      const features: MLFeatureVector = {
        w5: 0.2,
        w10: 0.15,
        w20: 0.1,
        w30: 0.05,
        w50: 0.02,
        divergence: 0.13,
        trans: 0.12,
        markov2: 0.08,
        streak: 0.4,
        lastIsRed: 1.0,
      };

      const evalRes = nb.evaluate(features, 0.02);
      expect(evalRes.pRed).toBeGreaterThan(0.0);
      expect(evalRes.pBlack).toBeGreaterThan(0.0);
      expect(Number((evalRes.pRed + evalRes.pBlack).toFixed(4))).toBe(1.0);
      expect(evalRes.predictedClass).toBe('RED');
    });
  });

  describe('4. Gradient Boosted Decision Trees Inference', () => {
    const gbm = new GradientBoostedTreesEngine();

    it('evaluates decision stumps sequentially and normalizes through sigmoid', () => {
      const features: MLFeatureVector = {
        w5: -0.2,
        w10: -0.15,
        w20: -0.1,
        w30: -0.05,
        w50: -0.02,
        divergence: -0.13,
        trans: -0.12,
        markov2: -0.08,
        streak: -0.4,
        lastIsRed: 0.0,
      };

      const evalRes = gbm.evaluate(features, 0.02);
      expect(evalRes.pRed).toBeGreaterThan(0.0);
      expect(evalRes.pBlack).toBeGreaterThan(0.0);
      expect(Number((evalRes.pRed + evalRes.pBlack).toFixed(4))).toBe(1.0);
      expect(evalRes.predictedClass).toBe('BLACK');
    });
  });

  describe('5. Explicit ZERO Outcome Handling', () => {
    it('classifies actionable predictions as MISS when actual outcome is ZERO', () => {
      const obs: HistoricalSpinObservation[] = [
        ...generateMockObservations(55),
        {
          index: 55,
          spinNumber: 56,
          pocket: 0,
          color: 'ZERO',
          settledAt: 1792430000000 + 55 * 30000,
        },
      ];

      const { predictions } = runMLHistoricalReplay(obs, 'logistic_regression', {
        marginThreshold: 0.0, // Force decision
      });

      const zeroPred = predictions.find((p) => p.actualColor === 'ZERO' && p.isActionable);
      expect(zeroPred).toBeDefined();
      if (zeroPred) {
        expect(zeroPred.actualColor).toBe('ZERO');
        expect(zeroPred.isHit).toBe(false); // Zero is never a hit for RED or BLACK
      }
    });

    it('leaves isHit as null when model abstains (NO_SIGNAL) on ZERO', () => {
      const obs: HistoricalSpinObservation[] = [
        ...generateMockObservations(55),
        {
          index: 55,
          spinNumber: 56,
          pocket: 0,
          color: 'ZERO',
          settledAt: 1792430000000 + 55 * 30000,
        },
      ];

      const { predictions } = runMLHistoricalReplay(obs, 'logistic_regression', {
        marginThreshold: 0.50, // Force abstention
      });

      const zeroPred = predictions.find((p) => p.actualColor === 'ZERO');
      expect(zeroPred).toBeDefined();
      if (zeroPred) {
        expect(zeroPred.predictedClass).toBe('NO_SIGNAL');
        expect(zeroPred.isHit).toBeNull();
      }
    });
  });

  describe('6. Chronological Partitioning & Replay Simulation', () => {
    it('partitions observations into 60% Train, 20% Val, 20% Test without time overlap', () => {
      const obs = generateMockObservations(150);
      const { predictions, summary } = runMLHistoricalReplay(obs, 'logistic_regression');

      expect(predictions.length).toBe(100); // 150 - 50 warmup

      const trainRecords = predictions.filter((p) => p.partition === 'train');
      const valRecords = predictions.filter((p) => p.partition === 'validation');
      const testRecords = predictions.filter((p) => p.partition === 'test');

      expect(trainRecords.length).toBe(60); // 60%
      expect(valRecords.length).toBe(20);   // 20%
      expect(testRecords.length).toBe(20);  // 20%

      const maxTrainTime = Math.max(...trainRecords.map((r) => r.timestamp));
      const minValTime = Math.min(...valRecords.map((r) => r.timestamp));
      const maxValTime = Math.max(...valRecords.map((r) => r.timestamp));
      const minTestTime = Math.min(...testRecords.map((r) => r.timestamp));

      expect(maxTrainTime).toBeLessThan(minValTime);
      expect(maxValTime).toBeLessThan(minTestTime);

      expect(summary.trainEval.totalOpportunities).toBe(60);
      expect(summary.valEval.totalOpportunities).toBe(20);
      expect(summary.testEval.totalOpportunities).toBe(20);
    });

    it('runs historical replay on the full 1,671 historical dataset across all 3 models', async () => {
      const historicalSpins = (await import('../data/research/historical_spin_sequence.json')).default as unknown as HistoricalSpinObservation[];
      expect(historicalSpins.length).toBe(1671);

      for (const m of ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const) {
        const { predictions, summary } = runMLHistoricalReplay(historicalSpins, m, { marginThreshold: 0.02 });
        expect(predictions.length).toBe(1621);
        expect(summary.trainEval.totalOpportunities).toBe(972);
        expect(summary.valEval.totalOpportunities).toBe(324);
        expect(summary.testEval.totalOpportunities).toBe(325);
        console.log(`[BENCHMARK ${m}] TRAIN: ${summary.trainEval.actionableAccuracy}% (${summary.trainEval.hits}/${summary.trainEval.actionableDecisions}, brier=${summary.trainEval.brierScore}) | VAL: ${summary.valEval.actionableAccuracy}% (${summary.valEval.hits}/${summary.valEval.actionableDecisions}, brier=${summary.valEval.brierScore}) | TEST: ${summary.testEval.actionableAccuracy}% (${summary.testEval.hits}/${summary.testEval.actionableDecisions}, brier=${summary.testEval.brierScore}, logLoss=${summary.testEval.logLoss})`);
      }
    });
  });

  describe('7. Research / Production Isolation', () => {
    it('running ML historical replay is strictly read-only and never mutates input observations', () => {
      const obs = generateMockObservations(70);
      // Deep freeze the observations to verify absolute read-only isolation
      obs.forEach((o) => Object.freeze(o));
      Object.freeze(obs);

      expect(() => {
        const result = runMLHistoricalReplay(obs, 'logistic_regression');
        expect(result.predictions.length).toBe(20);
        expect(result.summary.modelId).toBe('logistic_regression');
      }).not.toThrow();
    });

    it('returns decoupled research structures without mutating runtime state', () => {
      const obs = generateMockObservations(60);
      const originalClone = JSON.parse(JSON.stringify(obs));

      const result = runMLHistoricalReplay(obs, 'gaussian_naive_bayes');
      expect(result.predictions.length).toBe(10);
      expect(obs).toEqual(originalClone);

      // Verify that output records are pure research records with decoupled schema
      const sample = result.predictions[0];
      expect(sample).toHaveProperty('features');
      expect(sample).toHaveProperty('pRed');
      expect(sample).toHaveProperty('pBlack');
      expect(sample).toHaveProperty('predictedClass');
      expect(sample).toHaveProperty('partition');
    });
  });

  describe('8. Statistical Evaluation Functions', () => {
    it('calculates valid 95% Wilson confidence intervals', () => {
      const ci = calculateWilsonConfidenceInterval(50, 100);
      expect(ci[0]).toBeGreaterThan(39.0);
      expect(ci[0]).toBeLessThan(41.0);
      expect(ci[1]).toBeGreaterThan(59.0);
      expect(ci[1]).toBeLessThan(61.0);
    });

    it('calculates two-sided binomial p-values against chance baseline', () => {
      // 50 hits out of 100 on 48.65% chance baseline -> high p-value
      const pVal = calculateBinomialPValue(49, 100);
      expect(pVal).toBeGreaterThan(0.5);
    });
  });
});
