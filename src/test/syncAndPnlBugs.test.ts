/**
 * @vitest-environment node
 *
 * Test Suite for Added Candidates Sync & P&L Candidate Source Resolution Bugs:
 *  - Test 1: Added Numbers Sync (compareCandidateSets pocket normalization & diff consistency)
 *  - Test 2: P&L ≥4 Source Resolution (18 pockets -> ₹360 exposure)
 *  - Test 3: Dynamic Candidate Count (18 pockets -> 16 pockets automatic adjustment)
 *  - Test 4: New Result Settlement Order (Pre-spin snapshot preserved during spin evaluation)
 *  - Test 5: Filter Switching (min2 vs min4 vs top18 P&L source resolution)
 *  - Test 6: Refresh & Hydration (Preserves predictions & candidate counts)
 *  - Test 7: Auto Mode Spin Lifecycle (Atomic prediction commit & next-spin bet plan generation)
 */

import { describe, expect, it } from 'vitest';
import { compareCandidateSets, normalizePocket } from '../utils/candidateDiff';
import { computeCandidateSnapshot, evaluateSpinAgainstSnapshot, recomputeSessionHistory } from '../utils/candidateTracker';
import { buildBetPlanSnapshot, computePnlSnapshotData, DEFAULT_PNL_CONFIG } from '../utils/pnlCalculator';
import { CandidateSnapshotRecord, PnlConfig, SpinItem } from '../types/roulette';

function makeSpin(id: string, num: string, timestamp: number): SpinItem {
  return {
    id,
    sessionId: 'test_sync_pnl',
    number: num,
    timestamp,
    source: 'manual',
  };
}

const SAMPLE_SPINS: SpinItem[] = [
  '3', '9', '28', '17', '0', '15', '11', '24', '32', '7',
  '28', '3', '17', '9', '15', '0', '11', '32', '24', '7',
  '14', '17', '33', '20'
].map((num, i) => makeSpin(`spin_${i + 1}`, num, 10000 + i * 1000));

