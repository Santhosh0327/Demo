import { PocketRankScore, SpinItem, WheelType } from '../../types/roulette';
import { normalizePocket } from '../../utils/candidateDiff';
import {
  computeCanonicalPredictionCycle,
  settleCanonicalPredictionCycle,
  computeHistoryHash,
  ENGINE_V1_FROZEN,
} from '../../utils/canonicalEngine';
import {
  computeV2PredictionCycle,
  settleV2PredictionCycle,
  ENGINE_V2_PHASE1_FROZEN,
} from './ResearchEngineV2';
import {
  RegimeState,
  SignalQualityLabelV2,
  V2PredictionCycle,
} from './v2Types';
import { CanonicalPredictionCycle } from '../../types/roulette';

/** European Roulette Top18 Raw Coverage Reference: 18 / 37 = 48.648648...% */
export const RAW_COVERAGE_REFERENCE = 48.64864864864865;

export interface ValidationRankingEntry {
  number: string;
  rank: number;
  score: number;
}

export interface BlindValidationSpinRecord {
  readonly validationRunId: string;
  readonly spinNumber: number; // 1, 2, 3... within this validation run
  readonly spinIndex: number;  // absolute index in session history
  readonly actualNumber: string;
  readonly settledAt: number;

  readonly v1: {
    readonly cycleId: string;
    readonly snapshotId: string;
    readonly configHash: string;
    readonly historyHash: string;
    readonly exactTop18: readonly string[];
    readonly fullRanking: readonly ValidationRankingEntry[];
    readonly actualPreSpinRank: number;
    readonly evaluation: 'HIT' | 'MISS';
  };

  readonly v2: {
    readonly cycleId: string;
    readonly snapshotId: string;
    readonly configHash: string;
    readonly historyHash: string;
    readonly exactTop18: readonly string[];
    readonly fullRanking: readonly ValidationRankingEntry[];
    readonly actualPreSpinRank: number;
    readonly evaluation: 'HIT' | 'MISS';
  };

  readonly v2Diagnostics: {
    readonly signalQualityScore: number;
    readonly signalQualityLabel: SignalQualityLabelV2;
    readonly regimeState: RegimeState;
    readonly regimeStrength: number;
    readonly familyAgreement: number;
    readonly activeFamilies: readonly string[];
    readonly familyReliability: number;
    readonly top18Turnover: number;
  };
}

export interface ValidationCheckpointSummary {
  spinMilestone: 25 | 50 | 100 | 200;
  reachedAt: number;
  totalSpins: number;
  v1Hits: number;
  v1Misses: number;
  v1HitRate: number;
  v2Hits: number;
  v2Misses: number;
  v2HitRate: number;
  v1DiffPp: number; // percentage points difference from 48.6486%
  v2DiffPp: number;
  v2SignalQualityBreakdown: {
    strong: { hits: number; total: number; hitRate: number };
    medium: { hits: number; total: number; hitRate: number };
    weak: { hits: number; total: number; hitRate: number };
    noSignal: { hits: number; total: number; hitRate: number };
  };
}

export interface BlindValidationRun {
  validationRunId: string;
  sessionId: string;
  status: 'ACTIVE' | 'STOPPED' | 'INVALIDATED_BY_CONFIG_CHANGE';
  v1ConfigHash: string;
  v2ConfigHash: string;
  v1EngineVersion: string;
  v2EngineVersion: string;
  isConfigLocked: boolean;
  createdAt: number;
  stoppedAt?: number;
  startSpinIndex: number;
  startHistoryCount: number;

  // Validation Counters (strictly new validation, 0 starts)
  totalSpins: number;
  v1Hits: number;
  v1Misses: number;
  v1HitRate: number;
  v2Hits: number;
  v2Misses: number;
  v2HitRate: number;

  // Baseline Descriptive Difference in Percentage Points (Descriptive reference only, not proven edge)
  v1DiffPp: number;
  v2DiffPp: number;

