import { describe, expect, it } from 'vitest';
import { CandidateSnapshotRecord, PnlConfig, SpinItem } from '../types/roulette';
import {
  calculateLegReturn,
  computePnlSnapshotData,
  evaluatePnlForSpin,
  computePnlSummaryStats,
  isPnlConfigured,
  DEFAULT_PNL_CONFIG,
  UNCONFIGURED_PNL_CONFIG,
  buildBetPlanSnapshot,
} from '../utils/pnlCalculator';
import {
  computeCandidateSnapshot,
  evaluateSpinAgainstSnapshot,
  recomputeSessionHistory,
} from '../utils/candidateTracker';
import { CategorySnapshotData } from '../utils/combinedCategoryEngine';

function makeSpin(id: string, num: string, timestamp: number): SpinItem {
  return {
    id,
    sessionId: 'test_session',
    number: num,
    timestamp,
    source: 'manual',
  };
}

const BASE_20_SPINS: SpinItem[] = [
  '3', '9', '28', '17', '0', '15', '11', '24', '32', '7',
  '28', '3', '17', '9', '15', '0', '11', '32', '24', '7'
].map((num, i) => makeSpin(`spin_${i + 1}`, num, 10000 + i * 1000));

const MOCK_CATEGORY_SNAP: CategorySnapshotData = {
  applicableTheoryCount: 7,
  applicableTheoryIds: ['frequency', 'recency'],
  historyCutoff: 20,
  calculationVersion: '1.0.0-TEST',
  dozens: {
    top2Dozens: ['2nd', '3rd'],
    notSelected: '1st',
    scores: { '1st': 1.0, '2nd': 3.0, '3rd': 2.0 },
    supportCounts: { '1st': 1, '2nd': 4, '3rd': 2 },
    theoryVotes: {} as any,
  },
  columns: {
    top2Columns: ['2nd', '1st'],
    notSelected: '3rd',
    scores: { '1st': 2.0, '2nd': 3.0, '3rd': 1.0 },
    supportCounts: { '1st': 2, '2nd': 4, '3rd': 1 },
    theoryVotes: {} as any,
  },
  redBlack: {
    primary: 'BLACK',
    isTie: false,
    scores: { RED: 2.0, BLACK: 5.0 },
    supportCounts: { RED: 2, BLACK: 5 },
    theoryVotes: {} as any,
  },
};

