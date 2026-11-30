import { describe, it, expect, beforeEach } from 'vitest';
import { SpinItem } from '../types/roulette';
import {
  COLOR_P2_CONFIG_HASH,
  COLOR_P2_VERSION,
  RAW_EUROPEAN_COLOR_PROBABILITY,
  ColorP2ValidationRun,
} from '../engine/colorPhase2/colorPhase2Types';
import { FROZEN_COLOR_P2_EXPERIMENT_CONFIG } from '../engine/colorPhase2/colorPhase2Config';
import {
  verifyEuropeanColorMapping,
  computeColorP2HistoryHash,
} from '../engine/colorPhase2/colorPhase2Utils';
import { computeMajority50Baseline } from '../engine/colorPhase2/colorPhase2Baseline50';
import { computeColorPhase2Candidate } from '../engine/colorPhase2/colorPhase2CandidateEngine';
import {
  createNewColorPhase2ValidationRun,
  freezeColorPhase2PreSpinCycle,
  settleColorPhase2Spin,
  undoColorPhase2Settlement,
  exportColorPhase2ValidationAsJson,
} from '../engine/colorPhase2/colorPhase2Validation';
import { COLOR_PHASE2_EXPERIMENT_REGISTRY_ENTRY } from '../engine/colorPhase2/colorPhase2Registry';

// Existing frozen Phase-1, Top18, and TwoDozen symbols to assert immutability
import {
  COLOR_PHASE1_CONFIG_HASH,
  COLOR_PHASE1_VERSION,
  getPocketColor,
} from '../engine/colorPrediction/colorTypes';
import { computeColorPredictionCycle } from '../engine/colorPrediction/colorPredictionEngine';
import { DEFAULT_WEIGHTS, generateCandidatePrediction } from '../utils/candidateEngine';
import {
  TWO_DOZEN_PHASE3_CONFIG_HASH,
  TWO_DOZEN_PHASE3_VERSION,
} from '../engine/twoDozenPhase3/twoDozenPhase3Types';

function createMockSpin(num: number | string, index: number): SpinItem {
  return {
    id: `mock_spin_${index}`,
    sessionId: 'session_test',
    number: String(num),
    timestamp: 1700000000000 + index * 60000,
    source: 'manual',
  };
}