  // Live Streaks
  v1Streaks: {
    currentHitStreak: number;
    currentMissStreak: number;
    longestHitStreak: number;
    longestMissStreak: number;
  };
  v2Streaks: {
    currentHitStreak: number;
    currentMissStreak: number;
    longestHitStreak: number;
    longestMissStreak: number;
  };

  // Moving Windows
  windows: {
    last10: { v1HitRate: number; v2HitRate: number; count: number };
    last25: { v1HitRate: number; v2HitRate: number; count: number };
    last50: { v1HitRate: number; v2HitRate: number; count: number };
  };

  // Contingency Matrix
  contingencyMatrix: {
    bothHit: number;
    v1OnlyHit: number;
    v2OnlyHit: number;
    bothMiss: number;
  };

  // V2 Signal Quality Breakdown
  v2SignalQualityBreakdown: {
    strong: { hits: number; total: number; hitRate: number };
    medium: { hits: number; total: number; hitRate: number };
    weak: { hits: number; total: number; hitRate: number };
    noSignal: { hits: number; total: number; hitRate: number };
  };

  // Milestones Checkpoints at 25, 50, 100, 200
  checkpoints: ValidationCheckpointSummary[];

  // Pending pre-spin frozen snapshot for the upcoming spin
  pendingPreSpinSnapshot: {
    spinNumber: number;
    targetSpinIndex: number;
    historyHash: string;
    v1Cycle: CanonicalPredictionCycle;
    v2Cycle: V2PredictionCycle;
    frozenAt: number;
  } | null;

  // Immutable records
  records: BlindValidationSpinRecord[];
}

/**
 * Creates a brand new V1 vs V2 Blind Validation run starting strictly at 0/0.
 * Historical spins may exist in the session as context, but DO NOT count as validation outcomes.
 */
export function createNewBlindValidationRun(
  sessionId: string,
  historyCountBeforeStart: number = 0
): BlindValidationRun {
  const timestamp = Date.now();
  const validationRunId = `val_v1v2_${timestamp}_${Math.random().toString(36).substring(2, 8)}`;

  return {
    validationRunId,
    sessionId,
    status: 'ACTIVE',
    v1ConfigHash: ENGINE_V1_FROZEN.configHash,
    v2ConfigHash: ENGINE_V2_PHASE1_FROZEN.configHash,
    v1EngineVersion: ENGINE_V1_FROZEN.engineVersion,
    v2EngineVersion: ENGINE_V2_PHASE1_FROZEN.engineVersion,
    isConfigLocked: false,
    createdAt: timestamp,
    startSpinIndex: historyCountBeforeStart + 1,
    startHistoryCount: historyCountBeforeStart,

    totalSpins: 0,
    v1Hits: 0,
    v1Misses: 0,
    v1HitRate: 0,
    v2Hits: 0,
    v2Misses: 0,
    v2HitRate: 0,
    v1DiffPp: 0,
    v2DiffPp: 0,

    v1Streaks: {
      currentHitStreak: 0,
      currentMissStreak: 0,
      longestHitStreak: 0,
      longestMissStreak: 0,
    },
    v2Streaks: {
      currentHitStreak: 0,
      currentMissStreak: 0,
      longestHitStreak: 0,
      longestMissStreak: 0,
    },

    windows: {
      last10: { v1HitRate: 0, v2HitRate: 0, count: 0 },
      last25: { v1HitRate: 0, v2HitRate: 0, count: 0 },
      last50: { v1HitRate: 0, v2HitRate: 0, count: 0 },
    },

    contingencyMatrix: {
      bothHit: 0,
      v1OnlyHit: 0,
      v2OnlyHit: 0,
      bothMiss: 0,
    },

    v2SignalQualityBreakdown: {
      strong: { hits: 0, total: 0, hitRate: 0 },
      medium: { hits: 0, total: 0, hitRate: 0 },
      weak: { hits: 0, total: 0, hitRate: 0 },
      noSignal: { hits: 0, total: 0, hitRate: 0 },
    },

    checkpoints: [],
    pendingPreSpinSnapshot: null,
    records: [],
  };
}

/**
 * Step 1-4 of Pre-Spin Lifecycle:
 * Generates and freezes BOTH V1 and V2 pre-spin prediction cycles BEFORE actual spin T is received.
 */
