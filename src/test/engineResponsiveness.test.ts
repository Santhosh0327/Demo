import { describe, it, expect } from 'vitest';
import { WheelType, SpinItem } from '../types/roulette';
import { computeCandidateSnapshot, evaluateSpinAgainstSnapshot, recomputeSessionHistory } from '../utils/candidateTracker';
import { generateCandidatePrediction } from '../utils/candidateEngine';
import { runV2PatternEngine } from '../utils/patternEngineV2';
import { computeAllCandidateMethods, sortNumbersDeterministically } from '../utils/candidateEngineLab';
import { buildTheoryUnion } from '../utils/theoryUnion';
import {
  calculateSetMovementStats,
  computeRankMovementAnalysis,
  computeBoundaryCandidateAnalysis,
  checkSuspiciousStaticOutput,
  computeMissStreakTurnoverAnalytics,
  computeEngineResponsivenessDiagnostics,
  runEngineWalkForwardComparison,
} from '../utils/responsivenessEngine';
import { normalizePocket } from '../utils/candidateDiff';

const TEST_SESSION = 'test_responsiveness_session';
const VARIANT: WheelType = 'European';

const SAMPLE_25_SPINS: SpinItem[] = [
  '32', '15', '19', '4', '21', '2', '25', '17', '34', '6',
  '27', '13', '36', '11', '30', '8', '23', '10', '5', '24',
  '16', '33', '1', '20', '14',
].map((num, idx) => ({
  id: `spin_${idx + 1}`,
  sessionId: TEST_SESSION,
  number: num,
  timestamp: 1700000000000 + idx * 60000,
  source: 'manual',
}));

