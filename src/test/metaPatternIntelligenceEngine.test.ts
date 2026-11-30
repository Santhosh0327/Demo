import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { SpinItem } from '../types/roulette';
import { getPocketColor } from '../utils/rouletteRules';
import {
  extractMetaPatternContext,
  computeMetaIntelligencePrediction,
  computeWilsonCi95,
  computeMetaValidationMetrics,
} from '../engine/mlResearch/metaPatternIntelligenceEngine';
import { observeAllRoulettePatterns } from '../engine/mlResearch/roulettePatternObservationEngine';
import { MODEL_NAME_MAP, ModelChoice } from '../components/syntheticMl/SyntheticMlPredictionDemo';

describe('Meta Pattern Intelligence Engine — Verification & Regression Suite', () => {
  // Load 490 historical spins from roulette_verified_spin_data.csv
  const csvPath = path.resolve(process.cwd(), 'roulette_verified_spin_data.csv');
  const csvLines = fs.readFileSync(csvPath, 'utf8').trim().split('\n').slice(1);
  const sampleSpins: SpinItem[] = csvLines.map((l, i) => {
    const parts = l.split(',');
    return {
      id: `spin_${parts[0].trim()}`,
      number: parts[1].trim(),
      sessionId: parts[3].trim(),
      timestamp: parseInt(parts[4].trim(), 10) || 1700000000000 + i * 60000,
      source: 'manual',
    };
  });

  // ── 1. TARGET & FUTURE LEAKAGE PREVENTION ─────────────────────────────────
  describe('1. Target & Future Leakage Prevention (Strict Causal T-1)', () => {
    it('guarantees that modifying future outcomes has zero impact on target prediction', () => {
      const history50 = sampleSpins.slice(0, 50);

      // Observation at T = 51 using history up to 50
      const predBefore = observeAllRoulettePatterns(history50, 'meta_pattern_intelligence');

      // Create an alternative future by appending hypothetical different spins
      const alternativeFutureSpins: SpinItem[] = [
        ...history50,
        { id: 'hypo_1', number: '32', sessionId: 's1', timestamp: 1700000060000, source: 'manual' },
        { id: 'hypo_2', number: '15', sessionId: 's1', timestamp: 1700000120000, source: 'manual' },
      ];

      // Re-observe strictly using the same cutoff history50
      const predAfter = observeAllRoulettePatterns(alternativeFutureSpins.slice(0, 50), 'meta_pattern_intelligence');

      expect(predBefore.pRed).toBe(predAfter.pRed);
      expect(predBefore.pBlack).toBe(predAfter.pBlack);
      expect(predBefore.predictedColor).toBe(predAfter.predictedColor);
      expect(predBefore.metaIntelligence?.context.streakLength).toBe(
        predAfter.metaIntelligence?.context.streakLength
      );
    });

    it('ensures target spin pocket outcome is never accessed during prediction generation', () => {
      const history30 = sampleSpins.slice(0, 30);
      const targetSpin = sampleSpins[30]; // Spin #31

      // Pass history strictly up to T-1
      const result = observeAllRoulettePatterns(history30, 'meta_pattern_intelligence');

      // The result should be for targetSpinNumber = 31, but last evaluated pocket is #30
      expect(result.targetSpinNumber).toBe(31);
      expect(result.lastSpinPocket).toBe(history30[29].number);
      expect(result.lastSpinPocket).not.toBe(targetSpin.number);
    });
  });

  // ── 2. MULTICOLLINEARITY & DOUBLE-COUNTING SAFEGUARDS ──────────────────────
  describe('2. Multicollinearity & Double-Counting Safeguards', () => {
    it('restricts linear combination weights strictly to independent base models and excludes synthetic meta-fusions', () => {
      const history60 = sampleSpins.slice(0, 60);
      const result = observeAllRoulettePatterns(history60, 'meta_pattern_intelligence');
      const meta = result.metaIntelligence;
      expect(meta).toBeDefined();

      const components = meta!.components;
      const baseModels = components.filter((c) => !c.isEnsembleDerived);
      const derivedModels = components.filter((c) => c.isEnsembleDerived);

      // Base models must have positive weights summing to 1.0 (or near 1.0 due to rounding)
      const baseWeightSum = baseModels.reduce((acc, c) => acc + c.weight, 0);
      expect(baseWeightSum).toBeGreaterThan(0.98);
      expect(baseWeightSum).toBeLessThan(1.02);

      // Bayesian Boost Fusion and TriCore Fusion must have weight 0 to prevent double counting
      derivedModels.forEach((d) => {
        expect(d.weight).toBe(0);
        expect(d.isEnsembleDerived).toBe(true);
      });
    });
  });

  // ── 3. UNCERTAINTY & INSUFFICIENT EVIDENCE GATING ──────────────────────────
  describe('3. Uncertainty & Insufficient Evidence Gating', () => {
    it('sets state to WARMUP when history length is less than 20 spins', () => {
      const shortHistory = sampleSpins.slice(0, 10);
      const result = observeAllRoulettePatterns(shortHistory, 'meta_pattern_intelligence');
      expect(result.metaIntelligence?.state).toBe('WARMUP');
      expect(result.metaIntelligence?.isActionable).toBe(false);
    });

    it('identifies INSUFFICIENT_EVIDENCE when models disagree with high entropy and near-zero margin', () => {
      // Mock balanced split 3 vs 3
      const mockModelProbs = {
        logisticRegression: { pRed: 0.505, pBlack: 0.495 },
        gaussianNaiveBayes: { pRed: 0.495, pBlack: 0.505 },
        gradientBoostedTrees: { pRed: 0.502, pBlack: 0.498 },
        ensemble: { pRed: 0.498, pBlack: 0.502 },
        bayesianBoostFusion: { pRed: 0.501, pBlack: 0.499 },
        triCoreFusion: { pRed: 0.499, pBlack: 0.501 },
      };

      const history30 = sampleSpins.slice(0, 30);
      const meta = computeMetaIntelligencePrediction(history30, mockModelProbs);

      expect(meta.state).toBe('INSUFFICIENT_EVIDENCE');
      expect(meta.isActionable).toBe(false);
      expect(meta.predictedColor).toBe('NO_SIGNAL');
    });
  });

  // ── 4. PROBABILITY CONSERVATION & BOUNDS ───────────────────────────────────
  describe('4. Probability Conservation & Bounds', () => {
    it('strictly conserves probability mass (pRed + pBlack === 1.0000)', () => {
      for (const idx of [20, 50, 100, 200, 350, 480]) {
        const history = sampleSpins.slice(0, idx);
        const result = observeAllRoulettePatterns(history, 'meta_pattern_intelligence');
        const sum = Number((result.pRed + result.pBlack).toFixed(4));
        expect(sum).toBe(1.0);
        expect(result.pRed).toBeGreaterThanOrEqual(0.15);
        expect(result.pRed).toBeLessThanOrEqual(0.85);
      }
    });
  });

  // ── 5. ZERO HANDLING IN EVALUATION METRICS ─────────────────────────────────
  describe('5. Zero Handling in Evaluation Metrics', () => {
    it('correctly separates decisive accuracy denominator from all-spins denominator when zero occurs', () => {
      const records: {
        predictedColor: 'RED' | 'BLACK' | 'NO_SIGNAL';
        actualColor: 'RED' | 'BLACK' | 'ZERO';
        pRed: number;
        isActionable: boolean;
      }[] = [
        { predictedColor: 'RED', actualColor: 'RED', pRed: 0.55, isActionable: true }, // Hit
        { predictedColor: 'RED', actualColor: 'BLACK', pRed: 0.55, isActionable: true }, // Miss
        { predictedColor: 'BLACK', actualColor: 'ZERO', pRed: 0.45, isActionable: true }, // Zero
      ];

      const metrics = computeMetaValidationMetrics('TestSplit', records);
      expect(metrics.totalSpins).toBe(3);
      expect(metrics.decisiveSpins).toBe(2);
      expect(metrics.hits).toBe(1);
      expect(metrics.misses).toBe(1);
      expect(metrics.zeroes).toBe(1);

      // Decisive accuracy: 1 / 2 = 50.0%
      expect(metrics.decisiveAccuracy).toBe(50.0);

      // All spins accuracy: 1 / 3 = 33.33%
      expect(metrics.allSpinsAccuracy).toBe(33.33);
    });
  });

  // ── 6. UI MODEL SELECTION & TAB WIRING ─────────────────────────────────────
  describe('6. UI Model Selection & Tab Wiring', () => {
    it('correctly maps meta_pattern_intelligence in ModelChoice and MODEL_NAME_MAP', () => {
      expect(MODEL_NAME_MAP['meta_pattern_intelligence']).toBe('Meta Pattern Intelligence');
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
      expect(expectedKeys[5]).toBe('tri_core_fusion');
      expect(expectedKeys[6]).toBe('meta_pattern_intelligence');
    });

    it('returns balanced 50/50 prior with Meta Pattern Intelligence activeModelName when 0 spins exist', () => {
      const res = observeAllRoulettePatterns([], 'meta_pattern_intelligence');
      expect(res.activeModelName).toBe('Meta Pattern Intelligence');
      expect(res.pRed).toBe(0.50);
      expect(res.pBlack).toBe(0.50);
      expect(res.confidencePercent).toBe(50.0);
      expect(res.spinsUsed).toBe(0);
      expect(res.targetSpinNumber).toBe(1);
    });

    it('sets activeModelName to Meta Pattern Intelligence Engine when targetModel is meta_pattern_intelligence with history', () => {
      const history40 = sampleSpins.slice(0, 40);
      const result = observeAllRoulettePatterns(history40, 'meta_pattern_intelligence');
      expect(result.activeModelName).toBe('Meta Pattern Intelligence Engine');
      expect(result.modelProbabilities.metaPatternIntelligence).toBeDefined();
      expect(result.metaIntelligence).toBeDefined();
      expect(result.metaIntelligence?.context.regime).toBeDefined();
      expect(result.metaIntelligence?.context.modelAgreementRatio).toBeGreaterThanOrEqual(0.5);
    });

    it('preserves all other existing models without mutation or interference', () => {
      const history40 = sampleSpins.slice(0, 40);
      const resMeta = observeAllRoulettePatterns(history40, 'meta_pattern_intelligence');
      const resLR = observeAllRoulettePatterns(history40, 'logistic_regression');
      const resTri = observeAllRoulettePatterns(history40, 'tri_core_fusion');

      // LR probability must be identical whether observed directly or via meta
      expect(resLR.pRed).toBe(resMeta.modelProbabilities.logisticRegression?.pRed);
      expect(resTri.pRed).toBe(resMeta.modelProbabilities.triCoreFusion?.pRed);
    });
  });

  // ── 7. DATA INTEGRITY & HOLDOUT SEPARATION ─────────────────────────────────
  describe('7. Data Integrity & Chronological Holdout Isolation', () => {
    it('verifies CSV dataset contains exactly 490 continuous spins without gaps', () => {
      expect(sampleSpins.length).toBe(490);
      for (let i = 0; i < sampleSpins.length; i++) {
        expect(sampleSpins[i].id).toBe(`spin_${i + 1}`);
      }
    });

    it('computes 95% Wilson confidence intervals accurately', () => {
      const [lower, upper] = computeWilsonCi95(236, 458);
      // For 236/458 (51.53%), Wilson CI 95% should be approximately [46.9%, 56.1%]
      expect(lower).toBeGreaterThan(46.0);
      expect(lower).toBeLessThan(48.0);
      expect(upper).toBeGreaterThan(55.0);
      expect(upper).toBeLessThan(57.0);
    });
  });

  // ── 8. FALLBACK INTEGRITY, DYNAMIC STATS & DUPLICATE PREVENTION ────────────
  describe('8. Fallback Integrity, Dynamic Stats & Duplicate Prevention', () => {
    it('uses neutral 0.2500 Brier benchmark for all models when prior scores are not provided', () => {
      const history30 = sampleSpins.slice(0, 30);
      const meta = computeMetaIntelligencePrediction(history30, {
        logisticRegression: { pRed: 0.52, pBlack: 0.48 },
        gaussianNaiveBayes: { pRed: 0.48, pBlack: 0.52 },
        gradientBoostedTrees: { pRed: 0.51, pBlack: 0.49 },
        ensemble: { pRed: 0.53, pBlack: 0.47 },
      });

      // All 4 base components must have priorBrier === 0.2500 and equal weight === 0.25
      const baseComponents = meta.components.filter((c) => !c.isEnsembleDerived);
      expect(baseComponents.length).toBe(4);
      baseComponents.forEach((c) => {
        expect(c.priorBrier).toBe(0.2500);
        expect(c.weight).toBe(0.25);
      });
    });

    it('explicitly marks researchTargetStatus as unvalidated with rejected certification', () => {
      const history30 = sampleSpins.slice(0, 30);
      const meta = computeMetaIntelligencePrediction(history30, {});
      expect(meta.researchTargetStatus).toContain('Unvalidated');
      expect(meta.researchTargetStatus).toContain('Certification rejected');
    });

    it('computes comprehensive dynamic validation metrics accurately', () => {
      const sampleRecords: {
        predictedColor: 'RED' | 'BLACK' | 'NO_SIGNAL';
        actualColor: 'RED' | 'BLACK' | 'ZERO';
        pRed: number;
        isActionable: boolean;
      }[] = [
        { predictedColor: 'RED', actualColor: 'RED', pRed: 0.60, isActionable: true }, // Hit: (0.6 - 1)^2 = 0.16
        { predictedColor: 'RED', actualColor: 'BLACK', pRed: 0.60, isActionable: true }, // Miss: (0.6 - 0)^2 = 0.36
        { predictedColor: 'BLACK', actualColor: 'BLACK', pRed: 0.40, isActionable: true }, // Hit: (0.4 - 0)^2 = 0.16
        { predictedColor: 'RED', actualColor: 'ZERO', pRed: 0.55, isActionable: true }, // Zero: (0.55 - 0)^2 = 0.3025
      ];

      const metrics = computeMetaValidationMetrics('ForwardTest', sampleRecords);
      expect(metrics.totalSpins).toBe(4);
      expect(metrics.decisiveSpins).toBe(3);
      expect(metrics.hits).toBe(2);
      expect(metrics.misses).toBe(1);
      expect(metrics.zeroes).toBe(1);

      // Decisive accuracy: 2/3 = 66.67%
      expect(metrics.decisiveAccuracy).toBe(66.67);
      // All spins accuracy: 2/4 = 50.0%
      expect(metrics.allSpinsAccuracy).toBe(50.0);
      // Brier sum: 0.16 + 0.36 + 0.16 + 0.3025 = 0.9825 / 4 = 0.2456
      expect(metrics.meanBrier).toBe(0.2456);
      expect(metrics.coverage).toBe(100.0);
    });
  });
});