export function freezePreSpinValidationSnapshot(
  run: BlindValidationRun,
  historySpinsBeforeSpin: SpinItem[],
  wheelType: WheelType = 'European',
  prevV2Cycle?: V2PredictionCycle | null
): BlindValidationRun['pendingPreSpinSnapshot'] {
  const spinNumber = run.totalSpins + 1;
  const targetSpinIndex = historySpinsBeforeSpin.length + 1;
  const historyHash = computeHistoryHash(historySpinsBeforeSpin);

  // STEP 2: Generate V1 prediction using frozen V1 configuration
  const v1Cycle = computeCanonicalPredictionCycle(
    run.sessionId,
    historySpinsBeforeSpin,
    wheelType,
    ENGINE_V1_FROZEN.weights
  );

  // STEP 3: Generate V2 prediction using frozen V2 configuration
  const v2Cycle = computeV2PredictionCycle(
    run.sessionId,
    historySpinsBeforeSpin,
    wheelType,
    ENGINE_V2_PHASE1_FROZEN.familyWeights,
    prevV2Cycle
  );

  // STEP 4: Freeze BOTH snapshots
  const frozenV1 = Object.freeze({ ...v1Cycle });
  const frozenV2 = Object.freeze({ ...v2Cycle });

  return Object.freeze({
    spinNumber,
    targetSpinIndex,
    historyHash,
    v1Cycle: frozenV1,
    v2Cycle: frozenV2,
    frozenAt: Date.now(),
  });
}

/**
 * Step 5-9 of Pre-Spin Lifecycle:
 * Settles actual spin T against the previously frozen pre-spin snapshots.
 * Enforces config lock, exact membership hit/miss, streak tracking, windows, and checkpoints.
 */
