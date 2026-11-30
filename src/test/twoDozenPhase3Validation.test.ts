import { describe, it, expect, beforeEach } from 'vitest';
import { SpinItem } from '../types/roulette';
import {
  getPocketDozen,
  DOZEN_POCKETS,
  EXCLUSION_TO_PAIR_MAP,
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  TWO_DOZEN_BREAK_EVEN_REFERENCE,
  TWO_DOZEN_PHASE3_VERSION,
  TWO_DOZEN_PHASE3_CONFIG_HASH,
  TWO_DOZEN_PHASE3_FROZEN,
  DozenId,
} from '../engine/twoDozenPhase3/twoDozenPhase3Types';
import {
  computeTwoDozenPhase3PredictionCycle,
} from '../engine/twoDozenPhase3/excludedDozenEngine';
import {
  computeTwoDozenSignalQualityV3,
} from '../engine/twoDozenPhase3/twoDozenSignalQualityV3';
import {
  createNewTwoDozenPhase3ValidationRun,
  freezeTwoDozenPhase3PreSpinSnapshot,
  settleTwoDozenPhase3Spin,
  saveTwoDozenPhase3ValidationRun,
  loadTwoDozenPhase3ValidationRun,
  TWO_DOZEN_PHASE3_STORAGE_KEY,
} from '../engine/twoDozenPhase3/twoDozenPhase3Validation';
import {
  computeFamilyC_Transitions,
  computeFamilyD_MarkovSequence,
  computeZeroDiagnostics,
} from '../engine/twoDozenPhase3/twoDozenFeatureFamilies';
import { ENGINE_V1_FROZEN } from '../utils/canonicalEngine';
import { ENGINE_V2_PHASE1_FROZEN } from '../engine/v2/ResearchEngineV2';
import { ENGINE_V2_PHASE2_FROZEN } from '../engine/v2phase2/ResearchEnginePhase2';

function createMockSpins(numbers: (number | string)[]): SpinItem[] {
  return numbers.map((n, i) => ({
    id: `spin_${i + 1}`,
    sessionId: 'session_test',
    number: String(n),
    timestamp: 1700000000000 + i * 60000,
    source: 'manual',
  }));
}

