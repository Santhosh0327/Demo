import { SpinItem } from '../../types/roulette';
import { computeColorPredictionCycle } from './colorPredictionEngine';
import {
  COLOR_PHASE1_CONFIG_HASH,
  COLOR_PHASE1_VERSION,
  ColorCheckpoint,
  ColorPreSpinSnapshot,
  ColorSettlementRecord,
  ColorValidationRun,
  getPocketColor,
  MissStreakDetail,
  PredictedColor,
  RAW_COLOR_REFERENCE,
  RouletteColor,
  SignalQualityLabel,
} from './colorTypes';
import {
  calculateWilsonConfidenceInterval,
  createInitialBankrollSimulation,
  createInitialCalibrationBuckets,
  createInitialSignalQualityStats,
} from './colorUtils';

export const COLOR_PHASE1_STORAGE_KEY = 'color_phase1_blind_validation_run';

const CHECKPOINT_MILESTONES = [25, 50, 100, 200, 300, 500];

/**
 * Creates a brand-new Color Phase-1 validation run strictly starting at 0 spins.
 */
export function createNewColorValidationRun(
  sessionId: string,
  historyCountBeforeStart: number = 0
): ColorValidationRun {
  const timestamp = Date.now();
  const validationRunId = `val_color_${timestamp}_${Math.random().toString(36).substring(2, 8)}`;

  return {
    validationRunId,
    status: 'ACTIVE',
    createdAt: timestamp,
    startedAtSpinIndex: historyCountBeforeStart,
    historyCountBeforeStart,
    isConfigLocked: true,

    engineVersion: COLOR_PHASE1_VERSION,
    configHash: COLOR_PHASE1_CONFIG_HASH,

    records: [],
    pendingPreSpinSnapshot: null,
    checkpoints: [],

    totalSpins: 0,
    predictionsIssued: 0,
    noSignalCount: 0,
    coverageRate: 0,

    hits: 0,
    misses: 0,
    hitRate: 0,
    baselineRate: RAW_COLOR_REFERENCE * 100,
    liftPp: 0,
    wilsonCi95: [0, 0],

    redPredictions: { total: 0, hits: 0, misses: 0, hitRate: 0 },
    blackPredictions: { total: 0, hits: 0, misses: 0, hitRate: 0 },

    zeroCount: 0,
    zeroLossesCount: 0,

    signalQualityStats: createInitialSignalQualityStats(),
    calibrationBuckets: createInitialCalibrationBuckets(),

    hitStreak: 0,
    missStreak: 0,
    longestHitStreak: 0,
    longestMissStreak: 0,
    missStreaksGte3: [],

    bankrollSimulation: createInitialBankrollSimulation(),
  };
}

/**
 * Freezes the pre-spin prediction snapshot strictly BEFORE the future roulette outcome is known.
 */
export function freezeColorPreSpinSnapshot(
  run: ColorValidationRun,
  spins: SpinItem[]
): ColorPreSpinSnapshot {
  if (run.status !== 'ACTIVE') {
    throw new Error('Cannot freeze pre-spin snapshot on an inactive Color validation run');
  }

  const nextSpinNumber = run.records.length + 1;
  const snapshot = computeColorPredictionCycle(
    spins,
    run.validationRunId,
    nextSpinNumber,
    run.records
  );

  run.pendingPreSpinSnapshot = snapshot;
  return snapshot;
}

/**
 * Settles the current frozen pre-spin snapshot against the actual roulette outcome.
 */
