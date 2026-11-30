import { describe, it, expect } from 'vitest';
import {
  computeLiveMonitorState,
  convertPocketToMLColor,
  generateFeatureVectorHash,
  LiveMonitorSpinInput,
  HISTORICAL_TRAIN_END_INDEX,
  HISTORICAL_VAL_END_INDEX,
  HISTORICAL_HOLDOUT_END_INDEX,
} from '../engine/mlResearch/mlLiveMonitorEngine';
import { MLFeatureVector } from '../engine/mlResearch/mlTypes';

describe('Phase 9 — Live ML Research Monitor Test Suite', () => {
  // Helper to generate chronological mock spins
  const generateMockSpins = (count: number, baseTime = 1792430000000): LiveMonitorSpinInput[] => {
    const numbers = ['7', '8', '32', '15', '0', '26', '3', '35', '12', '28'];
    const spins: LiveMonitorSpinInput[] = [];
    for (let i = 0; i < count; i++) {
      spins.push({
        id: `mock_spin_${i + 1}`,
        number: numbers[i % numbers.length],
        timestamp: baseTime + i * 30000,
        source: 'manual',
      });
    }
    return spins;
  };

  describe('1. Color Conversion & Pre-Spin Hash Generation', () => {
    it('accurately maps numbers to ML color classes', () => {
      expect(convertPocketToMLColor('0')).toBe('ZERO');
      expect(convertPocketToMLColor('00')).toBe('ZERO');
      expect(convertPocketToMLColor('1')).toBe('RED');
      expect(convertPocketToMLColor('2')).toBe('BLACK');
      expect(convertPocketToMLColor('32')).toBe('RED');
      expect(convertPocketToMLColor('15')).toBe('BLACK');
    });

    it('generates a deterministic 32-bit hex signature for feature vectors', () => {
      const feat1: MLFeatureVector = {
        w5: 0.1,
        w10: -0.05,
        w20: 0.02,
        w30: 0.0,
        w50: 0.01,
        divergence: 0.04,
        trans: -0.02,
        markov2: 0.03,
        streak: 0.2,
        lastIsRed: 1.0,
      };

      const hash1 = generateFeatureVectorHash(feat1);
      const hash2 = generateFeatureVectorHash(feat1);
      expect(hash1).toMatch(/^0x[0-9a-f]{8}$/);
      expect(hash1).toBe(hash2);

      const featModified = { ...feat1, w5: 0.2 };
      expect(generateFeatureVectorHash(featModified)).not.toBe(hash1);
    });
  });

  describe('2. Read-Only Ingestion & Non-Destructive Invariant', () => {
    it('computes live monitor state without mutating input spins array or objects', () => {
      const rawSpins = generateMockSpins(75);
      // Deep freeze the array and elements to ensure complete immutability
      rawSpins.forEach((s) => Object.freeze(s));
      Object.freeze(rawSpins);

      expect(() => {
        const state = computeLiveMonitorState(rawSpins, { marginThreshold: 0.02 });
        expect(state.totalSampleSize).toBe(75);
        expect(state.archivedCyclesLog.length).toBe(25); // 75 - 50 warmup
      }).not.toThrow();
    });
  });

  describe('3. 4-Tier Data Segmentation', () => {
    it('correctly segments spins into Train, Validation, Holdout, and Live Stream tiers', () => {
      // 1700 spins: 50 warmup, 972 train, 324 val, 325 holdout, 29 live stream
      const mockSpins = generateMockSpins(1700);
      const state = computeLiveMonitorState(mockSpins, { marginThreshold: 0.02 });

      expect(state.totalSampleSize).toBe(1700);
      expect(state.tierCounts.TRAIN).toBe(HISTORICAL_TRAIN_END_INDEX - 49); // 972
      expect(state.tierCounts.VALIDATION).toBe(HISTORICAL_VAL_END_INDEX - HISTORICAL_TRAIN_END_INDEX); // 324
      expect(state.tierCounts.HOLDOUT).toBe(HISTORICAL_HOLDOUT_END_INDEX - HISTORICAL_VAL_END_INDEX); // 325
      expect(state.tierCounts.LIVE_STREAM).toBe(1700 - 1 - HISTORICAL_HOLDOUT_END_INDEX); // 29

      // Check tier assignment on individual records
      const firstTrain = state.archivedCyclesLog[0];
      expect(firstTrain.spinIndex).toBe(50);
      expect(firstTrain.tier).toBe('TRAIN');

      const liveRecords = state.archivedCyclesLog.filter((c) => c.tier === 'LIVE_STREAM');
      expect(liveRecords.length).toBe(29);
      expect(liveRecords[0].spinIndex).toBe(1671);
    });
  });

  describe('4. Delayed Evaluation Lifecycle & Two-Phase Commit', () => {
    it('generates an ARCHIVED_PENDING cycle for the next upcoming spin', () => {
      const mockSpins = generateMockSpins(60);
      const state = computeLiveMonitorState(mockSpins);

      expect(state.latestPreSpinArchive).not.toBeNull();
      if (state.latestPreSpinArchive) {
        expect(state.latestPreSpinArchive.status).toBe('ARCHIVED_PENDING');
        expect(state.latestPreSpinArchive.spinNumber).toBe(61);
        expect(state.latestPreSpinArchive.spinIndex).toBe(60);
        expect(state.latestPreSpinArchive.actualOutcome).toBeUndefined();
        expect(state.latestPreSpinArchive.inferences.logistic_regression).toBeDefined();
        expect(state.latestPreSpinArchive.inferences.gaussian_naive_bayes).toBeDefined();
        expect(state.latestPreSpinArchive.inferences.gradient_boosted_trees).toBeDefined();
      }
    });

    it('evaluates archived pre-spin inferences against actual settled outcomes', () => {
      const mockSpins = generateMockSpins(55);
      const state = computeLiveMonitorState(mockSpins, { marginThreshold: 0.0 }); // force active decision

      const evaluated = state.archivedCyclesLog[0];
      expect(evaluated.status).toBe('EVALUATED');
      expect(evaluated.actualOutcome).toBeDefined();
      expect(evaluated.evaluations).toBeDefined();
      if (evaluated.evaluations) {
        expect(['HIT', 'MISS', 'ZERO_LOSS']).toContain(evaluated.evaluations.logistic_regression.verdict);
        expect(evaluated.evaluations.logistic_regression.brierContribution).toBeGreaterThanOrEqual(0);
        expect(evaluated.evaluations.logistic_regression.brierContribution).toBeLessThanOrEqual(1.0);
      }
    });
  });

  describe('5. Explicit ZERO Outcome Handling in Delayed Evaluation', () => {
    it('classifies actionable predictions on ZERO as ZERO_LOSS (not a hit)', () => {
      // 50 warmup + 1 ZERO spin
      const spins = generateMockSpins(50);
      spins.push({
        id: 'spin_zero',
        number: '0',
        timestamp: 1792430000000 + 50 * 30000,
      });

      const state = computeLiveMonitorState(spins, { marginThreshold: 0.0 });
      const zeroCycle = state.archivedCyclesLog[0];
      expect(zeroCycle.actualOutcome?.color).toBe('ZERO');

      const lrEval = zeroCycle.evaluations?.logistic_regression;
      expect(lrEval?.verdict).toBe('ZERO_LOSS');
      expect(lrEval?.isHit).toBe(false);
    });

    it('retains ABSTAINED verdict when model abstains on ZERO', () => {
      const spins = generateMockSpins(50);
      spins.push({
        id: 'spin_zero',
        number: '0',
        timestamp: 1792430000000 + 50 * 30000,
      });

      const state = computeLiveMonitorState(spins, { marginThreshold: 0.49 }); // force abstention
      const zeroCycle = state.archivedCyclesLog[0];

      const lrEval = zeroCycle.evaluations?.logistic_regression;
      expect(lrEval?.verdict).toBe('ABSTAINED');
      expect(lrEval?.isHit).toBeNull();
    });
  });

  describe('6. Chronological Integrity & Look-Ahead Detection', () => {
    it('confirms monotonic ordering for strictly increasing timestamps', () => {
      const mockSpins = generateMockSpins(60);
      const state = computeLiveMonitorState(mockSpins);
      expect(state.chronologicalIntegrity.isMonotonic).toBe(true);
      expect(state.chronologicalIntegrity.zeroFutureLeakage).toBe(true);
      expect(state.chronologicalIntegrity.violationsDetected.length).toBe(0);
    });

    it('detects and flags timestamp non-monotonicity if an out-of-order spin occurs', () => {
      const mockSpins = generateMockSpins(60);
      // Introduce an inverted timestamp
      mockSpins[10].timestamp = mockSpins[8].timestamp - 1000;

      const state = computeLiveMonitorState(mockSpins);
      expect(state.chronologicalIntegrity.isMonotonic).toBe(false);
      expect(state.chronologicalIntegrity.violationsDetected.length).toBeGreaterThan(0);
    });
  });

  describe('7. Model Statuses & Version Tracking', () => {
    it('reports valid version strings and 10 feature dimensions for all models', () => {
      const mockSpins = generateMockSpins(60);
      const state = computeLiveMonitorState(mockSpins);

      const models = ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const;
      models.forEach((mId) => {
        const info = state.modelStatuses[mId];
        expect(info).toBeDefined();
        expect(info.featuresUsed).toBe(10);
        expect(info.version).toMatch(/1\.0\.0/);
        expect(info.status).toContain('Active');
      });
    });
  });
});
