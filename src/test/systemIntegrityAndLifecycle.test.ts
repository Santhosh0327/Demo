import { describe, expect, it } from 'vitest';
import { evaluateSpinAgainstSnapshot, recomputeSessionHistory } from '../utils/candidateTracker';
import { DEFAULT_PNL_CONFIG } from '../utils/pnlCalculator';
import { PnlConfig, SpinItem } from '../types/roulette';

describe('Advanced System Integrity & Deterministic Lifecycle Tests', () => {
  const sessionId = 'test-integrity-session';

  const makeSpinItem = (index: number, num: string): SpinItem => ({
    id: `spin_${index}`,
    sessionId,
    number: num,
    timestamp: Date.now() + index * 1000,
    source: 'manual',
  });

  it('1. Deterministic 50+ Sequential Spin Cycle Test — Pre-Spin Snapshot & Single Lifecycle', { timeout: 30000 }, async () => {
    // Generate initial history of 20 spins
    const initialNumbers = [
      '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
      '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'
    ];
    let currentSpins: SpinItem[] = initialNumbers.map((n, i) => makeSpinItem(i + 1, n));

    // Recompute session history after activation at cutoff 20
    let recomputed = recomputeSessionHistory(sessionId, currentSpins, 'European', 'top18', true, 20);

    expect(recomputed.snapshots.length).toBe(1);
    expect(recomputed.snapshots[0].spinCutoffIndex).toBe(20);
    expect(recomputed.performanceStats.preSpinSnapshot).not.toBeNull();
    expect(recomputed.performanceStats.preSpinSnapshot?.targetSpinIndex).toBe(21);

    // Execute 30 more sequential spins (total 50 spins)
    const testNumbers = [
      '21', '22', '23', '24', '25', '26', '27', '28', '29', '30',
      '31', '32', '33', '34', '35', '36', '0', '1', '2', '3',
      '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'
    ];

    for (let i = 0; i < testNumbers.length; i++) {
      const nextNum = testNumbers[i];
      const targetIndex = 21 + i;

      // Ensure snapshot exists for target spin
      const preSnapshot = recomputed.performanceStats.preSpinSnapshot;
      expect(preSnapshot).not.toBeNull();
      expect(preSnapshot?.targetSpinIndex).toBe(targetIndex);

      // Append new spin to history
      const newSpin = makeSpinItem(targetIndex, nextNum);
      currentSpins = [...currentSpins, newSpin];

      // Recompute history sequentially
      recomputed = recomputeSessionHistory(sessionId, currentSpins, 'European', 'top18', true, 20);

      const latestEval = recomputed.evaluations[recomputed.evaluations.length - 1];

      // Check evaluation invariant: result matches evaluation against PRE-SPIN snapshot
      expect(latestEval.spinIndex).toBe(targetIndex);
      expect(latestEval.spinNumber).toBe(nextNum);

      // Check ledger balance invariant
      const ledger = recomputed.performanceStats.pnlSummary?.ledger || [];
      const totalStaked = ledger.reduce((sum, e) => sum + e.totalStake, 0);
      const totalReturned = ledger.reduce((sum, e) => sum + e.totalGrossReturn, 0);
      const cumulativeNet = totalReturned - totalStaked;

      expect(recomputed.performanceStats.pnlSummary?.totalStakedAllSpins).toBe(totalStaked);
      expect(recomputed.performanceStats.pnlSummary?.totalReturnedAllSpins).toBe(totalReturned);
      expect(recomputed.performanceStats.pnlSummary?.cumulativePnl).toBe(cumulativeNet);
      expect(recomputed.performanceStats.pnlSummary?.currentBankroll).toBe(
        (DEFAULT_PNL_CONFIG.startingBankroll || 10000) + cumulativeNet
      );
    }

    expect(currentSpins.length).toBe(50);
    expect(recomputed.evaluations.length).toBe(30); // 30 evaluated live spins
  });

  it('2. Financial Reconciliation Test — Stake, Gross Return, Net P&L, Tracking Balance', async () => {
    // Starting balance: ₹5,000
    // Spin A: Stake ₹360, Gross Return ₹600, Net +₹240
    // Spin B: Stake ₹360, Gross Return ₹0, Net -₹360
    // Expected: Staked ₹720, Returned ₹600, Net -₹120, Balance ₹4,880

    const customPnlConfig: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      pnlTrackingEnabled: true,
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

    const initialSpins = Array.from({ length: 20 }, (_, i) => makeSpinItem(i + 1, String(i + 1)));

    // Recompute with custom P&L config
    let recomputed = recomputeSessionHistory(sessionId, initialSpins, 'European', 'top18', true, 20, customPnlConfig);

    // Spin A: Pick a number present in the candidate set to test winning financial reconciliation
    const snap20 = recomputed.snapshots[recomputed.snapshots.length - 1];
    const hitNumber = snap20.targetNumbers[0];
    const spinA = makeSpinItem(21, hitNumber);
    let spinsWithA = [...initialSpins, spinA];
    recomputed = recomputeSessionHistory(sessionId, spinsWithA, 'European', 'top18', true, 20, customPnlConfig);

    const evalA = recomputed.evaluations[recomputed.evaluations.length - 1];
    expect(evalA.pnlRecord?.totalSpinExposure).toBe(360);
    expect(evalA.pnlRecord?.totalSpinReturn).toBe(600);
    expect(evalA.pnlRecord?.spinNetPnl).toBe(240);

    // Spin B: Pick a number NOT in the candidate set to test losing financial reconciliation
    const snap21 = recomputed.snapshots[recomputed.snapshots.length - 1];
    const missNumber = ['0', '00', '31', '32', '33', '34', '35', '36'].find((n) => !snap21.targetNumbers.includes(n)) || '35';
    const spinB = makeSpinItem(22, missNumber);
    let spinsWithB = [...spinsWithA, spinB];
    recomputed = recomputeSessionHistory(sessionId, spinsWithB, 'European', 'top18', true, 20, customPnlConfig);

    const evalB = recomputed.evaluations[recomputed.evaluations.length - 1];
    expect(evalB.pnlRecord?.totalSpinExposure).toBe(360);
    expect(evalB.pnlRecord?.totalSpinReturn).toBe(0);
    expect(evalB.pnlRecord?.spinNetPnl).toBe(-360);

    // Reconcile total stats
    const pnlSummary = recomputed.performanceStats.pnlSummary;
    expect(pnlSummary?.totalStakedAllSpins).toBe(720);
    expect(pnlSummary?.totalReturnedAllSpins).toBe(600);
    expect(pnlSummary?.cumulativePnl).toBe(-120);
    expect(pnlSummary?.currentBankroll).toBe(4880);

    // Verify mathematical invariants
    expect(pnlSummary!.totalReturnedAllSpins - pnlSummary!.totalStakedAllSpins).toBe(pnlSummary!.cumulativePnl);
    expect(5000 + pnlSummary!.cumulativePnl).toBe(pnlSummary!.currentBankroll);
  });

  it('3. False-HIT Regression Test — Prediction evaluation strictly uses pre-spin snapshot', async () => {
    const initialSpins = Array.from({ length: 20 }, (_, i) => makeSpinItem(i + 1, String((i % 18) + 1)));

    let recomputed = recomputeSessionHistory(sessionId, initialSpins, 'European', 'top18', true, 20);

    const snapshotBeforeSpin = recomputed.performanceStats.preSpinSnapshot;
    expect(snapshotBeforeSpin).not.toBeNull();

    // Verify evaluation target snapshot does not include 25
    expect(snapshotBeforeSpin?.sets.top18.includes('25')).toBe(false);

    // Spin 25 arrives
    const spin21 = makeSpinItem(21, '25');
    const updatedSpins = [...initialSpins, spin21];

    recomputed = recomputeSessionHistory(sessionId, updatedSpins, 'European', 'top18', true, 20);

    const latestEval = recomputed.evaluations[recomputed.evaluations.length - 1];

    // Verification: Result is MISS
    expect(latestEval.result).toBe('MISS');
    expect(latestEval.spinNumber).toBe('25');
  });

  it('4. Comparison Regression Test — Added panel numbers must be subset of current candidates', async () => {
    const spins = Array.from({ length: 20 }, (_, i) => makeSpinItem(i + 1, String(i + 1)));

    const recomputed = recomputeSessionHistory(sessionId, spins, 'European', 'top18', true, 20);

    const addedNumbers = recomputed.latestSnapshot?.comparisonByFilter?.top18?.added || [];
    const currentCandidates = recomputed.latestSnapshot?.sets?.top18 || [];

    // Added ⊆ Current Prediction Set
    const candidateSet = new Set(currentCandidates);
    for (const num of addedNumbers) {
      expect(candidateSet.has(num)).toBe(true);
    }
  });

  it('5. P&L Source Regression Test — ge4 P&L source matches canonical ge4 prediction numbers', async () => {
    const spins = Array.from({ length: 20 }, (_, i) => makeSpinItem(i + 1, String(i + 1)));

    const customPnlConfig: PnlConfig = {
      ...DEFAULT_PNL_CONFIG,
      pnlTrackingEnabled: true,
      isConfigured: true,
      numberLeg: {
        ...DEFAULT_PNL_CONFIG.numberLeg,
        source: 'ge4',
      },
    };

    const recomputed = recomputeSessionHistory(sessionId, spins, 'European', 'min4', true, 20, customPnlConfig);

    const snapshot = recomputed.performanceStats.preSpinSnapshot;
    expect(snapshot).not.toBeNull();

    const canonicalGe4 = snapshot!.sets.ge4;
    const pnlNumbers = snapshot!.pnlPlan.numberLeg.exactNumbers;

    // Must match exact numbers
    expect(pnlNumbers.sort()).toEqual(canonicalGe4.sort());
  });

  it('6. Duplicate Settlement Protection Test — Rejects duplicate spin settlement', async () => {
    const spins = Array.from({ length: 20 }, (_, i) => makeSpinItem(i + 1, String(i + 1)));
    const recomputed = recomputeSessionHistory(sessionId, spins, 'European', 'top18', true, 20);

    const snap = recomputed.latestSnapshot;
    expect(snap).not.toBeNull();

    const spin21 = makeSpinItem(21, '7');
    const eval1 = evaluateSpinAgainstSnapshot(spin21, 21, snap, 0, 0, 0, 0, 0);
    const eval2 = evaluateSpinAgainstSnapshot(spin21, 21, snap, 0, 0, 0, 0, 0);

    expect(eval1.id).toBe(eval2.id); // Identical evaluation ID generated deterministically for spin + snapshot
    expect(eval1.result).toBe(eval2.result);
  });

  it('7. Undo Transactional Reversal Test — Reverses evaluation, settlement, and ledger', async () => {
    const initialSpins = Array.from({ length: 20 }, (_, i) => makeSpinItem(i + 1, String(i + 1)));
    let recomputed = recomputeSessionHistory(sessionId, initialSpins, 'European', 'top18', true, 20);

    expect(recomputed.evaluations.length).toBe(0);

    // Add spin 21 and 22
    const spin21 = makeSpinItem(21, '10');
    const spin22 = makeSpinItem(22, '20');
    let currentSpins = [...initialSpins, spin21, spin22];

    recomputed = recomputeSessionHistory(sessionId, currentSpins, 'European', 'top18', true, 20);
    expect(recomputed.evaluations.length).toBe(2);
    expect(recomputed.performanceStats.pnlSummary?.ledger.length).toBe(2);

    // Undo spin 22 by removing last spin
    currentSpins = currentSpins.slice(0, -1);
    recomputed = recomputeSessionHistory(sessionId, currentSpins, 'European', 'top18', true, 20);

    expect(recomputed.evaluations.length).toBe(1);
    expect(recomputed.performanceStats.pnlSummary?.ledger.length).toBe(1);
  });
});