export function settleColorSpin(
  run: ColorValidationRun,
  actualPocket: string | number,
  currentHistoryCount: number
): ColorSettlementRecord | null {
  if (run.status !== 'ACTIVE') return null;

  const preSpinSnapshot = run.pendingPreSpinSnapshot;
  if (!preSpinSnapshot) {
    return null;
  }

  const actualNumber =
    typeof actualPocket === 'string' ? parseInt(actualPocket, 10) : actualPocket;
  const actualColor = getPocketColor(actualNumber);

  // Duplicate settlement protection
  const existingRecord = run.records.find(
    (r) =>
      r.validationRunId === run.validationRunId &&
      r.validationSpinNumber === preSpinSnapshot.spinNumber
  );
  if (existingRecord) {
    throw new Error(
      `Duplicate settlement detected for Color validation spin #${preSpinSnapshot.spinNumber}`
    );
  }

  const predictedColor = preSpinSnapshot.predictedColor;
  let isHit = false;
  let isMiss = false;
  let isNotBet = false;
  let lossCausedByZero = false;

  if (predictedColor === 'NO_SIGNAL') {
    isNotBet = true;
  } else if (predictedColor === 'RED') {
    if (actualColor === 'RED') {
      isHit = true;
    } else {
      isMiss = true;
      if (actualColor === 'ZERO') lossCausedByZero = true;
    }
  } else if (predictedColor === 'BLACK') {
    if (actualColor === 'BLACK') {
      isHit = true;
    } else {
      isMiss = true;
      if (actualColor === 'ZERO') lossCausedByZero = true;
    }
  }

  const record: ColorSettlementRecord = {
    validationRunId: run.validationRunId,
    validationSpinNumber: preSpinSnapshot.spinNumber,
    spinIndex: currentHistoryCount,
    historyHash: preSpinSnapshot.historyHash,
    configHash: run.configHash,
    preSpinSnapshot,
    actualNumber,
    actualColor,
    isHit,
    isMiss,
    isNotBet,
    isActionable: preSpinSnapshot.signalQuality.isActionable,
    lossCausedByZero,
    settledAt: Date.now(),
  };

  run.records.push(record);
  recomputeColorValidationMetrics(run);

  // Clear pending snapshot
  run.pendingPreSpinSnapshot = null;

  // Checkpoint check
  if (CHECKPOINT_MILESTONES.includes(run.totalSpins)) {
    createColorCheckpoint(run, run.totalSpins);
  }

  return record;
}

/**
 * Recomputes all cumulative validation metrics cleanly from records.
 */