describe('Two-Dozen Phase-3 Research Engine & Validation Invariants', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Dozen pocket boundaries strictly conform to European roulette standards (D1=1-12, D2=13-24, D3=25-36, 0=ZERO)', () => {
    expect(DOZEN_POCKETS.D1).toHaveLength(12);
    expect(DOZEN_POCKETS.D2).toHaveLength(12);
    expect(DOZEN_POCKETS.D3).toHaveLength(12);

    expect(getPocketDozen(1)).toBe('D1');
    expect(getPocketDozen(12)).toBe('D1');
    expect(getPocketDozen(13)).toBe('D2');
    expect(getPocketDozen(24)).toBe('D2');
    expect(getPocketDozen(25)).toBe('D3');
    expect(getPocketDozen(36)).toBe('D3');
    expect(getPocketDozen(0)).toBeNull();
    expect(getPocketDozen('0')).toBeNull();
  });

  it('2. Exactly one dozen is excluded and exactly two unique dozens are selected when prediction is issued', () => {
    // Generate 40 spins heavily concentrated in D1 and D2 to form clear exclusion on D3
    const numbers = [
      1, 2, 14, 15, 3, 16, 5, 18, 2, 13, 7, 19, 8, 20, 9, 21, 10, 22, 11, 23,
      4, 17, 6, 24, 1, 14, 2, 15, 3, 16, 4, 17, 5, 18, 6, 19, 7, 20, 8, 21
    ];
    const spins = createMockSpins(numbers);
    const cycle = computeTwoDozenPhase3PredictionCycle(spins, 'European');

    expect(cycle.exclusionAction).toBe('EXCLUDE_D3');
    expect(cycle.bestExcludedDozen).toBe('D3');
    expect(cycle.selectedPair).toBe('D1+D2');
    expect(cycle.selectedDozens).toEqual(['D1', 'D2']);
    expect(cycle.selectedDozens).toHaveLength(2);
    expect(new Set(cycle.selectedDozens).size).toBe(2);
  });

  it('3. Exclusion mapping identity: EXCLUDE_D1 -> D2+D3, EXCLUDE_D2 -> D1+D3, EXCLUDE_D3 -> D1+D2', () => {
    expect(EXCLUSION_TO_PAIR_MAP.EXCLUDE_D1).toBe('D2+D3');
    expect(EXCLUSION_TO_PAIR_MAP.EXCLUDE_D2).toBe('D1+D3');
    expect(EXCLUSION_TO_PAIR_MAP.EXCLUDE_D3).toBe('D1+D2');
  });

  it('4. Settlement logic: actual in selected dozen -> HIT, actual in excluded dozen -> MISS, 0 -> MISS', () => {
    const run = createNewTwoDozenPhase3ValidationRun('sess_1', 0);
    const numbers = [
      1, 2, 14, 15, 3, 16, 5, 18, 2, 13, 7, 19, 8, 20, 9, 21, 10, 22, 11, 23,
      4, 17, 6, 24, 1, 14, 2, 15, 3, 16, 4, 17, 5, 18, 6, 19, 7, 20, 8, 21
    ];
    const spins = createMockSpins(numbers);

    // Freeze pre-spin snapshot (selected D1+D2, excluded D3)
    freezeTwoDozenPhase3PreSpinSnapshot(run, spins, 'European');
    expect(run.pendingPreSpinSnapshot?.selectedPair).toBe('D1+D2');

    // Case A: Spin lands in D1 (pocket 5) -> HIT
    const rec1 = settleTwoDozenPhase3Spin(run, '5', 41);
    expect(rec1.isHit).toBe(true);
    expect(rec1.isMiss).toBe(false);
    expect(rec1.actualDozenRank).toBe('SELECTED_HIGH_CONF');
    expect(rec1.exclusionEvaluation).toBe('CORRECT_EXCLUSION');

    // Case B: Spin lands in excluded D3 (pocket 30) -> MISS
    freezeTwoDozenPhase3PreSpinSnapshot(run, [...spins, { id: 's41', sessionId: 'session_test', number: '5', timestamp: 1, source: 'manual' }], 'European');
    const rec2 = settleTwoDozenPhase3Spin(run, '30', 42);
    expect(rec2.isHit).toBe(false);
    expect(rec2.isMiss).toBe(true);
    expect(rec2.actualDozenRank).toBe('EXCLUDED');
    expect(rec2.exclusionEvaluation).toBe('INCORRECT_EXCLUSION');

    // Case C: Spin lands on 0 -> STRICT MISS
    freezeTwoDozenPhase3PreSpinSnapshot(run, [...spins, { id: 's41', sessionId: 'session_test', number: '5', timestamp: 1, source: 'manual' }, { id: 's42', sessionId: 'session_test', number: '30', timestamp: 2, source: 'manual' }], 'European');
    const rec3 = settleTwoDozenPhase3Spin(run, '0', 43);
    expect(rec3.isHit).toBe(false);
    expect(rec3.isMiss).toBe(true);
    expect(rec3.actualDozenRank).toBe('ZERO');
    expect(rec3.exclusionEvaluation).toBe('ZERO_OUTCOME');
  });

  it('5. NO_SIGNAL issues no betting pair and is not counted as a HIT or actionable bet', () => {
    // Zero history or very short noisy history produces NO_SIGNAL
    const spins = createMockSpins([1, 13, 25]);
    const cycle = computeTwoDozenPhase3PredictionCycle(spins, 'European');

    expect(cycle.exclusionAction).toBe('NO_SIGNAL');
    expect(cycle.selectedPair).toBeNull();
    expect(cycle.selectedDozens).toEqual([]);

    const run = createNewTwoDozenPhase3ValidationRun('sess_test', 0);
    freezeTwoDozenPhase3PreSpinSnapshot(run, spins, 'European');
    const rec = settleTwoDozenPhase3Spin(run, '1', 1);

    expect(rec.isActionable).toBe(false);
    expect(rec.isAbstained).toBe(true);
    expect(rec.isHit).toBe(false);
    expect(rec.isMiss).toBe(false);
    expect(run.hits).toBe(0);
    expect(run.misses).toBe(0);
    expect(run.abstentionsCount).toBe(1);
  });

  it('6. All four signal quality labels (STRONG, MEDIUM, WEAK, NO_SIGNAL) are structurally reachable', () => {
    // 1. STRONG: large margin, high agreement, low entropy, high reliability
    const strong = computeTwoDozenSignalQualityV3({
      exclusionMargin: 35,
      effectiveIndependentFamilies: 6,
      familyAgreement: 0.90,
      horizonAgreement: 1.0,
      transitionReliability: 0.85,
      markovReliability: 0.90,
      regimeStability: 0.95,
      entropy: 0.40,
      historyLength: 60,
      pairReliability: 0.80,
      exclusionCalibration: 0.90,
    });
    expect(strong.label).toBe('STRONG');
    expect(strong.score).toBeGreaterThanOrEqual(65);

    // 2. MEDIUM: moderate margin and agreement
    const medium = computeTwoDozenSignalQualityV3({
      exclusionMargin: 15,
      effectiveIndependentFamilies: 4,
      familyAgreement: 0.60,
      horizonAgreement: 0.60,
      transitionReliability: 0.60,
      markovReliability: 0.60,
      regimeStability: 0.50,
      entropy: 1.10,
      historyLength: 40,
      pairReliability: 0.65,
      exclusionCalibration: 0.65,
    });
    expect(medium.label).toBe('MEDIUM');
    expect(medium.score).toBeGreaterThanOrEqual(38);
    expect(medium.score).toBeLessThan(65);

    // 3. WEAK: low margin, low sample size
    const weak = computeTwoDozenSignalQualityV3({
      exclusionMargin: 8,
      effectiveIndependentFamilies: 3,
      familyAgreement: 0.40,
      horizonAgreement: 0.33,
      transitionReliability: 0.40,
      markovReliability: 0.40,
      regimeStability: 0.30,
      entropy: 1.35,
      historyLength: 18,
      pairReliability: 0.50,
      exclusionCalibration: 0.50,
    });
    expect(weak.label).toBe('WEAK');
    expect(weak.score).toBeGreaterThanOrEqual(12);
    expect(weak.score).toBeLessThan(38);

    // 4. NO_SIGNAL: high entropy, extreme uncertainty, tiny history
    const noSignal = computeTwoDozenSignalQualityV3({
      exclusionMargin: 1,
      effectiveIndependentFamilies: 2,
      familyAgreement: 0.33,
      horizonAgreement: 0.10,
      transitionReliability: 0.10,
      markovReliability: 0.10,
      regimeStability: 0.10,
      entropy: 1.58,
      historyLength: 8,
      pairReliability: 0.33,
      exclusionCalibration: 0.33,
    });
    expect(noSignal.label).toBe('NO_SIGNAL');
    expect(noSignal.score).toBeLessThan(12);
    expect(noSignal.shouldAbstain).toBe(true);
  });

  it('7. Empirical Bayes Transition Shrinkage never produces hard 0% probability on sparse evidence', () => {
    // 3 spins: only 1 observed transition D1 -> D2
    const dozenHistory = [
      { dozen: 'D1' as DozenId },
      { dozen: 'D2' as DozenId },
      { dozen: 'D1' as DozenId },
    ];
    const out = computeFamilyC_Transitions(dozenHistory);
    const diag = out.diagnostics as { shrunkProbabilities: Record<DozenId, number> };

    expect(diag.shrunkProbabilities.D3).toBeGreaterThan(0.15); // Shrunk toward 12/37 (~0.324)
    expect(diag.shrunkProbabilities.D3).toBeLessThan(0.35);
  });

  it('8. Markov Sequence backoff gracefully degrades when context support is small', () => {
    const dozenHistory = [
      { dozen: 'D1' as DozenId },
      { dozen: 'D2' as DozenId },
      { dozen: 'D3' as DozenId },
      { dozen: 'D1' as DozenId },
    ];
    const out = computeFamilyD_MarkovSequence(dozenHistory);
    const diag = out.diagnostics as { orderUsed: number; backoffLevel: number };

    // With only 4 spins, cannot use order-3 or order-2 (require 6 and 4 context counts)
    expect(diag.orderUsed).toBeLessThanOrEqual(1);
    expect(out.reliability).toBeLessThan(0.60);
  });

  it('9. Zero diagnostics accurately tracks zero recency, gap, frequency, and transition probability', () => {
    const spins = createMockSpins([0, 5, 10, 15, 20]);
    const diag = computeZeroDiagnostics(spins);

    expect(diag.zeroRecency).toBe(4);
    expect(diag.zeroGap).toBe(4);
    expect(diag.zeroFrequency5).toBe(1 / 5);
    expect(diag.zeroProbabilityDiagnostic).toBeGreaterThan(0.01);
  });

  it('10. Pre-spin snapshot freeze and duplicate settlement protection', () => {
    const run = createNewTwoDozenPhase3ValidationRun('sess_dup', 10);
    const spins = createMockSpins([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    freezeTwoDozenPhase3PreSpinSnapshot(run, spins, 'European');
    expect(run.pendingPreSpinSnapshot).not.toBeNull();

    // First settlement succeeds
    settleTwoDozenPhase3Spin(run, '15', 11);
    expect(run.records).toHaveLength(1);
    expect(run.totalSpins).toBe(1);

    // Attempting duplicate settlement with same spinIndex throws error
    expect(() => {
      settleTwoDozenPhase3Spin(run, '15', 11);
    }).toThrow();
  });

  it('11. Fresh validation start invariants: starts at exactly 0 spins, 0 hits, 0 misses, config locked', () => {
    const run = createNewTwoDozenPhase3ValidationRun('sess_fresh', 50);

    expect(run.totalSpins).toBe(0);
    expect(run.predictionsIssued).toBe(0);
    expect(run.abstentionsCount).toBe(0);
    expect(run.hits).toBe(0);
    expect(run.misses).toBe(0);
    expect(run.coverageRate).toBe(0);
    expect(run.conditionalHitRate).toBe(0);
    expect(run.isConfigLocked).toBe(true);
    expect(run.status).toBe('ACTIVE');
    expect(run.engineVersion).toBe(TWO_DOZEN_PHASE3_VERSION);
    expect(run.configHash).toBe(TWO_DOZEN_PHASE3_CONFIG_HASH);
  });

  it('12. Storage persistence and reload immutability: reloaded run matches saved state exactly', () => {
    const run = createNewTwoDozenPhase3ValidationRun('sess_storage', 20);
    const spins = createMockSpins([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    freezeTwoDozenPhase3PreSpinSnapshot(run, spins, 'European');
    settleTwoDozenPhase3Spin(run, '14', 21);

    saveTwoDozenPhase3ValidationRun(run);
    const loaded = loadTwoDozenPhase3ValidationRun();

    expect(loaded).not.toBeNull();
    expect(loaded?.validationRunId).toBe(run.validationRunId);
    expect(loaded?.totalSpins).toBe(1);
    expect(loaded?.hits).toBe(run.hits);
    expect(loaded?.misses).toBe(run.misses);
    expect(loaded?.records[0].actualNumber).toBe(14);
    expect(loaded?.records[0].preSpinSnapshot.predictionId).toBe(run.records[0].preSpinSnapshot.predictionId);
  });

  it('13. Immutability of earlier engines: Production V1, Frozen V2 Phase-1, and Frozen V2 Phase-2 remain untouched', () => {
    expect(ENGINE_V1_FROZEN.engineVersion).toBe('1.0.0-canonical');
    expect(ENGINE_V1_FROZEN.configHash).toBe('v1_canonical_frozen_hash_2026');

    expect(ENGINE_V2_PHASE1_FROZEN.engineVersion).toBe('2.0.1-phase1');
    expect(ENGINE_V2_PHASE1_FROZEN.configHash).toBe('v2_phase1_frozen_2026_10_15');

    expect(ENGINE_V2_PHASE2_FROZEN.engineVersion).toBe('2.1.0-research');
    expect(ENGINE_V2_PHASE2_FROZEN.configHash).toBe('v2_phase2_frozen_2026_10_15');

    expect(TWO_DOZEN_PHASE3_FROZEN.engineVersion).toBe('3.0.0-research');
    expect(TWO_DOZEN_PHASE3_FROZEN.configHash).toBe('twodozen_p3_frozen_2026_10_16');
  });
});