describe('Bet Composition Based P&L Engine', () => {
  it('0. Handles unconfigured default state cleanly', () => {
    expect(isPnlConfigured(UNCONFIGURED_PNL_CONFIG)).toBe(false);

    const snap = computePnlSnapshotData(['1', '2', '3'], UNCONFIGURED_PNL_CONFIG);
    expect(snap.isCoverageAvailable).toBe(false);
    expect(snap.totalStake).toBe(0);
  });

  it('1. Mode 1 — NUMBERS ONLY: Tracks straight-up number prediction set without Dozens/Columns/Color', () => {
    const config: PnlConfig = {
      pnlMode: 'NUMBERS_ONLY',
      currency: 'INR',
      startingBankroll: 10000,
      rulePreset: 'STANDARD_ROULETTE',
      pnlTrackingEnabled: true,
      isConfigured: true,
      numberLeg: { enabled: true, source: 'top18', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' },
      dozenLeg: { enabled: false, selection: 'both', stakePerDozen: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      columnLeg: { enabled: false, selection: 'both', stakePerColumn: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      colorLeg: { enabled: false, colorStake: 100, payoutValue: 1, payoutFormat: 'net_winnings' },
    };

    const candSnap: CandidateSnapshotRecord = {
      id: 'snap_test',
      sessionId: 'test_session',
      version: 1,
      spinCutoffIndex: 20,
      spinCutoffId: 'spin_20',
      timestamp: Date.now(),
      allUnionNumbers: [],
      filterNumbers: {
        all: [], min2: [], min4: [], all_applicable: [],
        top18: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'],
      },
      targetFilter: 'top18',
      targetNumbers: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'],
      targetSetSize: 18,
    };

    const bp = buildBetPlanSnapshot(candSnap, MOCK_CATEGORY_SNAP, config, 10000, 'top18');
    expect(bp.mode).toBe('NUMBERS_ONLY');
    expect(bp.numberLeg.enabled).toBe(true);
    expect(bp.numberLeg.candidateCount).toBe(18);
    expect(bp.numberLeg.totalExposure).toBe(180); // 18 * 10
    expect(bp.dozenLeg.enabled).toBe(false);
    expect(bp.colorLeg.enabled).toBe(false);
    expect(bp.totalSpinExposure).toBe(180);
  });

  it('2. Mode 2 — SETS ONLY: Tracks Category Sets (Dozens & Columns) without Number Set', () => {
    const config: PnlConfig = {
      pnlMode: 'SETS_ONLY',
      currency: 'INR',
      startingBankroll: 10000,
      rulePreset: 'STANDARD_ROULETTE',
      pnlTrackingEnabled: true,
      isConfigured: true,
      numberLeg: { enabled: false, source: 'top18', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' },
      dozenLeg: { enabled: true, selection: 'both', stakePerDozen: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      columnLeg: { enabled: true, selection: 'both', stakePerColumn: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      colorLeg: { enabled: false, colorStake: 100, payoutValue: 1, payoutFormat: 'net_winnings' },
    };

    const candSnap: CandidateSnapshotRecord = {
      id: 'snap_sets', sessionId: 'test_session', version: 1, spinCutoffIndex: 20, spinCutoffId: 'spin_20',
      timestamp: Date.now(), allUnionNumbers: [], filterNumbers: { all: [], min2: [], min4: [], all_applicable: [], top18: [] },
      targetFilter: 'top18', targetNumbers: [], targetSetSize: 0,
    };

    const bp = buildBetPlanSnapshot(candSnap, MOCK_CATEGORY_SNAP, config, 10000, 'top18');
    expect(bp.mode).toBe('SETS_ONLY');
    expect(bp.numberLeg.enabled).toBe(false);
    expect(bp.dozenLeg.enabled).toBe(true);
    expect(bp.columnLeg.enabled).toBe(true);
    expect(bp.dozenLeg.totalExposure).toBe(100); // 2 * 50
    expect(bp.columnLeg.totalExposure).toBe(100); // 2 * 50
    expect(bp.totalSpinExposure).toBe(200);
  });

  it('3. Mode 3 — COLOR ONLY: Simple Red/Black tracking using PRE-SPIN prediction', () => {
    const config: PnlConfig = {
      pnlMode: 'COLOR_ONLY',
      currency: 'INR',
      startingBankroll: 5000,
      rulePreset: 'STANDARD_ROULETTE',
      pnlTrackingEnabled: true,
      isConfigured: true,
      numberLeg: { enabled: false, source: 'top18', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' },
      dozenLeg: { enabled: false, selection: 'both', stakePerDozen: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      columnLeg: { enabled: false, selection: 'both', stakePerColumn: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      colorLeg: { enabled: true, colorStake: 200, payoutValue: 1, payoutFormat: 'net_winnings' },
    };

    const candSnap: CandidateSnapshotRecord = {
      id: 'snap_test', sessionId: 'test_session', version: 1, spinCutoffIndex: 20, spinCutoffId: 'spin_20',
      timestamp: Date.now(), allUnionNumbers: [], filterNumbers: { all: [], min2: [], min4: [], all_applicable: [], top18: [] },
      targetFilter: 'top18', targetNumbers: [], targetSetSize: 0,
    };

    candSnap.betPlanSnapshot = buildBetPlanSnapshot(candSnap, MOCK_CATEGORY_SNAP, config, 5000, 'top18');

    // Spin 17 is BLACK -> BLACK WIN for Color leg
    const evalHit = evaluatePnlForSpin(makeSpin('s17', '17', 20000), 21, candSnap, 0, 5000);
    expect(evalHit?.colorSettlement.isHit).toBe(true);
    expect(evalHit?.colorSettlement.exposure).toBe(200);
    expect(evalHit?.colorSettlement.returnAmount).toBe(400); // 200 * (1 + 1)
    expect(evalHit?.colorSettlement.netPnl).toBe(200);
    expect(evalHit?.spinNetPnl).toBe(200);
    expect(evalHit?.currentBankroll).toBe(5200);

    // Spin 3 is RED -> BLACK LOSS for Color leg
    const evalLoss = evaluatePnlForSpin(makeSpin('s3', '3', 21000), 21, candSnap, 0, 5000);
    expect(evalLoss?.colorSettlement.isHit).toBe(false);
    expect(evalLoss?.colorSettlement.returnAmount).toBe(0);
    expect(evalLoss?.colorSettlement.netPnl).toBe(-200);
    expect(evalLoss?.spinNetPnl).toBe(-200);
  });

  it('4. Mode 4 — COMBINED: Evaluate every enabled bet leg independently', () => {
    const config: PnlConfig = {
      pnlMode: 'COMBINED',
      currency: 'INR',
      startingBankroll: 10000,
      rulePreset: 'STANDARD_ROULETTE',
      pnlTrackingEnabled: true,
      isConfigured: true,
      numberLeg: { enabled: true, source: 'top18', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' },
      dozenLeg: { enabled: true, selection: 'both', stakePerDozen: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      columnLeg: { enabled: true, selection: 'both', stakePerColumn: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      colorLeg: { enabled: true, colorStake: 100, payoutValue: 1, payoutFormat: 'net_winnings' },
    };

    const targetNumbers = ['17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34'];
    const candSnap: CandidateSnapshotRecord = {
      id: 'snap_comb', sessionId: 'test_session', version: 1, spinCutoffIndex: 20, spinCutoffId: 'spin_20',
      timestamp: Date.now(), allUnionNumbers: [], filterNumbers: { all: [], min2: [], min4: [], all_applicable: [], top18: targetNumbers },
      targetFilter: 'top18', targetNumbers, targetSetSize: 18,
    };

    candSnap.betPlanSnapshot = buildBetPlanSnapshot(candSnap, MOCK_CATEGORY_SNAP, config, 10000, 'top18');
    expect(candSnap.betPlanSnapshot.totalSpinExposure).toBe(480);

    const eval17 = evaluatePnlForSpin(makeSpin('s17', '17', 20000), 21, candSnap, 0, 10000);
    expect(eval17?.numberSettlement.isHit).toBe(true);
    expect(eval17?.dozenSettlement.winningDozens).toEqual(['2nd']);
    expect(eval17?.columnSettlement.winningColumns).toEqual(['2nd']);
    expect(eval17?.colorSettlement.isHit).toBe(true);

    expect(eval17?.totalSpinExposure).toBe(480);
    expect(eval17?.totalSpinReturn).toBe(860);
    expect(eval17?.spinNetPnl).toBe(380);
    expect(eval17?.currentBankroll).toBe(10380);
  });

  it('5. Color TIE skips Color leg exposure with zero exposure', () => {
    const categoryTieSnap: CategorySnapshotData = {
      ...MOCK_CATEGORY_SNAP,
      redBlack: { primary: 'TIE', isTie: true, scores: { RED: 3, BLACK: 3 }, supportCounts: { RED: 3, BLACK: 3 }, theoryVotes: {} as any },
    };

    const config: PnlConfig = {
      pnlMode: 'COLOR_ONLY',
      currency: 'INR',
      startingBankroll: 5000,
      rulePreset: 'STANDARD_ROULETTE',
      pnlTrackingEnabled: true,
      isConfigured: true,
      numberLeg: { enabled: false, source: 'top18', stakePerNumber: 10, payoutValue: 35, payoutFormat: 'net_winnings' },
      dozenLeg: { enabled: false, selection: 'both', stakePerDozen: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      columnLeg: { enabled: false, selection: 'both', stakePerColumn: 50, payoutValue: 2, payoutFormat: 'net_winnings' },
      colorLeg: { enabled: true, colorStake: 100, payoutValue: 1, payoutFormat: 'net_winnings' },
    };

    const candSnap: CandidateSnapshotRecord = {
      id: 'snap_tie', sessionId: 'test_session', version: 1, spinCutoffIndex: 20, spinCutoffId: 'spin_20',
      timestamp: Date.now(), allUnionNumbers: [], filterNumbers: { all: [], min2: [], min4: [], all_applicable: [], top18: [] },
      targetFilter: 'top18', targetNumbers: [], targetSetSize: 0,
    };

    candSnap.betPlanSnapshot = buildBetPlanSnapshot(candSnap, categoryTieSnap, config, 5000, 'top18');

    expect(candSnap.betPlanSnapshot.colorLeg.isTieSkipped).toBe(true);
    expect(candSnap.betPlanSnapshot.totalSpinExposure).toBe(0);

    const evalTie = evaluatePnlForSpin(makeSpin('s17', '17', 20000), 21, candSnap, 0, 5000);
    expect(evalTie?.colorSettlement.isTieSkipped).toBe(true);
    expect(evalTie?.spinNetPnl).toBe(0);
  });
});