export function recomputeColorValidationMetrics(run: ColorValidationRun): void {
  const records = run.records;
  run.totalSpins = records.length;

  let predictionsIssued = 0;
  let noSignalCount = 0;
  let hits = 0;
  let misses = 0;

  let redTotal = 0, redHits = 0, redMisses = 0;
  let blackTotal = 0, blackHits = 0, blackMisses = 0;
  let zeroCount = 0, zeroLosses = 0;

  const signalQualityStats = createInitialSignalQualityStats();
  const calibrationBuckets = createInitialCalibrationBuckets();

  let curHitStreak = 0;
  let curMissStreak = 0;
  let longestHitStreak = 0;
  let longestMissStreak = 0;

  const missStreaksGte3: MissStreakDetail[] = [];
  let currentActiveMissCluster: ColorSettlementRecord[] = [];

  // Bankroll simulation state
  const bankroll = createInitialBankrollSimulation();

  for (const r of records) {
    const pred = r.preSpinSnapshot.predictedColor;
    const signalLabel = r.preSpinSnapshot.signalQuality.label;
    const conf = r.preSpinSnapshot.confidenceScore;

    if (r.actualColor === 'ZERO') zeroCount++;

    if (pred === 'NO_SIGNAL' || r.isNotBet) {
      noSignalCount++;
      signalQualityStats.NO_SIGNAL.total++;

      // Reset streaks on abstention or leave as is? Typically streaks track evaluated bets
      // Close any active miss streak
      if (currentActiveMissCluster.length >= 3) {
        missStreaksGte3.push(formatMissStreakDetail(currentActiveMissCluster));
      }
      currentActiveMissCluster = [];
    } else {
      predictionsIssued++;
      bankroll.totalAmountStaked += bankroll.stakePerPrediction;

      if (pred === 'RED') {
        redTotal++;
        if (r.isHit) redHits++;
        else redMisses++;
      } else if (pred === 'BLACK') {
        blackTotal++;
        if (r.isHit) blackHits++;
        else blackMisses++;
      }

      if (r.lossCausedByZero) zeroLosses++;

      // Signal level
      if (signalQualityStats[signalLabel]) {
        signalQualityStats[signalLabel].total++;
        if (r.isHit) signalQualityStats[signalLabel].hits++;
        else signalQualityStats[signalLabel].misses++;
      }

      // Calibration bucket
      for (const bucket of calibrationBuckets) {
        if (
          (conf >= bucket.minConfidence && conf < bucket.maxConfidence) ||
          (bucket.maxConfidence === 100 && conf === 100)
        ) {
          bucket.total++;
          if (r.isHit) bucket.hits++;
          else bucket.misses++;
          break;
        }
      }

      // Result handling
      if (r.isHit) {
        hits++;
        curHitStreak++;
        curMissStreak = 0;
        if (curHitStreak > longestHitStreak) longestHitStreak = curHitStreak;

        bankroll.grossReturns += bankroll.stakePerPrediction * 2;
        bankroll.netPnl += bankroll.stakePerPrediction; // +₹100
        bankroll.endingBankroll += bankroll.stakePerPrediction;

        if (currentActiveMissCluster.length >= 3) {
          missStreaksGte3.push(formatMissStreakDetail(currentActiveMissCluster));
        }
        currentActiveMissCluster = [];
      } else {
        misses++;
        curMissStreak++;
        curHitStreak = 0;
        if (curMissStreak > longestMissStreak) longestMissStreak = curMissStreak;

        bankroll.netPnl -= bankroll.stakePerPrediction; // -₹100
        bankroll.endingBankroll -= bankroll.stakePerPrediction;

        currentActiveMissCluster.push(r);
      }

      if (bankroll.endingBankroll < bankroll.lowestBankroll) {
        bankroll.lowestBankroll = bankroll.endingBankroll;
      }
      if (bankroll.endingBankroll > bankroll.highestBankroll) {
        bankroll.highestBankroll = bankroll.endingBankroll;
      }
      const dd = bankroll.highestBankroll - bankroll.endingBankroll;
      if (dd > bankroll.maxDrawdown) {
        bankroll.maxDrawdown = dd;
      }
      if (bankroll.endingBankroll < bankroll.stakePerPrediction) {
        bankroll.becameInsufficient = true;
      }
    }
  }

  if (currentActiveMissCluster.length >= 3) {
    missStreaksGte3.push(formatMissStreakDetail(currentActiveMissCluster));
  }

  // Update rates & Wilson CIs
  run.predictionsIssued = predictionsIssued;
  run.noSignalCount = noSignalCount;
  run.coverageRate = run.totalSpins > 0 ? (predictionsIssued / run.totalSpins) * 100 : 0;
  run.hits = hits;
  run.misses = misses;
  run.hitRate = predictionsIssued > 0 ? (hits / predictionsIssued) * 100 : 0;
  run.liftPp = run.hitRate - run.baselineRate;
  run.wilsonCi95 = calculateWilsonConfidenceInterval(hits, predictionsIssued);

  run.redPredictions = {
    total: redTotal,
    hits: redHits,
    misses: redMisses,
    hitRate: redTotal > 0 ? (redHits / redTotal) * 100 : 0,
  };
  run.blackPredictions = {
    total: blackTotal,
    hits: blackHits,
    misses: blackMisses,
    hitRate: blackTotal > 0 ? (blackHits / blackTotal) * 100 : 0,
  };

  run.zeroCount = zeroCount;
  run.zeroLossesCount = zeroLosses;

  // Signal stats coverage & rate
  for (const label of ['STRONG', 'MEDIUM', 'WEAK', 'NO_SIGNAL'] as SignalQualityLabel[]) {
    const s = signalQualityStats[label];
    s.hitRate = s.total > 0 ? (s.hits / s.total) * 100 : 0;
    s.coverage = run.totalSpins > 0 ? (s.total / run.totalSpins) * 100 : 0;
  }
  run.signalQualityStats = signalQualityStats;

  // Calibration buckets empirical rate
  for (const b of calibrationBuckets) {
    b.empiricalHitRate = b.total > 0 ? (b.hits / b.total) * 100 : 0;
  }
  run.calibrationBuckets = calibrationBuckets;

  run.hitStreak = curHitStreak;
  run.missStreak = curMissStreak;
  run.longestHitStreak = longestHitStreak;
  run.longestMissStreak = longestMissStreak;
  run.missStreaksGte3 = missStreaksGte3;
  run.bankrollSimulation = bankroll;
}