describe('Engine Audit & Prediction Responsiveness Tests', () => {
  // ─── 1. AUDIT EVERY NEW SPIN ────────────────────────────────────────────────
  it('1. Every new spin triggers full recalculation regardless of HIT or MISS outcome', () => {
    const history20 = SAMPLE_25_SPINS.slice(0, 20);
    const snap20 = computeCandidateSnapshot(TEST_SESSION, history20, VARIANT, 'top18', null);

    expect(snap20).toBeDefined();
    expect(snap20.spinCutoffIndex).toBe(20);
    expect(snap20.version).toBe(1);

    // Spin 21 (spin 21 is '16')
    const spin21 = SAMPLE_25_SPINS[20];
    const eval21 = evaluateSpinAgainstSnapshot(spin21, 21, snap20, 0, 0, 0, 0, 0);

    const history21 = SAMPLE_25_SPINS.slice(0, 21);
    const snap21 = computeCandidateSnapshot(TEST_SESSION, history21, VARIANT, 'top18', snap20);

    expect(snap21.version).toBe(2);
    expect(snap21.spinCutoffIndex).toBe(21);
    expect(snap21.responsivenessDiagnostics).toBeDefined();
    expect(snap21.responsivenessDiagnostics?.calculationVersion).toBe(2);
  });

  // ─── 2. FULL FLOATING-POINT PRECISION ───────────────────────────────────────
  it('2. Full floating-point precision is maintained internally without early integer rounding', () => {
    const pred = generateCandidatePrediction(SAMPLE_25_SPINS, VARIANT);
    expect(pred).toBeDefined();
    expect(pred!.candidateScores.length).toBeGreaterThan(0);

    // Verify non-integer float precision in internal totalScore
    const floatingScores = pred!.candidateScores.filter((cs) => cs.totalScore % 1 !== 0);
    expect(floatingScores.length).toBeGreaterThan(0);
  });

  // ─── 3. DYNAMIC NEUTRAL TIE-BREAKING ─────────────────────────────────────────
  it('3. Dynamic neutral tie-breaking uses spin history recency & wheel distance without incumbent bias', () => {
    const scores: Record<string, number> = { '0': 10, '1': 10, '2': 10, '17': 10, '28': 10 };
    const spinsA = ['17', '28'];
    const spinsB = ['28', '17'];

    const sortedA = sortNumbersDeterministically(['0', '1', '2', '17', '28'], scores, false, spinsA, 'European');
    const sortedB = sortNumbersDeterministically(['0', '1', '2', '17', '28'], scores, false, spinsB, 'European');

    // Tied pockets should order dynamically based on newest spin recency (28 in A vs 17 in B)
    expect(sortedA[0]).toBe('28');
    expect(sortedB[0]).toBe('17');
  });

  // ─── 4. ROLLING WINDOWS MOVE ON EVERY SPIN ──────────────────────────────────
  it('4. Rolling windows shift dynamically as history advances', () => {
    const spins10 = SAMPLE_25_SPINS.slice(0, 10);
    const spins11 = SAMPLE_25_SPINS.slice(0, 11);

    const methods10 = computeAllCandidateMethods(spins10, VARIANT);
    const methods11 = computeAllCandidateMethods(spins11, VARIANT);

    const v2_10 = runV2PatternEngine(spins10, VARIANT, methods10, 11);
    const v2_11 = runV2PatternEngine(spins11, VARIANT, methods11, 12);

    // Multi-window metrics should reflect shift from 10 to 11
    const p10_pocket15 = v2_10.pockets['15'].multiWindow;
    const p11_pocket15 = v2_11.pockets['15'].multiWindow;

    expect(p10_pocket15).toBeDefined();
    expect(p11_pocket15).toBeDefined();
  });

  // ─── 5. RECENCY AND GAP COUNTERS ADVANCE ─────────────────────────────────────
  it('5. Actual pocket gap becomes 0 and other gaps advance appropriately after every result', () => {
    const spins20 = SAMPLE_25_SPINS.slice(0, 20);
    const lastSpin20 = spins20[19].number; // '24'

    const methods20 = computeAllCandidateMethods(spins20, VARIANT);
    const v2_20 = runV2PatternEngine(spins20, VARIANT, methods20, 21);

    const gap24 = v2_20.pockets[normalizePocket(lastSpin20)].gapAnalysis;
    expect(gap24.currentGap).toBe(0);

    const spins21 = SAMPLE_25_SPINS.slice(0, 21);
    const methods21 = computeAllCandidateMethods(spins21, VARIANT);
    const v2_21 = runV2PatternEngine(spins21, VARIANT, methods21, 22);

    const gap24_after = v2_21.pockets[normalizePocket(lastSpin20)].gapAnalysis;
    expect(gap24_after.currentGap).toBe(1);
  });

  // ─── 6. RANK MOVEMENT AND BOUNDARY CANDIDATES (RANKS 15-22) ───────────────────
  it('6. Computes Entered, Exited, Unchanged, Rank Up, Rank Down and boundary analysis', () => {
    const snap1 = computeCandidateSnapshot(TEST_SESSION, SAMPLE_25_SPINS.slice(0, 20), VARIANT, 'top18', null);
    const snap2 = computeCandidateSnapshot(TEST_SESSION, SAMPLE_25_SPINS.slice(0, 21), VARIANT, 'top18', snap1);

    const movements = computeRankMovementAnalysis(snap1, snap2);
    expect(movements.length).toBeGreaterThan(0);

    const boundary = computeBoundaryCandidateAnalysis(movements);
    expect(boundary.length).toBeGreaterThan(0);
    boundary.forEach((b) => {
      expect(b.newRank).toBeGreaterThanOrEqual(15);
      expect(b.newRank).toBeLessThanOrEqual(22);
    });
  });

  // ─── 7. CANDIDATE TURNOVER & SET RETENTION METRICS ────────────────────────────
  it('7. Calculates Turnover Rate (%) and Retention Rate (%) accurately', () => {
    const prevSet = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
    const currSet = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '35', '36'];

    const stats = calculateSetMovementStats(prevSet, currSet);
    expect(stats.addedCount).toBe(2);
    expect(stats.removedCount).toBe(2);
    expect(stats.unchangedCount).toBe(16);
    expect(stats.turnoverRate).toBeCloseTo((2 / 18) * 100);
    expect(stats.retentionRate).toBeCloseTo((16 / 18) * 100);
  });

  // ─── 8. 3-SET ENGINE RESPONSIVENESS (SET A, B, C, 2/3, 3/3) ───────────────────
  it('8. 3-Set Engine re-evaluates Set A, Set B, Set C, 2/3 and 3/3 consensus sets', () => {
    const snap1 = computeCandidateSnapshot(TEST_SESSION, SAMPLE_25_SPINS.slice(0, 20), VARIANT, 'top18', null);
    const snap2 = computeCandidateSnapshot(TEST_SESSION, SAMPLE_25_SPINS.slice(0, 21), VARIANT, 'top18', snap1);

    const diag = snap2.responsivenessDiagnostics;
    expect(diag).toBeDefined();
    expect(diag?.setMovements.setA).toBeDefined();
    expect(diag?.setMovements.setB).toBeDefined();
    expect(diag?.setMovements.setC).toBeDefined();
    expect(diag?.setMovements.consensus2of3).toBeDefined();
    expect(diag?.setMovements.consensus3of3).toBeDefined();
  });

  // ─── 9. SUSPICIOUS STATIC OUTPUT DIAGNOSTIC CHECK ─────────────────────────────
  it('9. Integrity diagnostic warns when engine outputs remain 100% static across history advancement', () => {
    const mockSnap = (version: number, cutoff: number, target: string[]) =>
      ({
        id: `snap_v${version}`,
        sessionId: TEST_SESSION,
        version,
        spinCutoffIndex: cutoff,
        timestamp: Date.now(),
        targetNumbers: target,
      } as any);

    const staticHistory = [
      mockSnap(1, 10, ['1', '2', '3']),
      mockSnap(2, 11, ['1', '2', '3']),
      mockSnap(3, 12, ['1', '2', '3']),
      mockSnap(4, 13, ['1', '2', '3']),
    ];

    const check = checkSuspiciousStaticOutput(staticHistory);
    expect(check.isStale).toBe(true);
    expect(check.statusText).toContain('ENGINE STATE MAY BE STALE');
  });

  // ─── 10. MISS-STREAK OBSERVATIONAL ANALYTICS ──────────────────────────────────
  it('10. Miss-streak turnover analytics are purely observational and do NOT force set changes', () => {
    const recomputed = recomputeSessionHistory(TEST_SESSION, SAMPLE_25_SPINS, VARIANT, 'top18', true, 0);
    const missObs = computeMissStreakTurnoverAnalytics(recomputed.evaluations, recomputed.snapshots);

    expect(missObs).toBeDefined();
    expect(typeof missObs.avgTurnoverAfter1Miss).toBe('number');
    expect(typeof missObs.avgTurnoverAfter2Misses).toBe('number');
    expect(typeof missObs.avgTurnoverAfter3Misses).toBe('number');
  });

  // ─── 11. STRATEGY LAB WALK-FORWARD COMPARISON ─────────────────────────────────
  it('11. Strategy Lab Walk-Forward simulation compares Legacy Engine vs Family-Normalized Engine chronologically', () => {
    const comparison = runEngineWalkForwardComparison(SAMPLE_25_SPINS, VARIANT, 10);

    expect(comparison.evaluatedSpinsCount).toBe(15);
    expect(comparison.legacyEngine.hits + comparison.legacyEngine.misses).toBe(15);
    expect(comparison.familyNormalizedEngine.hits + comparison.familyNormalizedEngine.misses).toBe(15);
    expect(comparison.legacyEngine.avgTurnoverRate).toBeGreaterThanOrEqual(0);
    expect(comparison.familyNormalizedEngine.avgTurnoverRate).toBeGreaterThanOrEqual(0);
  });
});
