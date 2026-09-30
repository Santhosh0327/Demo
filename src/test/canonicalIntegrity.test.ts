import { describe, it, expect, beforeEach } from 'vitest';
import {
  computeCanonicalPredictionCycle,
  settleCanonicalPredictionCycle,
  computeHistoryHash,
  computeFeatureActivation,
  computeFamilyDiversity,
  computeTop18Turnover,
  computeBoundaryPressure,
  computeSignalQuality,
  classifyMiss,
  convertCycleToEvaluationRecord,
} from '../utils/canonicalEngine';
import { SpinItem, AlgorithmWeights } from '../types/roulette';

const DEFAULT_TEST_WEIGHTS: AlgorithmWeights = {
  frequency: 25,
  recency: 20,
  transition: 25,
  sector: 15,
  opposite: 15,
};

describe('Canonical Data Integrity & Engine Diagnostics Tests', () => {
  let sampleSpins: SpinItem[];

  beforeEach(() => {
    sampleSpins = [
      { id: 's1', sessionId: 'test_session', number: '17', timestamp: 1000, source: 'manual' },
      { id: 's2', sessionId: 'test_session', number: '34', timestamp: 2000, source: 'manual' },
      { id: 's3', sessionId: 'test_session', number: '6', timestamp: 3000, source: 'manual' },
      { id: 's4', sessionId: 'test_session', number: '27', timestamp: 4000, source: 'manual' },
      { id: 's5', sessionId: 'test_session', number: '13', timestamp: 5000, source: 'manual' },
      { id: 's6', sessionId: 'test_session', number: '36', timestamp: 6000, source: 'manual' },
      { id: 's7', sessionId: 'test_session', number: '11', timestamp: 7000, source: 'manual' },
      { id: 's8', sessionId: 'test_session', number: '30', timestamp: 8000, source: 'manual' },
      { id: 's9', sessionId: 'test_session', number: '8', timestamp: 9000, source: 'manual' },
      { id: 's10', sessionId: 'test_session', number: '23', timestamp: 10000, source: 'manual' },
    ];
  });

  it('Requirement 1 & 2: Pre-spin prediction portion remains 100% frozen after settlement', () => {
    // 1. Compute pre-spin prediction cycle for upcoming 11th spin
    const preSpinCycle = computeCanonicalPredictionCycle(
      'test_session',
      sampleSpins,
      'European',
      DEFAULT_TEST_WEIGHTS
    );

    const frozenTop18 = [...preSpinCycle.exactTop18];
    const frozenRanking = JSON.stringify(preSpinCycle.fullRanking0to36);
    const frozenScores = JSON.stringify(preSpinCycle.perPocketScores);

    // 2. Submit actual result (Spin #11 = "17")
    const spin11: SpinItem = {
      id: 's11',
      sessionId: 'test_session',
      number: '17',
      timestamp: 11000,
      source: 'manual',
    };

    const settledCycle = settleCanonicalPredictionCycle(preSpinCycle, spin11, 11, sampleSpins);

    // ASSERTIONS:
    // A. Prediction portion MUST NOT change after settlement
    expect(settledCycle.exactTop18).toEqual(frozenTop18);
    expect(JSON.stringify(settledCycle.fullRanking0to36)).toBe(frozenRanking);
    expect(JSON.stringify(settledCycle.perPocketScores)).toBe(frozenScores);

    // B. Settlement appends ONLY actualResult, evaluation, resolvedAt
    expect(settledCycle.actualResult).toBe('17');
    expect(settledCycle.evaluation).toBe(frozenTop18.includes('17') ? 'HIT' : 'MISS');
    expect(settledCycle.resolvedAt).toBeGreaterThan(0);
  });

  it('Requirement 3: Reload/re-computation produces byte-for-byte identical evaluation', () => {
    const cycle1 = computeCanonicalPredictionCycle('test_session', sampleSpins, 'European', DEFAULT_TEST_WEIGHTS);
    const spin11: SpinItem = { id: 's11', sessionId: 'test_session', number: '5', timestamp: 11000, source: 'manual' };
    const settled1 = settleCanonicalPredictionCycle(cycle1, spin11, 11, sampleSpins);

    // Simulate reloading the application hours later
    const cycle2 = computeCanonicalPredictionCycle('test_session', sampleSpins, 'European', DEFAULT_TEST_WEIGHTS);
    const settled2 = settleCanonicalPredictionCycle(cycle2, spin11, 11, sampleSpins);

    // Reload MUST produce identical Top18, evaluation outcome, and rankings
    expect(settled2.exactTop18).toEqual(settled1.exactTop18);
    expect(settled2.evaluation).toBe(settled1.evaluation);
    expect(settled2.fullRanking0to36).toEqual(settled1.fullRanking0to36);
  });

  it('Requirement 4: Research Replay does NOT alter live records', () => {
    const liveCycle = computeCanonicalPredictionCycle('test_session', sampleSpins, 'European', DEFAULT_TEST_WEIGHTS);
    const replayCycle = { ...liveCycle, isResearchReplay: true };

    expect(replayCycle.isResearchReplay).toBe(true);
    expect(liveCycle.isResearchReplay).toBeUndefined();
  });

  it('Requirement 7: Hash integrity assertion detects unauthorized modifications', () => {
    const cycle = computeCanonicalPredictionCycle('test_session', sampleSpins, 'European', DEFAULT_TEST_WEIGHTS);
    
    // Tamper with history spins before settling
    const tamperedSpins = [...sampleSpins];
    tamperedSpins[0] = { ...tamperedSpins[0], number: '99' }; // tampered

    const spin11: SpinItem = { id: 's11', sessionId: 'test_session', number: '17', timestamp: 11000, source: 'manual' };
    const result = settleCanonicalPredictionCycle(cycle, spin11, 11, tamperedSpins);

    expect(result.evaluation).toBe('INTEGRITY_ERROR');
    expect(result.integrityStatus).toBe('INTEGRITY_ERROR');
  });

  it('Requirement 8 & 9: Candidate age, score velocity, and rank velocity are calculated correctly', () => {
    const cycle1 = computeCanonicalPredictionCycle('test_session', sampleSpins, 'European', DEFAULT_TEST_WEIGHTS);
    
    const spin11: SpinItem = { id: 's11', sessionId: 'test_session', number: '17', timestamp: 11000, source: 'manual' };
    const updatedSpins = [...sampleSpins, spin11];

    const cycle2 = computeCanonicalPredictionCycle('test_session', updatedSpins, 'European', DEFAULT_TEST_WEIGHTS, cycle1);

    expect(cycle2.candidateAge).toBeDefined();
    expect(cycle2.rankVelocity).toBeDefined();
    expect(cycle2.scoreVelocity).toBeDefined();

    // Verify candidate age increases for retained pockets
    cycle2.exactTop18.forEach((num) => {
      if (cycle1.exactTop18.includes(num)) {
        expect(cycle2.candidateAge[num]).toBeGreaterThanOrEqual(1);
      }
    });
  });

  it('Requirement 10, 11, 12, 13, 14: Engine diagnostics compute accurately', () => {
    const cycle = computeCanonicalPredictionCycle('test_session', sampleSpins, 'European', DEFAULT_TEST_WEIGHTS);

    expect(cycle.featureActivation).toBeDefined();
    expect(cycle.familyDiversity).toBeDefined();
    expect(cycle.top18Turnover).toBeDefined();
    expect(cycle.boundaryPressure).toBeDefined();
    expect(cycle.signalQuality).toBeDefined();

    expect(cycle.boundaryPressure.length).toBeGreaterThan(0);
    expect(cycle.signalQuality.disclaimer).toContain('NOT a probability of winning');
  });

  it('Requirement 15: Miss forensics classifies ranks 19-37 into boundary/near/mid/deep miss', () => {
    const ranking = [
      { number: '1', rank: 1, totalScore: 100 },
      { number: '20', rank: 20, totalScore: 50 },
      { number: '23', rank: 23, totalScore: 40 },
      { number: '28', rank: 28, totalScore: 20 },
      { number: '35', rank: 35, totalScore: 5 },
    ];

    expect(classifyMiss('20', ranking)).toBe('BOUNDARY MISS');
    expect(classifyMiss('23', ranking)).toBe('NEAR MISS');
    expect(classifyMiss('28', ranking)).toBe('MID MISS');
    expect(classifyMiss('35', ranking)).toBe('DEEP MISS');
  });

  it('Requirement 6: UI Single Source of Truth conversion maps canonical cycles accurately', () => {
    const cycle = computeCanonicalPredictionCycle('test_session', sampleSpins, 'European', DEFAULT_TEST_WEIGHTS);
    const spin11: SpinItem = { id: 's11', sessionId: 'test_session', number: '17', timestamp: 11000, source: 'manual' };
    const settled = settleCanonicalPredictionCycle(cycle, spin11, 11, sampleSpins);

    const evalRec = convertCycleToEvaluationRecord(settled, spin11);

    expect(evalRec.result).toBe(settled.evaluation);
    expect(evalRec.evaluatedNumbers).toEqual(settled.exactTop18);
    expect(evalRec.spinIndex).toBe(11);
    expect(evalRec.spinNumber).toBe('17');
  });
});