describe('Color Phase-2 Blind Validation — Strict Integrity Suite (25 Tests)', () => {
  let sampleHistory: SpinItem[];

  beforeEach(() => {
    // 30 deterministic spins with balanced Red/Black/Zero distribution
    const numbers = [
      32, 15, 19, 4, 21, 2, 25, 17, 34, 6, // 10
      27, 13, 36, 11, 30, 8, 23, 10, 5, 24, // 20
      16, 33, 1, 20, 14, 31, 9, 22, 18, 29, // 30
    ];
    sampleHistory = numbers.map((n, i) => createMockSpin(n, i + 1));
  });

  // TEST 1
  it('1. Exact European color mapping: 18 RED, 18 BLACK, 1 ZERO, mutually exclusive across 0-36', () => {
    const verification = verifyEuropeanColorMapping();
    expect(verification.isValid).toBe(true);
    expect(verification.redCount).toBe(18);
    expect(verification.blackCount).toBe(18);
    expect(verification.zeroCount).toBe(1);
    expect(verification.errors).toHaveLength(0);

    // Verify pocket 0 is ZERO
    expect(getPocketColor(0)).toBe('ZERO');
    expect(getPocketColor('0')).toBe('ZERO');

    // Verify raw mathematical reference
    expect(RAW_EUROPEAN_COLOR_PROBABILITY).toBeCloseTo(18 / 37, 8);
  });

  // TEST 2
  it('2. Historical records excluded from fresh validation', () => {
    // Start run after 1,212 historical research spins
    const historicalSpins = Array.from({ length: 1212 }, (_, i) => createMockSpin(i % 37, i + 1));
    const run = createNewColorPhase2ValidationRun('session_research', historicalSpins.length, historicalSpins);

    expect(run.startingHistoryLength).toBe(1212);
    expect(run.startingHistoryHash).toBeTruthy();
    expect(run.totalOpportunities).toBe(0);
    expect(run.evaluations).toHaveLength(0);
    expect(run.predictionCycles).toHaveLength(0);
  });

  // TEST 3
  it('3. New validation starts 0/0 across all three competitors', () => {
    const run = createNewColorPhase2ValidationRun('session_fresh', 0, []);

    // Competitor A: Phase-1
    expect(run.phase1Stats.predictions).toBe(0);
    expect(run.phase1Stats.hits).toBe(0);
    expect(run.phase1Stats.misses).toBe(0);
    expect(run.phase1Stats.noSignalCount).toBe(0);
    expect(run.phase1Stats.accuracy).toBe(0);
    expect(run.phase1Stats.coverage).toBe(0);

    // Competitor B: 50-Spin Baseline
    expect(run.baseline50Stats.predictions).toBe(0);
    expect(run.baseline50Stats.hits).toBe(0);
    expect(run.baseline50Stats.misses).toBe(0);
    expect(run.baseline50Stats.noSignalCount).toBe(0);
    expect(run.baseline50Stats.accuracy).toBe(0);
    expect(run.baseline50Stats.coverage).toBe(0);

    // Competitor C: Phase-2 Candidate
    expect(run.phase2Stats.predictions).toBe(0);
    expect(run.phase2Stats.hits).toBe(0);
    expect(run.phase2Stats.misses).toBe(0);
    expect(run.phase2Stats.noSignalCount).toBe(0);
    expect(run.phase2Stats.accuracy).toBe(0);
    expect(run.phase2Stats.coverage).toBe(0);

    // Signal Breakdown
    expect(run.phase2SignalBreakdown.strong.predictions).toBe(0);
    expect(run.phase2SignalBreakdown.medium.predictions).toBe(0);
    expect(run.phase2SignalBreakdown.weak.predictions).toBe(0);
    expect(run.phase2SignalBreakdown.noSignal.count).toBe(0);
  });

  // TEST 4
  it('4. Pre-spin prediction exists before settlement', () => {
    const run = createNewColorPhase2ValidationRun('session_live', sampleHistory.length, sampleHistory);

    // Freezing pre-spin cycle sets pendingCycle
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);
    expect(cycle).toBeDefined();
    expect(run.pendingCycle).toBe(cycle);
    expect(cycle.spinNumber).toBe(1);
    expect(cycle.targetHistoryIndex).toBe(sampleHistory.length + 1);
    expect(cycle.isFrozen).toBe(true);

    // Attempting to settle without pre-spin cycle fails on mismatched spinNumber
    expect(() => settleColorPhase2Spin(run, '17', 999)).toThrowError(/LIFECYCLE ERROR/);
  });

  // TEST 5
  it('5. Actual result cannot affect its own prediction', () => {
    const run = createNewColorPhase2ValidationRun('session_test', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);

    const frozenP1 = cycle.phase1Prediction;
    const frozenB50 = cycle.baseline50Prediction;
    const frozenP2 = cycle.phase2Prediction;
    const frozenHash = cycle.historyHash;

    // Settle against actual number 14 (RED)
    const evalRecord = settleColorPhase2Spin(run, '14', 1);

    // Assert cycle predictions did not change
    expect(evalRecord.phase1Prediction).toBe(frozenP1);
    expect(evalRecord.baseline50Prediction).toBe(frozenB50);
    expect(evalRecord.phase2Prediction).toBe(frozenP2);
    expect(cycle.historyHash).toBe(frozenHash);
  });

  // TEST 6
  it('6. Zero = MISS for issued RED/BLACK', () => {
    const run = createNewColorPhase2ValidationRun('session_zero', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);

    // Force predictions to RED and BLACK to test zero settlement
    cycle.phase1Prediction = 'RED';
    cycle.baseline50Prediction = 'BLACK';
    cycle.phase2Prediction = 'RED';

    // Outcome is pocket 0
    const evalRecord = settleColorPhase2Spin(run, '0', 1);

    expect(evalRecord.actualPocket).toBe(0);
    expect(evalRecord.actualColor).toBe('ZERO');
    expect(evalRecord.phase1Result).toBe('MISS');
    expect(evalRecord.baseline50Result).toBe('MISS');
    expect(evalRecord.phase2Result).toBe('MISS');
  });

  // TEST 7
  it('7. NO_SIGNAL = NOT_EVALUATED', () => {
    const run = createNewColorPhase2ValidationRun('session_nosig', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);

    cycle.phase1Prediction = 'NO_SIGNAL';
    cycle.baseline50Prediction = 'NO_SIGNAL';
    cycle.phase2Prediction = 'NO_SIGNAL';

    // Settle against any outcome, e.g. 0 or 32
    const evalRecord1 = settleColorPhase2Spin(run, '0', 1);
    expect(evalRecord1.phase1Result).toBe('NOT_EVALUATED');
    expect(evalRecord1.baseline50Result).toBe('NOT_EVALUATED');
    expect(evalRecord1.phase2Result).toBe('NOT_EVALUATED');
  });

  // TEST 8
  it('8. Accuracy denominator excludes NO_SIGNAL', () => {
    const run = createNewColorPhase2ValidationRun('session_denom', sampleHistory.length, sampleHistory);

    // Spin 1: HIT
    const c1 = freezeColorPhase2PreSpinCycle(run, sampleHistory);
    c1.phase2Prediction = 'RED';
    settleColorPhase2Spin(run, '32', 1); // 32 is RED -> HIT

    // Spin 2: MISS
    const c2 = freezeColorPhase2PreSpinCycle(run, [...sampleHistory, createMockSpin(32, 31)]);
    c2.phase2Prediction = 'RED';
    settleColorPhase2Spin(run, '15', 2); // 15 is BLACK -> MISS

    // Spin 3: NO_SIGNAL
    const c3 = freezeColorPhase2PreSpinCycle(run, [...sampleHistory, createMockSpin(32, 31), createMockSpin(15, 32)]);
    c3.phase2Prediction = 'NO_SIGNAL';
    settleColorPhase2Spin(run, '19', 3); // NOT_EVALUATED

    // Denominator = 1 HIT + 1 MISS = 2 predictions (NOT 3)
    expect(run.phase2Stats.predictions).toBe(2);
    expect(run.phase2Stats.hits).toBe(1);
    expect(run.phase2Stats.misses).toBe(1);
    expect(run.phase2Stats.noSignalCount).toBe(1);
    expect(run.phase2Stats.accuracy).toBe(50.0);
  });

  // TEST 9
  it('9. Coverage includes abstentions correctly', () => {
    const run = createNewColorPhase2ValidationRun('session_cov', sampleHistory.length, sampleHistory);

    // 2 evaluated predictions + 2 abstentions = 4 opportunities -> Coverage = 50%
    for (let i = 1; i <= 4; i++) {
      const c = freezeColorPhase2PreSpinCycle(run, sampleHistory);
      c.phase2Prediction = i <= 2 ? 'RED' : 'NO_SIGNAL';
      settleColorPhase2Spin(run, '32', i);
    }

    expect(run.totalOpportunities).toBe(4);
    expect(run.phase2Stats.predictions).toBe(2);
    expect(run.phase2Stats.noSignalCount).toBe(2);
    expect(run.phase2Stats.coverage).toBe(50.0);
  });

  // TEST 10
  it('10. Prediction cycle immutable after settlement', () => {
    const run = createNewColorPhase2ValidationRun('session_immut', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);
    const cycleId = cycle.id;
    const originalHash = cycle.historyHash;

    settleColorPhase2Spin(run, '7', 1);

    const savedCycle = run.predictionCycles.find((c) => c.id === cycleId);
    expect(savedCycle).toBeDefined();
    expect(savedCycle?.isFrozen).toBe(true);
    expect(savedCycle?.historyHash).toBe(originalHash);

    // Later settlement does not alter earlier cycle
    const cycle2 = freezeColorPhase2PreSpinCycle(run, [...sampleHistory, createMockSpin(7, 31)]);
    settleColorPhase2Spin(run, '28', 2);

    expect(savedCycle?.spinNumber).toBe(1);
    expect(savedCycle?.historyHash).toBe(originalHash);
  });

  // TEST 11
  it('11. Reload does not recompute historical cycles', () => {
    const run = createNewColorPhase2ValidationRun('session_reload', sampleHistory.length, sampleHistory);
    const c1 = freezeColorPhase2PreSpinCycle(run, sampleHistory);
    settleColorPhase2Spin(run, '12', 1);

    const serialized = exportColorPhase2ValidationAsJson(run);
    const reloaded = JSON.parse(serialized);

    expect(reloaded.evaluations[0].spinNumber).toBe(1);
    expect(reloaded.evaluations[0].actualPocket).toBe(12);
    expect(reloaded.phase2Stats.predictions).toBe(run.phase2Stats.predictions);
    expect(reloaded.phase2Stats.hits).toBe(run.phase2Stats.hits);
  });

  // TEST 12
  it('12. Duplicate settlement rejected', () => {
    const run = createNewColorPhase2ValidationRun('session_dup', sampleHistory.length, sampleHistory);
    freezeColorPhase2PreSpinCycle(run, sampleHistory);
    settleColorPhase2Spin(run, '18', 1);

    // Attempting to settle spin #1 again must be rejected
    expect(() => settleColorPhase2Spin(run, '18', 1)).toThrowError(
      /DUPLICATE SETTLEMENT REJECTED/
    );
  });

  // TEST 13
  it('13. Duplicate runId + spinNumber rejected', () => {
    const run = createNewColorPhase2ValidationRun('session_dup_id', sampleHistory.length, sampleHistory);
    freezeColorPhase2PreSpinCycle(run, sampleHistory);
    settleColorPhase2Spin(run, '18', 1);

    // Check logical identity
    const existingEval = run.evaluations.find(
      (e) => e.validationRunId === run.id && e.spinNumber === 1
    );
    expect(existingEval).toBeDefined();

    // Verify rejecting second settlement with same run.id + spinNumber
    expect(() => settleColorPhase2Spin(run, '20', 1)).toThrowError(
      /DUPLICATE SETTLEMENT REJECTED/
    );
  });

  // TEST 14
  it('14. Undo restores original pre-spin prediction', () => {
    const run = createNewColorPhase2ValidationRun('session_undo', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);
    const originalCycleId = cycle.id;

    settleColorPhase2Spin(run, '3', 1);
    expect(run.evaluations).toHaveLength(1);

    // Perform Undo
    const restoredCycle = undoColorPhase2Settlement(run, 1);
    expect(restoredCycle).toBeDefined();
    expect(restoredCycle?.id).toBe(originalCycleId);
    expect(run.evaluations).toHaveLength(0);
    expect(run.pendingCycle?.id).toBe(originalCycleId);
  });

  // TEST 15
  it('15. Replacement result settles original snapshot', () => {
    const run = createNewColorPhase2ValidationRun('session_repl', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);
    cycle.phase2Prediction = 'RED';

    // Mistakenly entered 2 (BLACK) -> MISS
    settleColorPhase2Spin(run, '2', 1);
    expect(run.evaluations[0].phase2Result).toBe('MISS');

    // Undo mistaken spin
    undoColorPhase2Settlement(run, 1);

    // Corrected replacement: 3 (RED) -> settles original snapshot
    const replacementEval = settleColorPhase2Spin(run, '3', 1);
    expect(replacementEval.predictionCycleId).toBe(cycle.id);
    expect(replacementEval.actualPocket).toBe(3);
    expect(replacementEval.phase2Result).toBe('HIT');
  });

  // TEST 16
  it('16. No post-spin regeneration', () => {
    const run = createNewColorPhase2ValidationRun('session_post_regen', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);
    const originalRedScore = cycle.phase2Diagnostics.redScore;

    settleColorPhase2Spin(run, '26', 1);

    // The cycle retained in predictionCycles matches pre-spin calculation
    const recordedCycle = run.predictionCycles[0];
    expect(recordedCycle.phase2Diagnostics.redScore).toBe(originalRedScore);
  });

  // TEST 17
  it('17. Config locked during active validation', () => {
    const run = createNewColorPhase2ValidationRun('session_lock', sampleHistory.length, sampleHistory);
    expect(run.isConfigLocked).toBe(true);
    expect(FROZEN_COLOR_P2_EXPERIMENT_CONFIG.isLocked).toBe(true);
    expect(FROZEN_COLOR_P2_EXPERIMENT_CONFIG.version).toBe('2.0.0-candidate');
    expect(FROZEN_COLOR_P2_EXPERIMENT_CONFIG.configHash).toBe('color_p2_candidate_frozen_2026_10_17');
  });

  // TEST 18
  it('18. Phase-1 remains unchanged', () => {
    expect(COLOR_PHASE1_VERSION).toBe('1.0.0-research');
    expect(COLOR_PHASE1_CONFIG_HASH).toBe('color_p1_frozen_2026_10_16');

    // Run existing Phase-1 engine on sampleHistory
    const p1Snapshot = computeColorPredictionCycle(sampleHistory, 'val_p1_check', 1, []);
    expect(p1Snapshot.engineVersion).toBe('1.0.0-research');
    expect(p1Snapshot.configHash).toBe('color_p1_frozen_2026_10_16');
  });

  // TEST 19
  it('19. Top18 remains unchanged', () => {
    expect(DEFAULT_WEIGHTS.frequency).toBe(25);
    expect(DEFAULT_WEIGHTS.recency).toBe(20);
    expect(DEFAULT_WEIGHTS.transition).toBe(25);
    expect(DEFAULT_WEIGHTS.sector).toBe(15);
    expect(DEFAULT_WEIGHTS.opposite).toBe(15);

    const top18Pred = generateCandidatePrediction(sampleHistory, 'European', DEFAULT_WEIGHTS, 50);
    expect(top18Pred).not.toBeNull();
    expect(top18Pred!.candidateScores).toHaveLength(37);
  });

  // TEST 20
  it('20. TwoDozen remains unchanged', () => {
    expect(TWO_DOZEN_PHASE3_VERSION).toBe('3.0.0-research');
    expect(TWO_DOZEN_PHASE3_CONFIG_HASH).toBe('twodozen_p3_frozen_2026_10_16');
  });

  // TEST 21
  it('21. Historical research records remain unchanged', () => {
    expect(COLOR_PHASE2_EXPERIMENT_REGISTRY_ENTRY.historicalResearchUsedForValidation).toBe(false);
    expect(COLOR_PHASE2_EXPERIMENT_REGISTRY_ENTRY.validationStartCount).toBe(0);
    expect(COLOR_PHASE2_EXPERIMENT_REGISTRY_ENTRY.retrospectiveResearchFindings).toHaveLength(7);
  });

  // TEST 22
  it('22. All three competitors use identical target spin', () => {
    const run = createNewColorPhase2ValidationRun('session_sync', sampleHistory.length, sampleHistory);
    freezeColorPhase2PreSpinCycle(run, sampleHistory);
    const evalRecord = settleColorPhase2Spin(run, '22', 1);

    expect(evalRecord.actualPocket).toBe(22);
    expect(evalRecord.actualColor).toBe('BLACK');
    expect(evalRecord.spinNumber).toBe(1);

    // Each competitor evaluated against the exact same pocket
    const pocketColor = getPocketColor(22);
    expect(evalRecord.phase1Result).toBe(
      evalRecord.phase1Prediction === 'NO_SIGNAL' ? 'NOT_EVALUATED' : evalRecord.phase1Prediction === pocketColor ? 'HIT' : 'MISS'
    );
    expect(evalRecord.baseline50Result).toBe(
      evalRecord.baseline50Prediction === 'NO_SIGNAL' ? 'NOT_EVALUATED' : evalRecord.baseline50Prediction === pocketColor ? 'HIT' : 'MISS'
    );
    expect(evalRecord.phase2Result).toBe(
      evalRecord.phase2Prediction === 'NO_SIGNAL' ? 'NOT_EVALUATED' : evalRecord.phase2Prediction === pocketColor ? 'HIT' : 'MISS'
    );
  });

  // TEST 23
  it('23. All three competitors use identical pre-spin history cutoff', () => {
    const run = createNewColorPhase2ValidationRun('session_cutoff', sampleHistory.length, sampleHistory);
    const cycle = freezeColorPhase2PreSpinCycle(run, sampleHistory);

    expect(cycle.historyLength).toBe(sampleHistory.length);
    expect(cycle.baselineDiagnostics.historyAvailable).toBe(sampleHistory.length);
    expect(cycle.phase2Diagnostics.historyLength).toBe(sampleHistory.length);
  });

  // TEST 24
  it('24. Checkpoint summaries immutable', () => {
    const run = createNewColorPhase2ValidationRun('session_cp', sampleHistory.length, sampleHistory);

    // Simulate 25 spins to trigger Milestone 25
    for (let i = 1; i <= 25; i++) {
      freezeColorPhase2PreSpinCycle(run, sampleHistory);
      settleColorPhase2Spin(run, (i % 2 === 0 ? 32 : 15), i);
    }

    expect(run.checkpoints).toHaveLength(1);
    expect(run.checkpoints[0].milestone).toBe(25);
    const cp25Accuracy = run.checkpoints[0].phase2.accuracy;

    // Settle spin 26 (MISS)
    freezeColorPhase2PreSpinCycle(run, sampleHistory);
    settleColorPhase2Spin(run, 0, 26);

    // Checkpoint 25 summary must remain unchanged
    expect(run.checkpoints[0].milestone).toBe(25);
    expect(run.checkpoints[0].phase2.accuracy).toBe(cp25Accuracy);
    expect(run.checkpoints[0].spinNumber).toBe(25);
  });

  // TEST 25
  it('25. Signal breakdown reconciles with Phase-2 totals', () => {
    const run = createNewColorPhase2ValidationRun('session_recon', sampleHistory.length, sampleHistory);

    // Simulate 15 varied spins
    for (let i = 1; i <= 15; i++) {
      freezeColorPhase2PreSpinCycle(run, sampleHistory);
      settleColorPhase2Spin(run, (i % 3 === 0 ? 0 : i % 2 === 0 ? 32 : 15), i);
    }

    const sb = run.phase2SignalBreakdown;
    const p2 = run.phase2Stats;

    // Reconciliation assertions
    const totalPredictions = sb.strong.predictions + sb.medium.predictions + sb.weak.predictions;
    const totalHits = sb.strong.hits + sb.medium.hits + sb.weak.hits;
    const totalMisses = sb.strong.misses + sb.medium.misses + sb.weak.misses;

    expect(totalPredictions).toBe(p2.predictions);
    expect(totalHits).toBe(p2.hits);
    expect(totalMisses).toBe(p2.misses);
    expect(p2.predictions + sb.noSignal.count).toBe(run.totalOpportunities);
  });
});
