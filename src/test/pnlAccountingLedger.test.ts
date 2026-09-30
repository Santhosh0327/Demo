import { describe, expect, it } from 'vitest';
import { buildBetPlanSnapshot, computePnlSummaryStats, DEFAULT_PNL_CONFIG, evaluatePnlForSpin } from '../utils/pnlCalculator';
import { CandidateSnapshotRecord, PnlConfig, SpinItem } from '../types/roulette';

describe('P&L Accounting Ledger & Tracking Balance Invariants', () => {
  const mockPockets18 = ['2', '3', '4', '5', '7', '8', '9', '10', '11', '12', '13', '15', '16', '18', '19', '24', '34', '35'];

  let testConfig: PnlConfig;

  const makeSnapshot = (id: string, targetNumbers: string[]): CandidateSnapshotRecord => {
    const candSnap: CandidateSnapshotRecord = {
      id,
      sessionId: 'sess_ledger',
      version: 1,
      spinCutoffIndex: 10,
      spinCutoffId: 'spin_10',
      timestamp: Date.now(),
      allUnionNumbers: targetNumbers,
      filterNumbers: {
        top18: targetNumbers,
        min2: targetNumbers,
        min4: targetNumbers,
        all_applicable: targetNumbers,
        all: targetNumbers,
      },
      sets: {
        top18: targetNumbers,
        allUnion: targetNumbers,
        ge2: targetNumbers,
        ge4: targetNumbers,
        allApplicable: targetNumbers,
      },
      targetFilter: 'top18',
      targetNumbers,
      targetSetSize: targetNumbers.length,
    };

    testConfig = {
      ...DEFAULT_PNL_CONFIG,
      isConfigured: true,
      startingBankroll: 5000,
      pnlMode: 'NUMBERS_ONLY',
      numberLeg: {
        enabled: true,
        source: 'top18',
        stakePerNumber: 20, // 18 * 20 = 360 stake
        payoutValue: 30, // 20 * 30 = 600 return
        payoutFormat: 'total_return',
      },
    };

    candSnap.betPlanSnapshot = buildBetPlanSnapshot(candSnap, null, testConfig, 5000, 'top18');
    return candSnap;
  };

  const snapshot18 = makeSnapshot('snap_18', mockPockets18);

  const makeSpin = (id: string, num: string, timestamp: number): SpinItem => ({
    id,
    sessionId: 'sess_ledger',
    number: num,
    timestamp,
    source: 'manual',
  });

  it('REGRESSION TEST 1 — Exact User Example: 5000 start, Spin 1 (+240 net), Spin 2 (-360 net) yields -120 cumulative & 4880 tracking balance', () => {
    const startingBankroll = 5000;

    // Spin 1: Winning pocket (2) -> Stake 360, Return 600, Net +240
    const eval1 = evaluatePnlForSpin(makeSpin('s1', '2', 1000), 1, snapshot18, 0, startingBankroll);
    expect(eval1).not.toBeNull();
    expect(eval1!.totalSpinExposure).toBe(360);
    expect(eval1!.totalSpinReturn).toBe(600);
    expect(eval1!.spinNetPnl).toBe(240);
    expect(eval1!.cumulativePnl).toBe(240);
    expect(eval1!.currentBankroll).toBe(5240);

    // Spin 2: Losing pocket (36) -> Stake 360, Return 0, Net -360
    const eval2 = evaluatePnlForSpin(makeSpin('s2', '36', 2000), 2, snapshot18, eval1!.cumulativePnl, startingBankroll);
    expect(eval2).not.toBeNull();
    expect(eval2!.totalSpinExposure).toBe(360);
    expect(eval2!.totalSpinReturn).toBe(0);
    expect(eval2!.spinNetPnl).toBe(-360);
    expect(eval2!.cumulativePnl).toBe(-120);
    expect(eval2!.currentBankroll).toBe(4880); // NOT 4640!

    // Summary Stats Verification
    const summary = computePnlSummaryStats([eval1!, eval2!], testConfig);
    expect(summary.startingBankroll).toBe(5000);
    expect(summary.cumulativePnl).toBe(-120);
    expect(summary.currentBankroll).toBe(4880);
    expect(summary.currentBankroll).toBe(summary.startingBankroll + summary.cumulativePnl);
  });

  it('REGRESSION TEST 2 — Two Losses: 5000 start, two -360 losses yield -720 cumulative & 4280 tracking balance', () => {
    const startingBankroll = 5000;

    const eval1 = evaluatePnlForSpin(makeSpin('s1', '36', 1000), 1, snapshot18, 0, startingBankroll);
    const eval2 = evaluatePnlForSpin(makeSpin('s2', '36', 2000), 2, snapshot18, eval1!.cumulativePnl, startingBankroll);

    expect(eval1!.spinNetPnl).toBe(-360);
    expect(eval2!.spinNetPnl).toBe(-360);

    const summary = computePnlSummaryStats([eval1!, eval2!], testConfig);
    expect(summary.cumulativePnl).toBe(-720);
    expect(summary.currentBankroll).toBe(4280);
    expect(summary.currentBankroll).toBe(summary.startingBankroll + summary.cumulativePnl);
  });

  it('REGRESSION TEST 3 — Two Wins: 5000 start, two +240 wins yield +480 cumulative & 5480 tracking balance', () => {
    const startingBankroll = 5000;

    const eval1 = evaluatePnlForSpin(makeSpin('s1', '2', 1000), 1, snapshot18, 0, startingBankroll);
    const eval2 = evaluatePnlForSpin(makeSpin('s2', '2', 2000), 2, snapshot18, eval1!.cumulativePnl, startingBankroll);

    expect(eval1!.spinNetPnl).toBe(240);
    expect(eval2!.spinNetPnl).toBe(240);

    const summary = computePnlSummaryStats([eval1!, eval2!], testConfig);
    expect(summary.cumulativePnl).toBe(480);
    expect(summary.currentBankroll).toBe(5480);
    expect(summary.currentBankroll).toBe(summary.startingBankroll + summary.cumulativePnl);
  });

  it('REGRESSION TEST 4 — Mixed: 5000 start, +240, -360, +240 yields +120 cumulative & 5120 tracking balance', () => {
    const startingBankroll = 5000;

    const eval1 = evaluatePnlForSpin(makeSpin('s1', '2', 1000), 1, snapshot18, 0, startingBankroll);
    const eval2 = evaluatePnlForSpin(makeSpin('s2', '36', 2000), 2, snapshot18, eval1!.cumulativePnl, startingBankroll);
    const eval3 = evaluatePnlForSpin(makeSpin('s3', '2', 3000), 3, snapshot18, eval2!.cumulativePnl, startingBankroll);

    expect(eval1!.spinNetPnl).toBe(240);
    expect(eval2!.spinNetPnl).toBe(-360);
    expect(eval3!.spinNetPnl).toBe(240);

    const summary = computePnlSummaryStats([eval1!, eval2!, eval3!], testConfig);
    expect(summary.cumulativePnl).toBe(120);
    expect(summary.currentBankroll).toBe(5120);
    expect(summary.currentBankroll).toBe(summary.startingBankroll + summary.cumulativePnl);
  });
});
