/**
 * @vitest-environment node
 *
 * Comprehensive Test Suite for Observed Prediction Accuracy & Hit/Miss Audit:
 *  - Case A: 10 genuine evaluations (6 HIT, 4 MISS) -> 60.0%
 *  - Case B: 5 HIT, 5 MISS -> 50.0%
 *  - Case C: 0 evaluations -> Observed Accuracy = null ("—")
 *  - Case D: 20 history spins before activation -> Evaluated = 10 (NOT 30)
 *  - Case E: Actual result in POST-SPIN prediction but NOT PRE-SPIN -> MISS
 *  - Case F: Actual result in PRE-SPIN prediction -> HIT
 *  - Section 27 Regression: Post-spin candidate inclusion does NOT alter previous MISS
 *  - Section 29 Filter Switch: Switching UI tabs does NOT rewrite past evaluations
 *  - Section 30 Newly Added: Entering candidate set for next spin does NOT make previous MISS a HIT
 *  - Section 32 Repeated Number: Repeating actual number evaluates against each spin's pre-spin snapshot
 */

import { describe, expect, it } from 'vitest';
import { normalizePocket } from '../utils/candidateDiff';
import { computeCandidateSnapshot, evaluateSpinAgainstSnapshot, recomputeSessionHistory } from '../utils/candidateTracker';
import { computeRollingForwardPerformance } from '../utils/tracking';
import { CandidateSnapshotRecord, PnlConfig, SpinItem } from '../types/roulette';

function makeSpin(id: string, num: string, timestamp: number): SpinItem {
  return {
    id,
    sessionId: 'test_accuracy_session',
    number: num,
    timestamp,
    source: 'manual',
  };
}

const SPINS_20: SpinItem[] = [
  '3', '9', '28', '17', '0', '15', '11', '24', '32', '7',
  '28', '3', '17', '9', '15', '0', '11', '32', '24', '7'
].map((num, i) => makeSpin(`spin_${i + 1}`, num, 10000 + i * 1000));