export function settleBlindValidationSpin(
  run: BlindValidationRun,
  pendingSnapshot: NonNullable<BlindValidationRun['pendingPreSpinSnapshot']>,
  actualSpin: SpinItem,
  historySpinsBeforeSpin: SpinItem[]
): BlindValidationRun {
  // CONFIG LOCK & INTEGRITY VERIFICATION
  if (
    run.v1ConfigHash !== ENGINE_V1_FROZEN.configHash ||
    run.v2ConfigHash !== ENGINE_V2_PHASE1_FROZEN.configHash
  ) {
    return {
      ...run,
      status: 'INVALIDATED_BY_CONFIG_CHANGE',
      isConfigLocked: true,
    };
  }

  const normActual = normalizePocket(actualSpin.number);
  const spinNumber = run.totalSpins + 1;
  const targetSpinIndex = historySpinsBeforeSpin.length + 1;

  // STEP 6: Settle V1 exactTop18 membership
  const v1IsHit = pendingSnapshot.v1Cycle.exactTop18.map(normalizePocket).includes(normActual);
  const v1Eval: 'HIT' | 'MISS' = v1IsHit ? 'HIT' : 'MISS';
  const v1RankItem = pendingSnapshot.v1Cycle.fullRanking0to36.find(
    (r) => normalizePocket(r.number) === normActual
  );
  const v1PreSpinRank = v1RankItem ? v1RankItem.rank : 99;

  // STEP 6: Settle V2 exactTop18 membership
  const v2IsHit = pendingSnapshot.v2Cycle.exactTop18.map(normalizePocket).includes(normActual);
  const v2Eval: 'HIT' | 'MISS' = v2IsHit ? 'HIT' : 'MISS';
  const v2RankItem = pendingSnapshot.v2Cycle.fullRanking.find(
    (r) => normalizePocket(r.number) === normActual
  );
  const v2PreSpinRank = v2RankItem ? v2RankItem.rank : 99;

  // Map rankings for compact immutable storage
  const v1Ranking: ValidationRankingEntry[] = pendingSnapshot.v1Cycle.fullRanking0to36.map((r) => ({
    number: normalizePocket(r.number),
    rank: r.rank,
    score: r.totalScore,
  }));

  const v2Ranking: ValidationRankingEntry[] = pendingSnapshot.v2Cycle.fullRanking.map((r) => ({
    number: normalizePocket(r.number),
    rank: r.rank,
    score: r.totalScore,
  }));

  // STEP 7: Store immutable evaluation record
  const record: BlindValidationSpinRecord = Object.freeze({
    validationRunId: run.validationRunId,
    spinNumber,
    spinIndex: targetSpinIndex,
    actualNumber: normActual,
    settledAt: Date.now(),
    v1: Object.freeze({
      cycleId: pendingSnapshot.v1Cycle.cycleId,
      snapshotId: `v1_snap_${targetSpinIndex}`,
      configHash: run.v1ConfigHash,
      historyHash: pendingSnapshot.historyHash,
      exactTop18: Object.freeze([...pendingSnapshot.v1Cycle.exactTop18]),
      fullRanking: Object.freeze(v1Ranking),
      actualPreSpinRank: v1PreSpinRank,
      evaluation: v1Eval,
    }),
    v2: Object.freeze({
      cycleId: pendingSnapshot.v2Cycle.cycleId,
      snapshotId: pendingSnapshot.v2Cycle.snapshotId,
      configHash: run.v2ConfigHash,
      historyHash: pendingSnapshot.historyHash,
      exactTop18: Object.freeze([...pendingSnapshot.v2Cycle.exactTop18]),
      fullRanking: Object.freeze(v2Ranking),
      actualPreSpinRank: v2PreSpinRank,
      evaluation: v2Eval,
    }),
    v2Diagnostics: Object.freeze({
      signalQualityScore: pendingSnapshot.v2Cycle.signalQuality.score,
      signalQualityLabel: pendingSnapshot.v2Cycle.signalQuality.label,
      regimeState: pendingSnapshot.v2Cycle.regime.state,
      regimeStrength: pendingSnapshot.v2Cycle.regime.strength,
      familyAgreement: pendingSnapshot.v2Cycle.signalQuality.familyAgreement,
      activeFamilies: Object.freeze([...pendingSnapshot.v2Cycle.activeFamilies]),
      familyReliability: pendingSnapshot.v2Cycle.signalQuality.sampleReliability,
      top18Turnover: pendingSnapshot.v2Cycle.top18Turnover.turnoverCount,
    }),
  });

  const updatedRecords = [...run.records, record];
  const newTotalSpins = updatedRecords.length;

  const newV1Hits = run.v1Hits + (v1IsHit ? 1 : 0);
  const newV1Misses = run.v1Misses + (v1IsHit ? 0 : 1);
  const newV1HitRate = Math.round((newV1Hits / newTotalSpins) * 1000) / 10;

  const newV2Hits = run.v2Hits + (v2IsHit ? 1 : 0);
  const newV2Misses = run.v2Misses + (v2IsHit ? 0 : 1);
  const newV2HitRate = Math.round((newV2Hits / newTotalSpins) * 1000) / 10;

  // Descriptive difference in percentage points from raw coverage reference
  const v1DiffPp = Math.round((newV1HitRate - RAW_COVERAGE_REFERENCE) * 100) / 100;
  const v2DiffPp = Math.round((newV2HitRate - RAW_COVERAGE_REFERENCE) * 100) / 100;

  // Streaks
  const v1CurrHit = v1IsHit ? run.v1Streaks.currentHitStreak + 1 : 0;
  const v1LongHit = Math.max(run.v1Streaks.longestHitStreak, v1CurrHit);
  const v1CurrMiss = v1IsHit ? 0 : run.v1Streaks.currentMissStreak + 1;
  const v1LongMiss = Math.max(run.v1Streaks.longestMissStreak, v1CurrMiss);

  const v2CurrHit = v2IsHit ? run.v2Streaks.currentHitStreak + 1 : 0;
  const v2LongHit = Math.max(run.v2Streaks.longestHitStreak, v2CurrHit);
  const v2CurrMiss = v2IsHit ? 0 : run.v2Streaks.currentMissStreak + 1;
  const v2LongMiss = Math.max(run.v2Streaks.longestMissStreak, v2CurrMiss);

  // Contingency Matrix
  const contingency = { ...run.contingencyMatrix };
  if (v1IsHit && v2IsHit) contingency.bothHit++;
  else if (v1IsHit && !v2IsHit) contingency.v1OnlyHit++;
  else if (!v1IsHit && v2IsHit) contingency.v2OnlyHit++;
  else contingency.bothMiss++;

  // V2 Signal Quality Breakdown (NO_SIGNAL still counts in overall!)
  const sqBreakdown = {
    strong: { ...run.v2SignalQualityBreakdown.strong },
    medium: { ...run.v2SignalQualityBreakdown.medium },
    weak: { ...run.v2SignalQualityBreakdown.weak },
    noSignal: { ...run.v2SignalQualityBreakdown.noSignal },
  };

  const sqLabel = pendingSnapshot.v2Cycle.signalQuality.label;
  if (sqLabel === 'STRONG') {
    sqBreakdown.strong.total++;
    if (v2IsHit) sqBreakdown.strong.hits++;
    sqBreakdown.strong.hitRate = Math.round((sqBreakdown.strong.hits / sqBreakdown.strong.total) * 1000) / 10;
  } else if (sqLabel === 'MEDIUM') {
    sqBreakdown.medium.total++;
    if (v2IsHit) sqBreakdown.medium.hits++;
    sqBreakdown.medium.hitRate = Math.round((sqBreakdown.medium.hits / sqBreakdown.medium.total) * 1000) / 10;
  } else if (sqLabel === 'WEAK') {
    sqBreakdown.weak.total++;
    if (v2IsHit) sqBreakdown.weak.hits++;
    sqBreakdown.weak.hitRate = Math.round((sqBreakdown.weak.hits / sqBreakdown.weak.total) * 1000) / 10;
  } else {
    sqBreakdown.noSignal.total++;
    if (v2IsHit) sqBreakdown.noSignal.hits++;
    sqBreakdown.noSignal.hitRate = Math.round((sqBreakdown.noSignal.hits / sqBreakdown.noSignal.total) * 1000) / 10;
  }

  // Windows: last 10, last 25, last 50
  const computeWindow = (size: number) => {
    const slice = updatedRecords.slice(-size);
    if (slice.length === 0) return { v1HitRate: 0, v2HitRate: 0, count: 0 };
    const v1H = slice.filter((r) => r.v1.evaluation === 'HIT').length;
    const v2H = slice.filter((r) => r.v2.evaluation === 'HIT').length;
    return {
      v1HitRate: Math.round((v1H / slice.length) * 1000) / 10,
      v2HitRate: Math.round((v2H / slice.length) * 1000) / 10,
      count: slice.length,
    };
  };

  const windows = {
    last10: computeWindow(10),
    last25: computeWindow(25),
    last50: computeWindow(50),
  };

  // Checkpoints at 25, 50, 100, 200
  const checkpoints = [...run.checkpoints];
  if (
    newTotalSpins === 25 ||
    newTotalSpins === 50 ||
    newTotalSpins === 100 ||
    newTotalSpins === 200
  ) {
    const milestone = newTotalSpins as 25 | 50 | 100 | 200;
    checkpoints.push({
      spinMilestone: milestone,
      reachedAt: Date.now(),
      totalSpins: newTotalSpins,
      v1Hits: newV1Hits,
      v1Misses: newV1Misses,
      v1HitRate: newV1HitRate,
      v2Hits: newV2Hits,
      v2Misses: newV2Misses,
      v2HitRate: newV2HitRate,
      v1DiffPp,
      v2DiffPp,
      v2SignalQualityBreakdown: JSON.parse(JSON.stringify(sqBreakdown)),
    });
  }

  return {
    ...run,
    isConfigLocked: true, // Lock V1 & V2 configs immediately once first spin settles
    totalSpins: newTotalSpins,
    v1Hits: newV1Hits,
    v1Misses: newV1Misses,
    v1HitRate: newV1HitRate,
    v2Hits: newV2Hits,
    v2Misses: newV2Misses,
    v2HitRate: newV2HitRate,
    v1DiffPp,
    v2DiffPp,
    v1Streaks: {
      currentHitStreak: v1CurrHit,
      currentMissStreak: v1CurrMiss,
      longestHitStreak: v1LongHit,
      longestMissStreak: v1LongMiss,
    },
    v2Streaks: {
      currentHitStreak: v2CurrHit,
      currentMissStreak: v2CurrMiss,
      longestHitStreak: v2LongHit,
      longestMissStreak: v2LongMiss,
    },
    contingencyMatrix: contingency,
    v2SignalQualityBreakdown: sqBreakdown,
    windows,
    checkpoints,
    pendingPreSpinSnapshot: null,
    records: updatedRecords,
  };
}

