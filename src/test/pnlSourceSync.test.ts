import { describe, expect, it } from 'vitest';
import { buildBetPlanSnapshot, checkPnlSourceConsistency, resolveCanonicalPnlCandidates, DEFAULT_PNL_CONFIG } from '../utils/pnlCalculator';
import { computeCandidateSnapshot } from '../utils/candidateTracker';
import { CandidateSnapshotRecord, PnlConfig, SpinItem } from '../types/roulette';

describe('P&L Source Synchronization & Canonical Set Equality Tests', () => {
  const mockPockets18 = ['2', '3', '4', '5', '7', '8', '9', '10', '11', '12', '13', '15', '16', '18', '19', '24', '34', '35'];
  const mockPockets30 = Array.from({ length: 30 }, (_, i) => String(i + 1));
  const mockPockets17 = ['2', '3', '4', '5', '7', '8', '9', '10', '11', '12', '13', '15', '16', '18', '19', '24', '34'];

  const baseSnapshot: CandidateSnapshotRecord = {
    id: 'snap_test_1',
    sessionId: 'sess_1',
    version: 1,
    spinCutoffIndex: 10,
    spinCutoffId: 'spin_10',
    timestamp: Date.now(),
    allUnionNumbers: mockPockets30,
    filterNumbers: {
      top18: mockPockets18,
      min2: mockPockets30,
      min4: mockPockets18,
      all_applicable: mockPockets18,
      all: mockPockets30,
    },
    sets: {
      top18: mockPockets18,
      allUnion: mockPockets30,
      ge2: mockPockets30,
      ge4: mockPockets18,
      allApplicable: mockPockets18,
    },
    targetFilter: 'top18',
    targetNumbers: mockPockets18,
    targetSetSize: 18,
  };

  it('REGRESSION TEST 1 — ge4 set contains 18 pockets, P&L source ge4 yields exact 18 pockets & ₹360 exposure', () => {
    const config: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      isConfigured: true,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'ge4',
        stakePerNumber: 20,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const pnlCandidates = resolveCanonicalPnlCandidates(baseSnapshot, 'ge4', 'top18');
    expect(pnlCandidates.length).toBe(18);
    expect(pnlCandidates).toEqual(mockPockets18);

    const bp = buildBetPlanSnapshot(baseSnapshot, null, config, 10000, 'top18');
    expect(bp.numberLeg.candidateCount).toBe(18);
    expect(bp.numberLeg.candidateNumbers).toEqual(mockPockets18);
    expect(bp.numberLeg.totalExposure).toBe(360); // 18 * 20

    const check = checkPnlSourceConsistency(baseSnapshot.sets!.ge4, bp.numberLeg.candidateNumbers, 'ge4', 1);
    expect(check.pass).toBe(true);
  });

  it('REGRESSION TEST 2 — ge2 set contains 30 pockets, P&L source ge2 yields exact 30 pockets', () => {
    const config: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      isConfigured: true,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'ge2',
        stakePerNumber: 10,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const bp = buildBetPlanSnapshot(baseSnapshot, null, config, 10000, 'top18');
    expect(bp.numberLeg.candidateCount).toBe(30);
    expect(bp.numberLeg.candidateNumbers).toEqual(mockPockets30);

    const check = checkPnlSourceConsistency(baseSnapshot.sets!.ge2, bp.numberLeg.candidateNumbers, 'ge2', 1);
    expect(check.pass).toBe(true);
  });

  it('REGRESSION TEST 3 — Dynamically changing ge4 set from 18 to 17 automatically updates P&L coverage to 17', () => {
    const updatedSnapshot: CandidateSnapshotRecord = {
      ...baseSnapshot,
      version: 2,
      sets: {
        ...baseSnapshot.sets!,
        ge4: mockPockets17,
      },
      filterNumbers: {
        ...baseSnapshot.filterNumbers,
        min4: mockPockets17,
      },
    };

    const config: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      isConfigured: true,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'ge4',
        stakePerNumber: 20,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const bp = buildBetPlanSnapshot(updatedSnapshot, null, config, 10000, 'top18');
    expect(bp.numberLeg.candidateCount).toBe(17);
    expect(bp.numberLeg.candidateNumbers).toEqual(mockPockets17);
    expect(bp.numberLeg.totalExposure).toBe(340); // 17 * 20

    const check = checkPnlSourceConsistency(updatedSnapshot.sets!.ge4, bp.numberLeg.candidateNumbers, 'ge4', 2);
    expect(check.pass).toBe(true);
  });

  it('REGRESSION TEST 4 — Changing Main Prediction visible tab (e.g. top18) does NOT alter P&L source ge4', () => {
    const config: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      isConfigured: true,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'ge4',
        stakePerNumber: 10,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    // Main UI visible tab is top18
    const bpTop18Tab = buildBetPlanSnapshot(baseSnapshot, null, config, 10000, 'top18');
    // Main UI visible tab is min2
    const bpMin2Tab = buildBetPlanSnapshot(baseSnapshot, null, config, 10000, 'min2');

    expect(bpTop18Tab.numberLeg.candidateNumbers).toEqual(mockPockets18);
    expect(bpMin2Tab.numberLeg.candidateNumbers).toEqual(mockPockets18);
    expect(bpTop18Tab.numberLeg.candidateCount).toBe(bpMin2Tab.numberLeg.candidateCount);
  });

  it('REGRESSION TEST 5 — Restoring/retrieving snapshot preserves exact ge4 count between Main and P&L', () => {
    const restoredSnapshot: CandidateSnapshotRecord = JSON.parse(JSON.stringify(baseSnapshot));
    const config: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'ge4',
        stakePerNumber: 10,
        payoutValue: 35,
        payoutFormat: 'net_winnings',
      },
    };

    const pnlCandidates = resolveCanonicalPnlCandidates(restoredSnapshot, 'ge4');
    expect(pnlCandidates.length).toBe(restoredSnapshot.sets!.ge4.length);
    expect(pnlCandidates).toEqual(restoredSnapshot.sets!.ge4);
  });

  it('REGRESSION TEST 6 — Auto Mode spins consistently produce 100% set equality for top18, allUnion, ge2, ge4, allApplicable', () => {
    const spins: SpinItem[] = [
      { id: '1', sessionId: 'sess_auto', number: '12', timestamp: 1, source: 'manual' },
      { id: '2', sessionId: 'sess_auto', number: '35', timestamp: 2, source: 'manual' },
      { id: '3', sessionId: 'sess_auto', number: '3', timestamp: 3, source: 'manual' },
      { id: '4', sessionId: 'sess_auto', number: '26', timestamp: 4, source: 'manual' },
      { id: '5', sessionId: 'sess_auto', number: '0', timestamp: 5, source: 'manual' },
      { id: '6', sessionId: 'sess_auto', number: '17', timestamp: 6, source: 'manual' },
      { id: '7', sessionId: 'sess_auto', number: '32', timestamp: 7, source: 'manual' },
      { id: '8', sessionId: 'sess_auto', number: '15', timestamp: 8, source: 'manual' },
      { id: '9', sessionId: 'sess_auto', number: '19', timestamp: 9, source: 'manual' },
      { id: '10', sessionId: 'sess_auto', number: '4', timestamp: 10, source: 'manual' },
    ];

    const snap = computeCandidateSnapshot('sess_auto', spins, 'European', 'top18');
    expect(snap.sets).toBeDefined();

    const sources: Array<{ key: 'top18' | 'ge2' | 'ge4' | 'allUnion' | 'allApplicable'; pnlSource: any }> = [
      { key: 'top18', pnlSource: 'top18' },
      { key: 'ge2', pnlSource: 'ge2' },
      { key: 'ge4', pnlSource: 'ge4' },
      { key: 'allUnion', pnlSource: 'all' },
      { key: 'allApplicable', pnlSource: 'all_applicable' },
    ];

    for (const src of sources) {
      const predSet = snap.sets![src.key];
      const pnlSet = resolveCanonicalPnlCandidates(snap, src.pnlSource, 'top18');
      const check = checkPnlSourceConsistency(predSet, pnlSet, src.key, snap.version);
      expect(check.pass).toBe(true);
      expect(pnlSet.length).toBe(predSet.length);
      expect(pnlSet).toEqual(predSet);
    }
  });
});
