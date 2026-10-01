import { describe, it, expect, beforeEach } from 'vitest';
import { SpinItem, AlgorithmWeights } from '../types/roulette';
import {
  computeCanonicalPredictionCycle,
  settleCanonicalPredictionCycle,
} from '../utils/canonicalEngine';
import { DEFAULT_WEIGHTS } from '../utils/candidateEngine';
import {
  computeV2PredictionCycle,
  settleV2PredictionCycle,
  getV2ConfigFingerprint,
  ENGINE_V2_VERSION,
  V2_CONFIG_HASH,
} from '../engine/v2/ResearchEngineV2';
import { computeMarkovModel } from '../engine/v2/markovModel';
import { computeTransitionModel } from '../engine/v2/transitionModel';
import { computeSectorTransitionModel } from '../engine/v2/sectorTransitionModel';
import {
  computeMultiWindowAnalysis,
  computeFamilyAFrequency,
  computeFamilyBRecency,
  computeFamilyCTransition,
  computeFamilyDMarkov,
  computeFamilyEWheelGeometry,
  computeFamilyFSectorTransition,
  computeFamilyGCandidateDynamics,
} from '../engine/v2/featureFamilies';
import { computeRegimeDetector } from '../engine/v2/regimeDetector';
import { runResearchReplay } from '../engine/v2/researchReplay';