/**
 * Exports validation run data as formatted JSON.
 */
export function exportValidationRunAsJson(run: BlindValidationRun): string {
  const exportPayload = {
    title: 'V1 vs V2 Blind Unseen Validation Run Data',
    validationRunId: run.validationRunId,
    sessionId: run.sessionId,
    status: run.status,
    v1EngineVersion: run.v1EngineVersion,
    v1ConfigHash: run.v1ConfigHash,
    v2EngineVersion: run.v2EngineVersion,
    v2ConfigHash: run.v2ConfigHash,
    isConfigLocked: run.isConfigLocked,
    createdAt: run.createdAt,
    rawCoverageReference: RAW_COVERAGE_REFERENCE,
    summary: {
      totalSpins: run.totalSpins,
      v1: {
        hits: run.v1Hits,
        misses: run.v1Misses,
        hitRate: run.v1HitRate,
        diffPpFromBaseline: run.v1DiffPp,
        streaks: run.v1Streaks,
      },
      v2: {
        hits: run.v2Hits,
        misses: run.v2Misses,
        hitRate: run.v2HitRate,
        diffPpFromBaseline: run.v2DiffPp,
        streaks: run.v2Streaks,
        signalQualityBreakdown: run.v2SignalQualityBreakdown,
      },
      contingencyMatrix: run.contingencyMatrix,
      windows: run.windows,
      checkpoints: run.checkpoints,
    },
    records: run.records,
  };
  return JSON.stringify(exportPayload, null, 2);
}

