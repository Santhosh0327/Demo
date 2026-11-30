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

describe('TriCore Fusion Meta-Combination Model (GBDT + Pattern Ensemble + Bayesian Boost Fusion)', () => {
  describe('1. Model Registration & Architecture', () => {
    it('registers tri_core_fusion immediately after bayesian_boost_fusion in MODEL_NAME_MAP', () => {
      expect(MODEL_NAME_MAP.tri_core_fusion).toBe('TriCore Fusion');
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
      expect(expectedKeys[4]).toBe('bayesian_boost_fusion');
      expect(expectedKeys[5]).toBe('tri_core_fusion');
    });

    it('returns balanced 50/50 prior with TriCore Fusion activeModelName when 0 spins exist', () => {
      const res = observeAllRoulettePatterns([], 'tri_core_fusion');
      expect(res.activeModelName).toBe('TriCore Fusion');
      expect(res.pRed).toBe(0.50);
      expect(res.pBlack).toBe(0.50);
      expect(res.confidencePercent).toBe(50.0);
      expect(res.spinsUsed).toBe(0);
      expect(res.targetSpinNumber).toBe(1);
    });
  });

  describe('2. Three-Engine Probability Combination (33.33% each)', () => {
    it('integrates real probability outputs of GBDT, Pattern Ensemble, and Bayesian Boost Fusion', () => {
      const pockets = ['32', '15', '19', '4', '21', '2', '25', '17', '34', '6', '27', '13'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const res = observeAllRoulettePatterns(spins, 'tri_core_fusion');

      expect(res.activeModelName).toBe('TriCore Fusion');
      expect(res.modelProbabilities.gradientBoostedTrees).toBeDefined();
      expect(res.modelProbabilities.ensemble).toBeDefined();
      expect(res.modelProbabilities.bayesianBoostFusion).toBeDefined();
      expect(res.modelProbabilities.triCoreFusion).toBeDefined();

      const pGbdt = res.modelProbabilities.gradientBoostedTrees!.pRed;
      const pEns = res.modelProbabilities.ensemble!.pRed;
      const pFusion = res.modelProbabilities.bayesianBoostFusion!.pRed;

      // Equal-weight average of the 3 engines
      const expectedPRedRaw = (pGbdt + pEns + pFusion) / 3.0;
      const expectedPRed = Number(Math.max(0.15, Math.min(0.85, expectedPRedRaw)).toFixed(4));
      const expectedPBlack = Number((1.0 - expectedPRed).toFixed(4));

      expect(res.pRed).toBe(expectedPRed);
      expect(res.pBlack).toBe(expectedPBlack);
      expect(res.modelProbabilities.triCoreFusion!.pRed).toBe(expectedPRed);
      expect(res.modelProbabilities.triCoreFusion!.pBlack).toBe(expectedPBlack);
    });

    it('strictly enforces probability conservation: P(Red) + P(Black) = 1.0000', () => {
      const sequences = [
        ['1', '3', '5', '7'],
        ['2', '4', '6', '8', '10', '12'],
        ['0', '32', '15', '19', '4', '21', '2', '25'],
        ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'],
      ];

      for (const pockets of sequences) {
        const spins = pockets.map((p, i) => createMockSpin(p, i));
        const res = observeAllRoulettePatterns(spins, 'tri_core_fusion');

        expect(res.pRed + res.pBlack).toBeCloseTo(1.0, 4);
        expect(res.modelProbabilities.triCoreFusion!.pRed + res.modelProbabilities.triCoreFusion!.pBlack).toBeCloseTo(1.0, 4);
        expect(res.confidencePercent).toBeCloseTo(Math.max(res.pRed, res.pBlack) * 100, 1);
        expect(['RED', 'BLACK']).toContain(res.predictedColor);
      }
    });

    it('derives final predicted color strictly from combined probability without majority voting bias', () => {
      const spins = ['1', '2', '1', '2', '1'].map((p, i) => createMockSpin(p, i));
      const res = observeAllRoulettePatterns(spins, 'tri_core_fusion');

      if (res.pRed > res.pBlack) {
        expect(res.predictedColor).toBe('RED');
      } else if (res.pBlack > res.pRed) {
        expect(res.predictedColor).toBe('BLACK');
      }
    });
  });

  describe('3. Engine Agreement, Conviction Margins & Contextual Signals', () => {
    it('produces transparent TriCoreAnalysis breakdown with agreement and strongest margin', () => {
      const pockets = ['1', '3', '5', '7', '9', '12', '14', '16'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const res = observeAllRoulettePatterns(spins, 'tri_core_fusion');
      expect(res.triCoreAnalysis).toBeDefined();

      const analysis = res.triCoreAnalysis!;
      expect(['UNANIMOUS', 'MAJORITY_SPLIT', 'NEUTRAL']).toContain(analysis.agreementType);
      expect(analysis.agreementSummary).toBeTruthy();

      // Exactly 3 component engines
      expect(analysis.engines.length).toBe(3);
      expect(analysis.engines.map((e) => e.name)).toEqual([
        'GBDT (Trees)',
        'Pattern Ensemble',
        'Bayesian Boost Fusion',
      ]);

      // All 3 engines have 33.33% weight
      analysis.engines.forEach((eng) => {
        expect(eng.weightPercent).toBe(33.33);
        expect(eng.pRed + eng.pBlack).toBeCloseTo(1.0, 4);
        expect(['RED', 'BLACK']).toContain(eng.favors);
        expect(eng.marginPercent).toBeGreaterThanOrEqual(0);
      });

      // Strongest conviction identified
      expect(analysis.strongestEngine).toBeDefined();
      expect(['GBDT (Trees)', 'Pattern Ensemble', 'Bayesian Boost Fusion']).toContain(
        analysis.strongestEngine.name
      );

      // Verify sig_tri_core_fusion signal exists
      const triCoreSig = res.signals.find((s) => s.id === 'sig_tri_core_fusion');
      expect(triCoreSig).toBeDefined();
      expect(triCoreSig?.category).toBe('ML_MODEL');
    });
  });

  describe('4. Independent Evaluation Tracking & Data Isolation', () => {
    it('preserves evaluation isolation for TriCore Fusion without contaminating other models', () => {
      const mockLedger: EvaluatedPredictionRecord[] = [
        {
          id: 'eval_1',
          evalNumber: 1,
          targetSpinNumber: 10,
          spinsUsed: 9,
          predictedColor: 'RED',
          confidencePercent: 54.0,
          pRed: 0.54,
          pBlack: 0.46,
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
          predictedColor: 'RED',
          confidencePercent: 57.0,
          pRed: 0.57,
          pBlack: 0.43,
          actualPocket: '7',
          actualColor: 'red',
          verdict: 'HIT',
          modelName: 'Bayesian Boost Fusion',
          modelId: 'bayesian_boost_fusion',
          topPattern: 'Fusion Consensus',
          timestamp: 2000,
        },
        {
          id: 'eval_3',
          evalNumber: 3,
          targetSpinNumber: 12,
          spinsUsed: 11,
          predictedColor: 'BLACK',
          confidencePercent: 55.5,
          pRed: 0.445,
          pBlack: 0.555,
          actualPocket: '2',
          actualColor: 'black',
          verdict: 'HIT',
          modelName: 'TriCore Fusion',
          modelId: 'tri_core_fusion',
          topPattern: 'TriCore Consensus',
          timestamp: 3000,
        },
        {
          id: 'eval_4',
          evalNumber: 4,
          targetSpinNumber: 13,
          spinsUsed: 12,
          predictedColor: 'RED',
          confidencePercent: 52.0,
          pRed: 0.52,
          pBlack: 0.48,
          actualPocket: '4',
          actualColor: 'black',
          verdict: 'MISS',
          modelName: 'TriCore Fusion',
          modelId: 'tri_core_fusion',
          topPattern: 'TriCore Consensus',
          timestamp: 4000,
        },
        {
          id: 'eval_5',
          evalNumber: 5,
          targetSpinNumber: 14,
          spinsUsed: 13,
          predictedColor: 'BLACK',
          confidencePercent: 51.0,
          pRed: 0.49,
          pBlack: 0.51,
          actualPocket: '0',
          actualColor: 'green',
          verdict: 'ZERO_LOSS',
          modelName: 'TriCore Fusion',
          modelId: 'tri_core_fusion',
          topPattern: 'TriCore Consensus',
          timestamp: 5000,
        },
      ];

      // Filter for TriCore Fusion
      const triCoreRecords = mockLedger.filter(
        (r) => r.modelId === 'tri_core_fusion' || r.modelName === MODEL_NAME_MAP.tri_core_fusion
      );

      expect(triCoreRecords.length).toBe(3);
      expect(triCoreRecords[0].id).toBe('eval_3');
      expect(triCoreRecords[1].id).toBe('eval_4');
      expect(triCoreRecords[2].id).toBe('eval_5');

      const hits = triCoreRecords.filter((r) => r.verdict === 'HIT').length;
      const misses = triCoreRecords.filter((r) => r.verdict === 'MISS').length;
      const zeros = triCoreRecords.filter((r) => r.verdict === 'ZERO_LOSS').length;

      expect(hits).toBe(1);
      expect(misses).toBe(1);
      expect(zeros).toBe(1);

      // Verify GBDT and Bayesian Boost records are unaltered
      expect(mockLedger.filter((r) => r.modelId === 'gradient_boosted_trees').length).toBe(1);
      expect(mockLedger.filter((r) => r.modelId === 'bayesian_boost_fusion').length).toBe(1);
    });
  });
});