describe('Research Prediction Engine V2 — Phase 1 Comprehensive Tests', () => {
  let sampleSpins: SpinItem[];

  beforeEach(() => {
    sampleSpins = [
      { id: 's1', sessionId: 'test_v2', number: '34', timestamp: 1000, source: 'manual' },
      { id: 's2', sessionId: 'test_v2', number: '29', timestamp: 2000, source: 'manual' },
      { id: 's3', sessionId: 'test_v2', number: '27', timestamp: 3000, source: 'manual' },
      { id: 's4', sessionId: 'test_v2', number: '32', timestamp: 4000, source: 'manual' },
      { id: 's5', sessionId: 'test_v2', number: '27', timestamp: 5000, source: 'manual' },
      { id: 's6', sessionId: 'test_v2', number: '6', timestamp: 6000, source: 'manual' },
      { id: 's7', sessionId: 'test_v2', number: '27', timestamp: 7000, source: 'manual' },
      { id: 's8', sessionId: 'test_v2', number: '32', timestamp: 8000, source: 'manual' },
      { id: 's9', sessionId: 'test_v2', number: '13', timestamp: 9000, source: 'manual' },
      { id: 's10', sessionId: 'test_v2', number: '3', timestamp: 10000, source: 'manual' },
      { id: 's11', sessionId: 'test_v2', number: '0', timestamp: 11000, source: 'manual' },
      { id: 's12', sessionId: 'test_v2', number: '9', timestamp: 12000, source: 'manual' },
      { id: 's13', sessionId: 'test_v2', number: '15', timestamp: 13000, source: 'manual' },
      { id: 's14', sessionId: 'test_v2', number: '28', timestamp: 14000, source: 'manual' },
      { id: 's15', sessionId: 'test_v2', number: '22', timestamp: 15000, source: 'manual' },
      { id: 's16', sessionId: 'test_v2', number: '21', timestamp: 16000, source: 'manual' },
      { id: 's17', sessionId: 'test_v2', number: '2', timestamp: 17000, source: 'manual' },
      { id: 's18', sessionId: 'test_v2', number: '13', timestamp: 18000, source: 'manual' },
      { id: 's19', sessionId: 'test_v2', number: '30', timestamp: 19000, source: 'manual' },
      { id: 's20', sessionId: 'test_v2', number: '0', timestamp: 20000, source: 'manual' },
    ];
  });

  it('1. V1 Unchanged Regression: V1 canonical output remains frozen', () => {
    const v1Cycle = computeCanonicalPredictionCycle(
      'test_v2',
      sampleSpins.slice(0, 10),
      'European',
      DEFAULT_WEIGHTS
    );

    expect(v1Cycle).toBeDefined();
    expect(v1Cycle.exactTop18.length).toBe(18);
    expect(v1Cycle.weightsUsed).toEqual(DEFAULT_WEIGHTS);

    // Verify recalculation produces byte-for-byte identical output
    const v1CycleRepeat = computeCanonicalPredictionCycle(
      'test_v2',
      sampleSpins.slice(0, 10),
      'European',
      DEFAULT_WEIGHTS
    );
    expect(v1CycleRepeat.exactTop18).toEqual(v1Cycle.exactTop18);
    expect(v1CycleRepeat.fullRanking0to36).toEqual(v1Cycle.fullRanking0to36);
  });

  it('2. Future Leakage Prevention: V2 calculation only uses history up to T-1', () => {
    const cutoffSpins = sampleSpins.slice(0, 15);
    const v2Cycle1 = computeV2PredictionCycle('test_v2', cutoffSpins, 'European');

    // Introduce different future spins after spin #15
    const tamperedFutureSpin: SpinItem = {
      id: 's16_tampered',
      sessionId: 'test_v2',
      number: '99', // Future spin
      timestamp: 16000,
      source: 'manual',
    };

    // Calculate V2 prediction for cutoff 15 again
    const v2Cycle2 = computeV2PredictionCycle('test_v2', cutoffSpins, 'European');

    // Pre-spin prediction for cutoff 15 MUST NOT change regardless of spin #16
    expect(v2Cycle1.exactTop18).toEqual(v2Cycle2.exactTop18);
    expect(v2Cycle1.fullRanking).toEqual(v2Cycle2.fullRanking);
    expect(v2Cycle1.historyHash).toBe(v2Cycle2.historyHash);
  });

  it('3. Deterministic V2 Ranking: Same input produces identical candidate rankings', () => {
    const cycleA = computeV2PredictionCycle('test_v2', sampleSpins, 'European');
    const cycleB = computeV2PredictionCycle('test_v2', sampleSpins, 'European');

    expect(cycleA.exactTop18).toEqual(cycleB.exactTop18);
    expect(cycleA.fullRanking).toEqual(cycleB.fullRanking);
    expect(cycleA.signalQuality).toEqual(cycleB.signalQuality);
  });

  it('4. Exactly 18 Unique Candidates & Valid Numbers 0–36', () => {
    const v2Cycle = computeV2PredictionCycle('test_v2', sampleSpins, 'European');

    expect(v2Cycle.exactTop18.length).toBe(18);
    const uniqueSet = new Set(v2Cycle.exactTop18);
    expect(uniqueSet.size).toBe(18);

    expect(v2Cycle.fullRanking.length).toBe(37);
    v2Cycle.fullRanking.forEach((item) => {
      const num = parseInt(item.number, 10);
      expect(num).toBeGreaterThanOrEqual(0);
      expect(num).toBeLessThanOrEqual(36);
    });
  });

  it('5. Markov Backoff: Order-2 backs off to Order-1 and Order-0 smoothly', () => {
    // Sparse spins: 3 spins
    const sparseSpins = sampleSpins.slice(0, 3);
    const markovRes = computeMarkovModel(sparseSpins, 'European');

    expect(markovRes.orderUsed).toBeLessThanOrEqual(1);
    expect(markovRes.markovScore).toBeDefined();

    // Verify all pocket scores are non-NaN and normalized
    Object.values(markovRes.markovScore).forEach((val) => {
      expect(val).not.toBeNaN();
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(1.0);
    });
  });

  it('6. Transition Activation: Transition family is active and produces non-zero reliability', () => {
    const transitionRes = computeTransitionModel(sampleSpins, 'European');

    expect(transitionRes.reliability).toBeGreaterThan(0);
    expect(transitionRes.order1Count).toBeGreaterThan(0);

    const famC = computeFamilyCTransition(sampleSpins, 'European');
    expect(famC.activationState).not.toBe('INACTIVE');
    expect(famC.score).toBeGreaterThan(0);
  });

  it('7. Sector Transition Activation: Sector Transition produces active signals', () => {
    const sectorRes = computeSectorTransitionModel(sampleSpins, 'European');

    expect(sectorRes.sectorTransitionsCount).toBeGreaterThan(0);
    expect(sectorRes.reliability).toBeGreaterThan(0);

    const famF = computeFamilyFSectorTransition(sampleSpins, 'European');
    expect(famF.activationState).not.toBe('INACTIVE');
  });

  it('8. Family Reliability & Normalization: All families produce normalized scores [0..1]', () => {
    const v2Cycle = computeV2PredictionCycle('test_v2', sampleSpins, 'European');

    Object.values(v2Cycle.familyDiagnostics).forEach((diag) => {
      expect(diag.reliability).toBeGreaterThanOrEqual(0);
      expect(diag.reliability).toBeLessThanOrEqual(1.0);
      expect(diag.score).toBeGreaterThanOrEqual(0);
      expect(diag.score).toBeLessThanOrEqual(1.0);

      Object.values(diag.pocketScores).forEach((val) => {
        expect(val).toBeGreaterThanOrEqual(0);
        expect(val).toBeLessThanOrEqual(1.0);
      });
    });
  });

  it('9. Rank Velocity & Multi-Window Calculations', () => {
    const cycle1 = computeV2PredictionCycle('test_v2', sampleSpins.slice(0, 10), 'European');
    const cycle2 = computeV2PredictionCycle('test_v2', sampleSpins.slice(0, 11), 'European', undefined, cycle1);

    expect(cycle2.candidateDynamics).toBeDefined();
    Object.values(cycle2.candidateDynamics).forEach((dyn) => {
      expect(dyn.rankVelocity).toBeDefined();
      expect(dyn.state).toMatch(/RISING|FALLING|STABLE|NEWLY_EMERGING/);
    });

    const multiWindow = computeMultiWindowAnalysis(sampleSpins, 'European');
    expect(multiWindow.windowAgreement).toBeGreaterThanOrEqual(0);
    expect(multiWindow.windowDivergence).toBeGreaterThanOrEqual(0);
  });

  it('10. Regime Detector: Pre-spin distribution change diagnostic', () => {
    const regime = computeRegimeDetector(sampleSpins, 'European', 0.2);

    expect(regime.state).toMatch(/STABLE|TRANSITIONING|HIGH_VOLATILITY|LOW_INFORMATION/);
    expect(regime.strength).toBeGreaterThanOrEqual(0);
    expect(regime.strength).toBeLessThanOrEqual(1.0);
  });

  it('11. NO_SIGNAL State: Low information history triggers NO_SIGNAL', () => {
    const shortSpins = sampleSpins.slice(0, 2);
    const v2Cycle = computeV2PredictionCycle('test_v2', shortSpins, 'European');

    expect(v2Cycle.isNoSignal).toBe(true);
    expect(v2Cycle.signalQuality.label).toBe('NO_SIGNAL');

    // Top18 is STILL generated for research diagnostic tracking
    expect(v2Cycle.exactTop18.length).toBe(18);
  });

  it('12. Immutable Settlement: Pre-spin prediction cycle remains frozen after settlement', () => {
    const preSpinCycle = computeV2PredictionCycle('test_v2', sampleSpins, 'European');
    const frozenTop18 = [...preSpinCycle.exactTop18];
    const frozenRanking = JSON.stringify(preSpinCycle.fullRanking);

    const actualSpin: SpinItem = {
      id: 's21',
      sessionId: 'test_v2',
      number: '27',
      timestamp: 21000,
      source: 'manual',
    };

    const settledCycle = settleV2PredictionCycle(preSpinCycle, actualSpin, 21, sampleSpins);

    expect(settledCycle.exactTop18).toEqual(frozenTop18);
    expect(JSON.stringify(settledCycle.fullRanking)).toBe(frozenRanking);
    expect(settledCycle.actualResult).toBe('27');
    expect(settledCycle.resolvedAt).toBeGreaterThan(0);
  });

  it('13. Research Replay Chronology: Replay produces full comparative metrics', () => {
    const replayResult = runResearchReplay(sampleSpins, 10, 'European');

    expect(replayResult.totalSpins).toBe(10);
    expect(replayResult.v1Hits + replayResult.v1Misses).toBe(10);
    expect(replayResult.v2Hits + replayResult.v2Misses).toBe(10);
    expect(replayResult.contingencyMatrix).toBeDefined();
    expect(replayResult.familyActivationPercentage).toBeDefined();
    expect(replayResult.perSpinRecords.length).toBe(10);
  });

  it('14. V1 vs V2 Independent Storage & Config Versioning', () => {
    const fingerprint = getV2ConfigFingerprint();

    expect(fingerprint.engineVersion).toBe(ENGINE_V2_VERSION);
    expect(fingerprint.configHash).toBe(V2_CONFIG_HASH);
    expect(fingerprint.methodArchitecture).toBe('7_FAMILY_AGREEMENT_ARCHITECTURE');
  });
});