function formatMissStreakDetail(records: ColorSettlementRecord[]): MissStreakDetail {
  return {
    streakLength: records.length,
    spins: records.map((r) => ({
      spinNumber: r.validationSpinNumber,
      spinIndex: r.spinIndex,
      predictedColor: r.preSpinSnapshot.predictedColor,
      actualColor: r.actualColor,
      actualNumber: r.actualNumber,
      signalQuality: r.preSpinSnapshot.signalQuality.label,
      regime: r.preSpinSnapshot.regime,
    })),
  };
}

function createColorCheckpoint(run: ColorValidationRun, milestone: number): void {
  const strongStats = run.signalQualityStats.STRONG;
  const mediumStats = run.signalQualityStats.MEDIUM;
  const weakStats = run.signalQualityStats.WEAK;

  const cp: ColorCheckpoint = {
    checkpointSpinCount: milestone,
    totalSpins: run.totalSpins,
    predictionsIssued: run.predictionsIssued,
    coverageRate: run.coverageRate,
    hits: run.hits,
    misses: run.misses,
    hitRate: run.hitRate,
    rawReference: run.baselineRate,
    liftPp: run.liftPp,
    strongHitRate: strongStats.hitRate,
    mediumHitRate: mediumStats.hitRate,
    weakHitRate: weakStats.hitRate,
    redHitRate: run.redPredictions.hitRate,
    blackHitRate: run.blackPredictions.hitRate,
    zeroCount: run.zeroCount,
    timestamp: Date.now(),
  };

  run.checkpoints.push(cp);
}

/**
 * Undo rollback support:
 * Rolls back the active Color validation settlement corresponding to the undone spin,
 * restores the exact valid pre-spin snapshot, and leaves archived records untouched.
 */
export function undoColorValidationSettlement(
  run: ColorValidationRun,
  targetSpinIndex: number
): boolean {
  if (run.records.length === 0) return false;

  const lastRecord = run.records[run.records.length - 1];
  // Match on spinIndex or latest record
  if (lastRecord.spinIndex === targetSpinIndex || lastRecord.validationSpinNumber === run.records.length) {
    const poppedRecord = run.records.pop()!;
    // Restore pending snapshot so replacement spin can settle against it
    run.pendingPreSpinSnapshot = poppedRecord.preSpinSnapshot;
    recomputeColorValidationMetrics(run);
    return true;
  }

  return false;
}

/**
 * LocalStorage persistence helpers.
 */
export function saveColorValidationRun(run: ColorValidationRun): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(COLOR_PHASE1_STORAGE_KEY, JSON.stringify(run));
    }
  } catch (err) {
    console.error('Failed to save Color validation run:', err);
  }
}

export function loadColorValidationRun(): ColorValidationRun | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const data = localStorage.getItem(COLOR_PHASE1_STORAGE_KEY);
      if (data) {
        return JSON.parse(data) as ColorValidationRun;
      }
    }
  } catch (err) {
    console.error('Failed to load Color validation run:', err);
  }
  return null;
}

/**
 * Export helpers: JSON, CSV, Markdown.
 */
export function exportColorValidationAsJson(run: ColorValidationRun): string {
  return JSON.stringify(run, null, 2);
}