/**
 * Exports validation run data as formatted CSV.
 */
export function exportValidationRunAsCsv(run: BlindValidationRun): string {
  const headers = [
    'spinNumber',
    'spinIndex',
    'actualNumber',
    'settledAt',
    'v1Hit',
    'v1PreSpinRank',
    'v1Top18',
    'v2Hit',
    'v2PreSpinRank',
    'v2SignalQuality',
    'v2SignalQualityScore',
    'v2Regime',
    'v2FamilyAgreement',
    'v2ActiveFamilies',
    'v2Top18Turnover',
    'v2Top18',
  ];

  const rows = run.records.map((r) => [
    r.spinNumber,
    r.spinIndex,
    r.actualNumber,
    new Date(r.settledAt).toISOString(),
    r.v1.evaluation === 'HIT' ? 1 : 0,
    r.v1.actualPreSpinRank,
    `"${r.v1.exactTop18.join(';')}"`,
    r.v2.evaluation === 'HIT' ? 1 : 0,
    r.v2.actualPreSpinRank,
    r.v2Diagnostics.signalQualityLabel,
    r.v2Diagnostics.signalQualityScore,
    r.v2Diagnostics.regimeState,
    r.v2Diagnostics.familyAgreement,
    `"${r.v2Diagnostics.activeFamilies.join(';')}"`,
    r.v2Diagnostics.top18Turnover,
    `"${r.v2.exactTop18.join(';')}"`,
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

const STORAGE_KEY = 'v1_v2_blind_validation_run';

/**
 * Loads current blind validation run from localStorage.
 */
export function loadBlindValidationRun(): BlindValidationRun | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Persists current blind validation run to localStorage.
 */
export function saveBlindValidationRun(run: BlindValidationRun | null): void {
  try {
    if (!run) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(run));
    }
  } catch (e) {
    console.error('Failed to save blind validation run to localStorage:', e);
  }
}
