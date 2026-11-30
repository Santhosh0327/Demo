import { describe, it, expect } from 'vitest';
import {
  computePatternChangeMetrics,
  computeModelReliabilityMetrics,
  evaluateAdaptiveWeightingExperiment,
  HistoricalPredictionSample,
} from '../engine/mlResearch/modelReliabilityMonitor';
import { observeAllRoulettePatterns } from '../engine/mlResearch/roulettePatternObservationEngine';
import { SpinItem } from '../types/roulette';

const createMockSpin = (pocket: string, idx: number): SpinItem => ({
  id: `spin_${idx}`,
  sessionId: 'test_session',
  number: pocket,
  timestamp: 1700000000000 + idx * 60000,
  source: 'manual',
});

describe('Model Reliability, Pattern Stability & Adaptive Weighting System', () => {
  describe('1. Pattern Change Monitoring & Binomial Test', () => {
    it('correctly classifies a balanced 15R / 15B sequence as RANDOM_VARIATION with |z| < 1.96', () => {
      // Alternating 1 (Red) and 2 (Black) for 30 spins
      const pockets = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? '1' : '2'));
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const metrics = computePatternChangeMetrics(spins, 3, 6, 30);

      expect(metrics.windowSize).toBe(30);
      expect(metrics.redCount).toBe(15);
      expect(metrics.blackCount).toBe(15);
      expect(metrics.zeroCount).toBe(0);
      expect(metrics.redPercentage).toBe(50.0);
      expect(Math.abs(metrics.zScore)).toBeLessThan(1.96);
      expect(metrics.pValue).toBeGreaterThan(0.05);
      expect(metrics.classification).toBe('RANDOM_VARIATION');
      expect(metrics.explanation).toContain('statistically consistent with random variation');
      expect(metrics.limitations).toContain('independent trials');
    });

    it('detects a statistically notable cluster when distribution deviates beyond random walk bounds', () => {
      // 26 Reds out of 30 spins
      const pockets = Array.from({ length: 30 }, (_, i) => (i < 26 ? '1' : '2'));
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const metrics = computePatternChangeMetrics(spins, 5, 6, 30);

      expect(metrics.redCount).toBe(26);
      expect(metrics.blackCount).toBe(4);
      expect(metrics.zScore).toBeGreaterThan(2.58);
      expect(metrics.pValue).toBeLessThan(0.01);
      expect(metrics.classification).toBe('SIGNIFICANT_CLUSTER');
      expect(metrics.explanation).toContain('Statistically notable cluster');
    });

    it('correctly reports unanimous vs split model disagreement ratio', () => {
      const pockets = Array.from({ length: 10 }, (_, i) => '1');
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      // Unanimous (6 Red, 0 Black)
      const unanimous = computePatternChangeMetrics(spins, 6, 6, 10);
      expect(unanimous.modelDisagreementRatio).toBe(0.0);
      expect(unanimous.agreementSummary).toContain('Unanimous Consensus');

      // Maximal Split (3 Red, 3 Black)
      const split = computePatternChangeMetrics(spins, 3, 6, 10);
      expect(split.modelDisagreementRatio).toBe(1.0);
      expect(split.agreementSummary).toContain('Split (3 RED vs 3 BLACK)');
    });
  });

  describe('2. Model Reliability Monitoring & Brier Calibration', () => {
    it('sets status to WARMUP when evaluated sample size is < 20', () => {
      const samples: HistoricalPredictionSample[] = [
        { predictedColor: 'RED', pRed: 0.52, actualColor: 'RED' },
        { predictedColor: 'BLACK', pRed: 0.48, actualColor: 'BLACK' },
        { predictedColor: 'RED', pRed: 0.55, actualColor: 'BLACK' },
      ];

      const metrics = computeModelReliabilityMetrics('logistic_regression', 'Logistic Regression (L2)', samples, 30);

      expect(metrics.sampleSize).toBe(3);
      expect(metrics.status).toBe('WARMUP');
      expect(metrics.statusReason).toContain('Insufficient sample size');
    });

    it('correctly identifies HEALTHY calibration when rolling Brier is <= 0.2500 and accuracy is stable', () => {
      // 25 samples with 15 hits and accurate probabilities
      const samples: HistoricalPredictionSample[] = Array.from({ length: 25 }, (_, i) => ({
        predictedColor: 'RED',
        pRed: 0.53,
        actualColor: i < 15 ? 'RED' : 'BLACK',
      }));

      const metrics = computeModelReliabilityMetrics('logistic_regression', 'Logistic Regression (L2)', samples, 30);

      expect(metrics.sampleSize).toBe(25);
      expect(metrics.rollingDecisiveAccuracy).toBe(60.0);
      expect(metrics.status).toBe('HEALTHY');
      expect(metrics.statusReason).toContain('Stable calibration');
    });

    it('flags DEGRADED status when Brier score exceeds 0.2600 benchmark or accuracy drops below 44%', () => {
      // 25 samples with only 8 hits (32% accuracy) and high error
      const samples: HistoricalPredictionSample[] = Array.from({ length: 25 }, (_, i) => ({
        predictedColor: 'RED',
        pRed: 0.65, // overconfident
        actualColor: i < 8 ? 'RED' : 'BLACK',
      }));

      const metrics = computeModelReliabilityMetrics('gaussian_naive_bayes', 'Gaussian Naive Bayes', samples, 30);

      expect(metrics.sampleSize).toBe(25);
      expect(metrics.rollingDecisiveAccuracy).toBe(32.0);
      expect(metrics.rollingBrierScore).toBeGreaterThan(0.2600);
      expect(metrics.status).toBe('DEGRADED');
      expect(metrics.statusReason).toContain('Performance degraded');
    });
  });

  describe('3. Conservative Adaptive Weighting Experiment', () => {
    it('falls back strictly to equal 25% weights when sample size is insufficient (< 20)', () => {
      const preds = {
        logistic_regression: { pRed: 0.52, pBlack: 0.48, predictedColor: 'RED' as const },
        gaussian_naive_bayes: { pRed: 0.55, pBlack: 0.45, predictedColor: 'RED' as const },
        gradient_boosted_trees: { pRed: 0.49, pBlack: 0.51, predictedColor: 'BLACK' as const },
        ensemble: { pRed: 0.51, pBlack: 0.49, predictedColor: 'RED' as const },
      };

      // Reliability with sample size 10 (< 20)
      const reliability = {
        logistic_regression: computeModelReliabilityMetrics('logistic_regression', 'LR', Array(10).fill({ predictedColor: 'RED', pRed: 0.52, actualColor: 'RED' })),
        gaussian_naive_bayes: computeModelReliabilityMetrics('gaussian_naive_bayes', 'NB', Array(10).fill({ predictedColor: 'RED', pRed: 0.52, actualColor: 'RED' })),
        gradient_boosted_trees: computeModelReliabilityMetrics('gradient_boosted_trees', 'GBDT', Array(10).fill({ predictedColor: 'RED', pRed: 0.52, actualColor: 'RED' })),
        ensemble: computeModelReliabilityMetrics('ensemble', 'ENS', Array(10).fill({ predictedColor: 'RED', pRed: 0.52, actualColor: 'RED' })),
      };

      const result = evaluateAdaptiveWeightingExperiment(preds, reliability);

      expect(result.isSampleSufficient).toBe(false);
      expect(result.weights.logistic_regression).toBe(0.25);
      expect(result.weights.gaussian_naive_bayes).toBe(0.25);
      expect(result.weights.gradient_boosted_trees).toBe(0.25);
      expect(result.weights.ensemble).toBe(0.25);
      expect(result.explanation).toContain('Operating with regularized equal weights');
    });

    it('conservatively shifts weights toward the engine with strictly lower Brier score when N >= 20', () => {
      const preds = {
        logistic_regression: { pRed: 0.53, pBlack: 0.47, predictedColor: 'RED' as const },
        gaussian_naive_bayes: { pRed: 0.48, pBlack: 0.52, predictedColor: 'BLACK' as const },
        gradient_boosted_trees: { pRed: 0.50, pBlack: 0.50, predictedColor: 'RED' as const },
        ensemble: { pRed: 0.51, pBlack: 0.49, predictedColor: 'RED' as const },
      };

      // LR has 18 hits out of 25 (Brier ~ 0.222), others have 10 hits out of 25 (Brier ~ 0.270)
      const lrSamples = Array.from({ length: 25 }, (_, i) => ({ predictedColor: 'RED' as const, pRed: 0.53, actualColor: (i < 18 ? 'RED' : 'BLACK') as 'RED' | 'BLACK' }));
      const badSamples = Array.from({ length: 25 }, (_, i) => ({ predictedColor: 'RED' as const, pRed: 0.50, actualColor: (i < 10 ? 'RED' : 'BLACK') as 'RED' | 'BLACK' }));

      const reliability = {
        logistic_regression: computeModelReliabilityMetrics('logistic_regression', 'LR', lrSamples),
        gaussian_naive_bayes: computeModelReliabilityMetrics('gaussian_naive_bayes', 'NB', badSamples),
        gradient_boosted_trees: computeModelReliabilityMetrics('gradient_boosted_trees', 'GBDT', badSamples),
        ensemble: computeModelReliabilityMetrics('ensemble', 'ENS', badSamples),
      };

      const result = evaluateAdaptiveWeightingExperiment(preds, reliability);

      expect(result.isSampleSufficient).toBe(true);
      expect(result.weights.logistic_regression).toBeGreaterThan(result.weights.gaussian_naive_bayes);
      expect(result.weights.logistic_regression).toBeGreaterThan(0.25);
      expect(result.adaptivePRed).toBeGreaterThan(0.50);
      expect(result.adaptiveFavors).toBe('RED');
    });
  });

  describe('4. Master Engine Observation Integration & Calibrated Naive Bayes', () => {
    it('returns calibrated probabilities and telemetry in observeAllRoulettePatterns', () => {
      const pockets = ['32', '15', '19', '4', '21', '2', '25', '17', '34', '6', '27', '13'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const res = observeAllRoulettePatterns(spins, 'gaussian_naive_bayes');

      expect(res.patternChange).toBeDefined();
      expect(res.patternChange?.classification).toBeDefined();
      expect(res.adaptiveExperiment).toBeDefined();
      expect(res.adaptiveExperiment?.weights).toBeDefined();

      // Naive Bayes probability must be in well-calibrated range (< 65% for standard variance)
      expect(res.pRed).toBeGreaterThan(0.35);
      expect(res.pRed).toBeLessThan(0.65);
      expect(res.pRed + res.pBlack).toBeCloseTo(1.0, 4);
    });

    it('enforces 50.0% confidence when margin is negligible (< 1.5%)', () => {
      // 0 spins returns neutral prior with 50.0% confidence
      const res = observeAllRoulettePatterns([]);
      expect(res.confidencePercent).toBe(50.0);
      expect(res.pRed).toBe(0.50);
      expect(res.pBlack).toBe(0.50);
    });
  });
});