export function exportColorValidationAsCsv(run: ColorValidationRun): string {
  const headers = [
    'spinNumber',
    'spinIndex',
    'historyHash',
    'configHash',
    'predictionId',
    'predictedColor',
    'actualNumber',
    'actualColor',
    'signalQuality',
    'confidenceScore',
    'redScore',
    'blackScore',
    'scoreMargin',
    'regime',
    'entropy',
    'effectiveIndependentFamilies',
    'result',
    'lossCausedByZero',
  ];

  const rows = run.records.map((r) => {
    const snap = r.preSpinSnapshot;
    const resultStr = r.isHit ? 'HIT' : r.isMiss ? 'MISS' : 'NOT_BET';
    return [
      r.validationSpinNumber,
      r.spinIndex,
      r.historyHash,
      r.configHash,
      snap.predictionId,
      snap.predictedColor,
      r.actualNumber,
      r.actualColor,
      snap.signalQuality.label,
      snap.confidenceScore,
      snap.redScore,
      snap.blackScore,
      snap.scoreMargin,
      snap.regime,
      Math.round(snap.entropy * 1000) / 1000,
      snap.effectiveIndependentFamilies,
      resultStr,
      r.lossCausedByZero ? 1 : 0,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function exportColorSummaryMarkdown(run: ColorValidationRun): string {
  const ciStr = `[${run.wilsonCi95[0].toFixed(2)}%, ${run.wilsonCi95[1].toFixed(2)}%]`;
  return `# COLOR PREDICTION PHASE-1 RESEARCH SUMMARY

**Engine Version**: \`${run.engineVersion}\`  
**Config Hash**: \`${run.configHash}\`  
**Validation Run ID**: \`${run.validationRunId}\`  
**Status**: \`${run.status}\`  

---

## 1. Overall Performance

- **Total Spins Logged**: ${run.totalSpins}
- **Predictions Issued**: ${run.predictionsIssued} (${run.coverageRate.toFixed(1)}% coverage)
- **NO_SIGNAL (Abstentions)**: ${run.noSignalCount}
- **HIT**: ${run.hits}
- **MISS**: ${run.misses}
- **Hit Rate**: **${run.hitRate.toFixed(2)}%** (95% Wilson CI: ${ciStr})
- **Raw Reference**: 48.65%
- **Lift vs Reference**: **${run.liftPp >= 0 ? '+' : ''}${run.liftPp.toFixed(2)} pp**

---

## 2. Color Breakdown

- **RED Predictions**: ${run.redPredictions.hits} / ${run.redPredictions.total} (${run.redPredictions.hitRate.toFixed(1)}%)
- **BLACK Predictions**: ${run.blackPredictions.hits} / ${run.blackPredictions.total} (${run.blackPredictions.hitRate.toFixed(1)}%)
- **ZERO Actuals**: ${run.zeroCount}
- **Losses Caused by ZERO**: ${run.zeroLossesCount}

---

## 3. Signal Quality Performance

- **STRONG**: ${run.signalQualityStats.STRONG.hits} / ${run.signalQualityStats.STRONG.total} (${run.signalQualityStats.STRONG.hitRate.toFixed(1)}%)
- **MEDIUM**: ${run.signalQualityStats.MEDIUM.hits} / ${run.signalQualityStats.MEDIUM.total} (${run.signalQualityStats.MEDIUM.hitRate.toFixed(1)}%)
- **WEAK**: ${run.signalQualityStats.WEAK.hits} / ${run.signalQualityStats.WEAK.total} (${run.signalQualityStats.WEAK.hitRate.toFixed(1)}%)
- **NO_SIGNAL**: ${run.signalQualityStats.NO_SIGNAL.total}

---

## 4. Bankroll Simulation (₹4,000 Start, ₹100 Flat Stake)

- **Total Staked**: ₹${run.bankrollSimulation.totalAmountStaked}
- **Gross Returns**: ₹${run.bankrollSimulation.grossReturns}
- **Net P/L**: **₹${run.bankrollSimulation.netPnl >= 0 ? '+' : ''}${run.bankrollSimulation.netPnl}**
- **Ending Bankroll**: ₹${run.bankrollSimulation.endingBankroll}
- **Lowest Bankroll**: ₹${run.bankrollSimulation.lowestBankroll}
- **Max Drawdown**: ₹${run.bankrollSimulation.maxDrawdown}
`;
}