describe('Sync Added Candidates & P&L Candidate Source Debug Tests', () => {
  it('TEST 1 — ADDED NUMBERS SYNC: Pocket normalization and exact diff match', () => {
    const prevTop18 = ['2', '3', '4', '5', '7', '8', '9', '10', '11', '12', '13', '15', '16', '18', '19', '24', '26', '34'];
    const newTop18 = [2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 33, 34];

    const diff = compareCandidateSets(prevTop18, newTop18);

    expect(diff.added).toEqual(['14', '17', '33']);
    expect(diff.removed).toEqual(['19', '24', '26']);
    expect(diff.unchanged.length).toBe(15);
    expect(diff.isInitial).toBe(false);

    // Verify pocket normalization: number 14 and string "14" are identical canonical pockets
    expect(normalizePocket(14)).toBe('14');
    expect(normalizePocket('14')).toBe('14');
    expect(normalizePocket('0')).toBe('0');
    expect(normalizePocket('00')).toBe('00');

    // Main grid added set matches Newly Added panel array exactly
    const addedSet = new Set(diff.added.map(normalizePocket));
    expect(addedSet.has('14')).toBe(true);
    expect(addedSet.has('17')).toBe(true);
    expect(addedSet.has('33')).toBe(true);
    expect(addedSet.has('19')).toBe(false);
  });

  it('TEST 2 — P&L ≥4 SOURCE: Resolves exact 18 pockets and total exposure', () => {
    const mockPockets18 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
    const ge4PnlConfig: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'min4',
        stakePerNumber: 20,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const candSnap: Partial<CandidateSnapshotRecord> = {
      id: 'snap_test_ge4',
      sessionId: 'test_session',
      spinCutoffIndex: 20,
      filterNumbers: {
        all: mockPockets18,
        min2: mockPockets18,
        min4: mockPockets18,
        all_applicable: mockPockets18,
        top18: mockPockets18,
      },
      targetFilter: 'min4',
      targetNumbers: mockPockets18,
    };

    const betPlan = buildBetPlanSnapshot(
      candSnap as CandidateSnapshotRecord,
      null,
      ge4PnlConfig,
      10000,
      'min4'
    );

    expect(betPlan.numberLeg.candidateCount).toBe(18);
    expect(betPlan.numberLeg.candidateNumbers).toEqual(mockPockets18);
    expect(betPlan.numberLeg.stakePerNumber).toBe(20);
    expect(betPlan.totalSpinExposure).toBe(360); // 18 * ₹20
  });

  it('TEST 3 — DYNAMIC COUNT: P&L automatically updates exposure when candidate set shrinks', () => {
    const mockPockets16 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16'];
    const ge4PnlConfig: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'min4',
        stakePerNumber: 20,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const candSnap: Partial<CandidateSnapshotRecord> = {
      id: 'snap_test_ge4_16',
      sessionId: 'test_session',
      spinCutoffIndex: 21,
      filterNumbers: {
        all: mockPockets16,
        min2: mockPockets16,
        min4: mockPockets16,
        all_applicable: mockPockets16,
        top18: mockPockets16,
      },
      targetFilter: 'min4',
      targetNumbers: mockPockets16,
    };

    const betPlan = buildBetPlanSnapshot(
      candSnap as CandidateSnapshotRecord,
      null,
      ge4PnlConfig,
      10000,
      'min4'
    );

    expect(betPlan.numberLeg.candidateCount).toBe(16);
    expect(betPlan.totalSpinExposure).toBe(320); // 16 * ₹20
  });

  it('TEST 4 — NEW RESULT SETTLEMENT: Pre-spin bet plan snapshot is immutable during spin evaluation', () => {
    const config: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'top18',
        stakePerNumber: 20,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const preSpinSnap = computeCandidateSnapshot(
      'test_session',
      SAMPLE_SPINS.slice(0, 10),
      'European',
      'top18',
      null,
      config
    );

    const spin11 = SAMPLE_SPINS[10]; // Number '28'
    const evalRecord = evaluateSpinAgainstSnapshot(
      spin11,
      11,
      preSpinSnap,
      0,
      0,
      0
    );

    expect(evalRecord.result).toBe('HIT');
    expect(evalRecord.pnlRecord).not.toBeNull();
    // Pre-spin candidate set evaluated
    expect(evalRecord.evaluatedNumbers.length).toBe(preSpinSnap.targetNumbers.length);
  });

  it('TEST 5 — FILTER SWITCH: Switching P&L source between top18, min2, min4 resolves corresponding sets cleanly', () => {
    const top18Set = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
    const min2Set = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
    const min4Set = ['1', '2', '3', '4', '5', '6'];

    const candSnap: Partial<CandidateSnapshotRecord> = {
      id: 'snap_multi_filter',
      sessionId: 'test_session',
      spinCutoffIndex: 15,
      filterNumbers: {
        all: top18Set,
        min2: min2Set,
        min4: min4Set,
        all_applicable: top18Set,
        top18: top18Set,
      },
      targetFilter: 'top18',
      targetNumbers: top18Set,
    };

    // 1. Source = min2
    const bpMin2 = buildBetPlanSnapshot(
      candSnap as CandidateSnapshotRecord,
      null,
      { ...DEFAULT_PNL_CONFIG, pnlMode: 'NUMBERS_ONLY', numberLeg: { enabled: true, source: 'min2', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' } },
      10000,
      'top18'
    );
    expect(bpMin2.numberLeg.candidateCount).toBe(12);
    expect(bpMin2.numberLeg.candidateNumbers).toEqual(min2Set);

    // 2. Source = min4
    const bpMin4 = buildBetPlanSnapshot(
      candSnap as CandidateSnapshotRecord,
      null,
      { ...DEFAULT_PNL_CONFIG, pnlMode: 'NUMBERS_ONLY', numberLeg: { enabled: true, source: 'min4', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' } },
      10000,
      'top18'
    );
    expect(bpMin4.numberLeg.candidateCount).toBe(6);
    expect(bpMin4.numberLeg.candidateNumbers).toEqual(min4Set);

    // 3. Source = top18
    const bpTop18 = buildBetPlanSnapshot(
      candSnap as CandidateSnapshotRecord,
      null,
      { ...DEFAULT_PNL_CONFIG, pnlMode: 'NUMBERS_ONLY', numberLeg: { enabled: true, source: 'top18', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' } },
      10000,
      'top18'
    );
    expect(bpTop18.numberLeg.candidateCount).toBe(18);
    expect(bpTop18.numberLeg.candidateNumbers).toEqual(top18Set);
  });

  it('TEST 6 — REFRESH & HYDRATION: Recomputing session history retains valid non-zero candidate snapshots and P&L data', () => {
    const config: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'top18',
        stakePerNumber: 10,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const recomputed = recomputeSessionHistory(
      'test_session',
      SAMPLE_SPINS.slice(0, 15),
      'European',
      'top18',
      true,
      0,
      config
    );

    expect(recomputed.latestSnapshot).not.toBeNull();
    expect(recomputed.latestSnapshot?.betPlanSnapshot).not.toBeNull();
    expect(recomputed.latestSnapshot?.betPlanSnapshot?.numberLeg.candidateCount).toBeGreaterThan(0);
    expect(recomputed.latestSnapshot?.betPlanSnapshot?.totalSpinExposure).toBeGreaterThan(0);
  });

  it('TEST 7 — AUTO MODE LIFECYCLE: Step-by-step spin sequence maintains coherent bet plan snapshots & diff records', () => {
    const recomputed = recomputeSessionHistory(
      'test_session',
      SAMPLE_SPINS,
      'European',
      'top18',
      true,
      10,
      DEFAULT_PNL_CONFIG
    );

    expect(recomputed.snapshots.length).toBe(SAMPLE_SPINS.length - 10 + 1);

    for (let i = 0; i < recomputed.snapshots.length; i++) {
      const snap = recomputed.snapshots[i];
      expect(snap.filterNumbers).toBeDefined();
      expect(snap.comparisonByFilter).toBeDefined();
      expect(snap.pnlData).toBeDefined();
      expect(snap.betPlanSnapshot).toBeDefined();
      expect(snap.betPlanSnapshot?.numberLeg.candidateCount).toBe(snap.targetNumbers.length);
    }
  });
});