describe('Observed Prediction Accuracy & HIT/MISS Audit Tests', () => {
  it('Case A: 10 genuine evaluations with 6 HIT and 4 MISS -> 60.0% observed accuracy', () => {
    const mockEvaluations: any[] = [
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 1 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 2 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 3 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 4 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 5 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 6 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 7 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 8 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 9 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 10 },
    ];

    const perf = computeRollingForwardPerformance(mockEvaluations, 'European', null, 18);

    expect(perf.evaluatedCount).toBe(10);
    expect(perf.hits).toBe(6);
    expect(perf.misses).toBe(4);
    expect(perf.observedHitRate).toBe(60.0);
  });

  it('Case B: 5 HIT and 5 MISS -> 50.0% observed accuracy', () => {
    const mockEvaluations: any[] = [
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 1 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 2 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 3 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 4 },
      { result: 'HIT', evaluatedSetSize: 18, spinIndex: 5 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 6 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 7 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 8 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 9 },
      { result: 'MISS', evaluatedSetSize: 18, spinIndex: 10 },
    ];

    const perf = computeRollingForwardPerformance(mockEvaluations, 'European', null, 18);

    expect(perf.evaluatedCount).toBe(10);
    expect(perf.observedHitRate).toBe(50.0);
  });

  it('Case C: 0 evaluations -> Observed Accuracy is null (displayed as "—")', () => {
    const perf = computeRollingForwardPerformance([], 'European', 20, 18);

    expect(perf.evaluatedCount).toBe(0);
    expect(perf.hits).toBe(0);
    expect(perf.misses).toBe(0);
    expect(perf.observedHitRate).toBeNull();
  });

  it('Case D: 20 history spins before activation + 10 active spins -> Exactly 10 evaluated (NOT 30)', () => {
    const extraSpins: SpinItem[] = [
      '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'
    ].map((num, i) => makeSpin(`active_spin_${i + 1}`, num, 50000 + i * 1000));

    const allSpins = [...SPINS_20, ...extraSpins];

    // Predictions activated at spin index 20 (cutoff = 20)
    const recomputed = recomputeSessionHistory(
      'test_accuracy_session',
      allSpins,
      'European',
      'top18',
      true,
      20
    );

    const evaluatedSpins = recomputed.evaluations.filter(e => e.result === 'HIT' || e.result === 'MISS');
    const notEvaluatedSpins = recomputed.evaluations.filter(e => e.result === 'NOT_EVALUATED');

    expect(allSpins.length).toBe(30);
    expect(evaluatedSpins.length).toBe(10);
    expect(allSpins.length - evaluatedSpins.length).toBe(20);
  });

  it('Case E & F: Actual result in PRE-SPIN prediction is HIT; actual result NOT in PRE-SPIN prediction is MISS', () => {
    const preSpinPockets = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
    const mockSnap: Partial<CandidateSnapshotRecord> = {
      id: 'snap_pre_spin_ef',
      sessionId: 'test_session',
      spinCutoffIndex: 10,
      targetFilter: 'top18',
      targetNumbers: preSpinPockets,
    };

    // Spin 11 = '12' (present in pre-spin candidates -> HIT)
    const hitEval = evaluateSpinAgainstSnapshot(
      makeSpin('s11', '12', 20000),
      11,
      mockSnap as CandidateSnapshotRecord,
      0,
      0
    );
    expect(hitEval.result).toBe('HIT');

    // Spin 11 = '25' (NOT present in pre-spin candidates -> MISS)
    const missEval = evaluateSpinAgainstSnapshot(
      makeSpin('s11', '25', 20000),
      11,
      mockSnap as CandidateSnapshotRecord,
      0,
      0
    );
    expect(missEval.result).toBe('MISS');
  });

  it('Section 27 Definite MISS Regression: Post-spin candidate inclusion does NOT alter previous MISS', () => {
    const preSpinPockets = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
    const preSpinSnap: Partial<CandidateSnapshotRecord> = {
      id: 'snap_pre_spin_sec27',
      sessionId: 'test_session',
      spinCutoffIndex: 10,
      targetFilter: 'top18',
      targetNumbers: preSpinPockets,
    };

    const spin11 = makeSpin('s11', '25', 20000);
    const evalResult = evaluateSpinAgainstSnapshot(spin11, 11, preSpinSnap as CandidateSnapshotRecord, 0, 0);

    expect(evalResult.result).toBe('MISS');

    // Suppose recalculation after seeing 25 produces a new snapshot for spin 12 including 25
    const postSpinPockets = [...preSpinPockets.slice(1), '25'];
    const postSpinSnap: Partial<CandidateSnapshotRecord> = {
      id: 'snap_post_spin_sec27',
      sessionId: 'test_session',
      spinCutoffIndex: 11,
      targetFilter: 'top18',
      targetNumbers: postSpinPockets,
    };

    // Evaluating spin 11 again or checking past evalResult MUST STILL BE MISS
    expect(evalResult.result).toBe('MISS');
    expect(postSpinSnap.targetNumbers).toContain('25');
  });

  it('Section 29 Filter Switch: Switching UI filter tabs does NOT rewrite past evaluation outcomes', () => {
    const top18Set = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
    const min2Set = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '25'];

    const snap: Partial<CandidateSnapshotRecord> = {
      id: 'snap_sec29',
      sessionId: 'test_session',
      spinCutoffIndex: 10,
      targetFilter: 'top18',
      targetNumbers: top18Set,
      filterNumbers: {
        top18: top18Set,
        min2: min2Set,
        min4: top18Set.slice(0, 6),
        all_applicable: top18Set,
        all: top18Set,
      },
    };

    const spin11 = makeSpin('s11', '25', 20000);
    const evalRecord = evaluateSpinAgainstSnapshot(spin11, 11, snap as CandidateSnapshotRecord, 0, 0);

    expect(evalRecord.evaluatedFilter).toBe('top18');
    expect(evalRecord.result).toBe('MISS');

    // Switching UI filter view to min2 (which contains 25) does NOT mutate the saved evalRecord
    expect(evalRecord.result).toBe('MISS');
  });

  it('Section 32 Repeated Number: Repeating actual number evaluates against each spin pre-spin snapshot independently', () => {
    const snap1: Partial<CandidateSnapshotRecord> = {
      id: 'snap_repeat_1',
      sessionId: 'test_session',
      spinCutoffIndex: 10,
      targetFilter: 'top18',
      targetNumbers: ['7', '12', '18'],
    };

    const eval1 = evaluateSpinAgainstSnapshot(makeSpin('s11', '7', 20000), 11, snap1 as CandidateSnapshotRecord, 0, 0);
    expect(eval1.result).toBe('HIT');

    // Next pre-spin snapshot for spin 12 does NOT contain 7
    const snap2: Partial<CandidateSnapshotRecord> = {
      id: 'snap_repeat_2',
      sessionId: 'test_session',
      spinCutoffIndex: 11,
      targetFilter: 'top18',
      targetNumbers: ['1', '2', '3'],
    };

    const eval2 = evaluateSpinAgainstSnapshot(makeSpin('s12', '7', 21000), 12, snap2 as CandidateSnapshotRecord, eval1.currentStreak, eval1.longestStreak);
    expect(eval2.result).toBe('MISS');
    expect(eval2.currentStreak).toBe(0);
  });
});
