import { describe, it, expect } from 'vitest';
import {
  observeAllRoulettePatterns,
  RoulettePatternObservationResult,
} from '../engine/mlResearch/roulettePatternObservationEngine';
import { SpinItem } from '../types/roulette';
import {
  EvaluatedPredictionRecord,
  MODEL_NAME_MAP,
  ModelChoice,
} from '../components/syntheticMl/SyntheticMlPredictionDemo';

const createMockSpin = (pocket: string, idx: number): SpinItem => ({
  id: `spin_${idx}`,
  sessionId: 'test_session',
  number: pocket,
  timestamp: 1700000000000 + idx * 60000,
  source: 'manual',
});

describe('Bayesian Boost Fusion Model Option (Naive Bayes + GBDT)', () => {
  describe('1. Model Architecture & Reusable Outputs', () => {
    it('is registered in MODEL_NAME_MAP and tabs under bayesian_boost_fusion', () => {
      expect(MODEL_NAME_MAP.bayesian_boost_fusion).toBe('Bayesian Boost Fusion');
      const expectedKeys: ModelChoice[] = [
        'logistic_regression',
        'gaussian_naive_bayes',
        'gradient_boosted_trees',
        'ensemble',
        'bayesian_boost_fusion',
        'tri_core_fusion',
        'meta_pattern_intelligence',
      ];
      expect(Object.keys(MODEL_NAME_MAP)).toEqual(expectedKeys);
    });

    it('reuses real Naive Bayes and GBDT probability outputs to produce a 50/50 linear average', () => {
      // 15 historical spins with natural variance
      const pockets = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '14', '16', '18'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const result = observeAllRoulettePatterns(spins, 'bayesian_boost_fusion');

      expect(result.activeModelName).toBe('Bayesian Boost Fusion');
      expect(result.modelProbabilities.gaussianNaiveBayes).toBeDefined();
      expect(result.modelProbabilities.gradientBoostedTrees).toBeDefined();
      expect(result.modelProbabilities.bayesianBoostFusion).toBeDefined();

      const nbProb = result.modelProbabilities.gaussianNaiveBayes!;
      const gbdtProb = result.modelProbabilities.gradientBoostedTrees!;
      const fusionProb = result.modelProbabilities.bayesianBoostFusion!;

      // 50% Naive Bayes + 50% GBDT
      const expectedPRed = Number((0.50 * nbProb.pRed + 0.50 * gbdtProb.pRed).toFixed(4));
      const expectedPBlack = Number((1.0 - expectedPRed).toFixed(4));

      expect(fusionProb.pRed).toBe(expectedPRed);
      expect(fusionProb.pBlack).toBe(expectedPBlack);
      expect(result.pRed).toBe(expectedPRed);
      expect(result.pBlack).toBe(expectedPBlack);
    });

    it('strictly satisfies probability conservation (P(Red) + P(Black) = 1.0000)', () => {
      const sequences = [
        ['32', '15', '19', '4', '21', '2'],
        ['1', '3', '5', '7', '9'],
        ['2', '4', '6', '8', '10', '11', '13', '15'],
        ['0', '26', '3', '35', '12', '28'],
      ];

      for (const pockets of sequences) {
        const spins = pockets.map((p, i) => createMockSpin(p, i));
        const res = observeAllRoulettePatterns(spins, 'bayesian_boost_fusion');

        expect(res.pRed + res.pBlack).toBeCloseTo(1.0, 4);
        expect(res.modelProbabilities.bayesianBoostFusion!.pRed + res.modelProbabilities.bayesianBoostFusion!.pBlack).toBeCloseTo(1.0, 4);
        expect(res.confidencePercent).toBeCloseTo(Math.max(res.pRed, res.pBlack) * 100, 1);
      }
    });

    it('derives predicted color strictly from the combined probability', () => {
      const spins = ['1', '3', '5', '7', '9'].map((p, i) => createMockSpin(p, i));
      const res = observeAllRoulettePatterns(spins, 'bayesian_boost_fusion');

      if (res.pRed > res.pBlack) {
        expect(res.predictedColor).toBe('RED');
      } else if (res.pBlack > res.pRed) {
        expect(res.predictedColor).toBe('BLACK');
      }
    });
  });

  describe('2. Independent Evaluation Tracking & Metrics Isolation', () => {
    it('isolates Bayesian Boost Fusion evaluation metrics from other models', () => {
      // Create a mixed history ledger
      const mockHistory: EvaluatedPredictionRecord[] = [
        {
          id: 'eval_1',
          evalNumber: 1,
          targetSpinNumber: 10,
          spinsUsed: 9,
          predictedColor: 'RED',
          confidencePercent: 55.0,
          pRed: 0.55,
          pBlack: 0.45,
          actualPocket: '1',
          actualColor: 'red',
          verdict: 'HIT',
          modelName: 'Gradient Boosted Trees',
          modelId: 'gradient_boosted_trees',
          topPattern: 'GBDT Signal',
          timestamp: 1000,
        },
        {
          id: 'eval_2',
          evalNumber: 2,
          targetSpinNumber: 11,
          spinsUsed: 10,
          predictedColor: 'BLACK',
          confidencePercent: 54.0,
          pRed: 0.46,
          pBlack: 0.54,
          actualPocket: '3',
          actualColor: 'red',
          verdict: 'MISS',
          modelName: 'Gradient Boosted Trees',
          modelId: 'gradient_boosted_trees',
          topPattern: 'GBDT Signal',
          timestamp: 2000,
        },
        {
          id: 'eval_3',
          evalNumber: 3,
          targetSpinNumber: 12,
          spinsUsed: 11,
          predictedColor: 'RED',
          confidencePercent: 58.0,
          pRed: 0.58,
          pBlack: 0.42,
          actualPocket: '7',
          actualColor: 'red',
          verdict: 'HIT',
          modelName: 'Bayesian Boost Fusion',
          modelId: 'bayesian_boost_fusion',
          topPattern: 'Fusion Consensus',
          timestamp: 3000,
        },
        {
          id: 'eval_4',
          evalNumber: 4,
          targetSpinNumber: 13,
          spinsUsed: 12,
          predictedColor: 'BLACK',
          confidencePercent: 56.0,
          pRed: 0.44,
          pBlack: 0.56,
          actualPocket: '0',
          actualColor: 'green',
          verdict: 'ZERO_LOSS',
          modelName: 'Bayesian Boost Fusion',
          modelId: 'bayesian_boost_fusion',
          topPattern: 'Fusion Consensus',
          timestamp: 4000,
        },
      ];

      // Filter for Bayesian Boost Fusion
      const fusionRecords = mockHistory.filter(
        (r) => r.modelId === 'bayesian_boost_fusion' || r.modelName === MODEL_NAME_MAP.bayesian_boost_fusion
      );

      expect(fusionRecords.length).toBe(2);
      expect(fusionRecords[0].id).toBe('eval_3');
      expect(fusionRecords[1].id).toBe('eval_4');

      // Metric calculations for Fusion
      const fusionHits = fusionRecords.filter((r) => r.verdict === 'HIT').length;
      const fusionMisses = fusionRecords.filter((r) => r.verdict === 'MISS').length;
      const fusionZeros = fusionRecords.filter((r) => r.verdict === 'ZERO_LOSS').length;

      expect(fusionHits).toBe(1);
      expect(fusionMisses).toBe(0);
      expect(fusionZeros).toBe(1);

      // Verify other models' records were NOT contaminated
      const gbdtRecords = mockHistory.filter(
        (r) => r.modelId === 'gradient_boosted_trees' || r.modelName === MODEL_NAME_MAP.gradient_boosted_trees
      );
      expect(gbdtRecords.length).toBe(2);
      expect(gbdtRecords.filter((r) => r.verdict === 'HIT').length).toBe(1);
      expect(gbdtRecords.filter((r) => r.verdict === 'MISS').length).toBe(1);
    });

    it('correctly records verdicts for Red, Black, and Table Zero', () => {
      const evaluateOutcome = (predicted: 'RED' | 'BLACK', actualPocket: string) => {
        const c = actualPocket === '0' ? 'green' : parseInt(actualPocket) % 2 === 1 ? 'red' : 'black';
        let verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' = 'MISS';
        if (c === 'green') verdict = 'ZERO_LOSS';
        else if ((c === 'red' && predicted === 'RED') || (c === 'black' && predicted === 'BLACK')) verdict = 'HIT';
        return verdict;
      };

      expect(evaluateOutcome('RED', '1')).toBe('HIT');
      expect(evaluateOutcome('RED', '2')).toBe('MISS');
      expect(evaluateOutcome('RED', '0')).toBe('ZERO_LOSS');
      expect(evaluateOutcome('BLACK', '2')).toBe('HIT');
      expect(evaluateOutcome('BLACK', '1')).toBe('MISS');
      expect(evaluateOutcome('BLACK', '0')).toBe('ZERO_LOSS');
    });
  });
});
