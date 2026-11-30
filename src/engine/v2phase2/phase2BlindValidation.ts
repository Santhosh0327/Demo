import { SpinItem, WheelType } from '../../types/roulette';
import { normalizePocket } from '../../utils/candidateDiff';
import { computeHistoryHash, ENGINE_V1_FROZEN, computeCanonicalPredictionCycle } from '../../utils/canonicalEngine';
import { computeV2PredictionCycle, ENGINE_V2_PHASE1_FROZEN } from '../v2/ResearchEngineV2';
import {
  computeV2Phase2PredictionCycle,
  ENGINE_V2_PHASE2_FROZEN,
} from './ResearchEnginePhase2';
import {
  computeTwoDozenPrediction,
  TWO_DOZEN_FROZEN,
} from './twoDozenPredictor';
import {
  DozenId,
  DozenPair,
  getPocketDozen,
  Phase2BlindValidationRun,
  Phase2ValidationCheckpoint,
  Phase2ValidationSpinRecord,
  RAW_TOP18_COVERAGE_REFERENCE,
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  V2Phase2PredictionCycle,
  TwoDozenPredictionCycle,
} from './v2Phase2Types';

export type {
  Phase2BlindValidationRun,
  Phase2ValidationCheckpoint,
  Phase2ValidationSpinRecord,
};

export const PHASE2_STORAGE_KEY = 'phase2_two_dozen_blind_validation_run';

/**
 * Creates a brand-new Phase 2 + Two-Dozen blind validation run strictly starting at 0 spins.
 * Historical context spins may exist in the session, but DO NOT count as validation outcomes.
 */
export function createNewPhase2ValidationRun(
  sessionId: string,
  historyCountBeforeStart: number = 0
): Phase2BlindValidationRun {
  const timestamp = Date.now();
  const validationRunId = `val_p2_2d_${timestamp}_${Math.random().toString(36).substring(2, 8)}`;

  return {
    validationRunId,
    sessionId,
    status: 'ACTIVE',
    v1ConfigHash: ENGINE_V1_FROZEN.configHash,
    v2Phase1ConfigHash: ENGINE_V2_PHASE1_FROZEN.configHash,
    v2Phase2ConfigHash: ENGINE_V2_PHASE2_FROZEN.configHash,
    twoDozenConfigHash: TWO_DOZEN_FROZEN.configHash,
    isConfigLocked: false,
    createdAt: timestamp,
    startSpinIndex: historyCountBeforeStart + 1,
    startHistoryCount: historyCountBeforeStart,

    totalSpins: 0,

    top18: {
      v1: { hits: 0, misses: 0, hitRate: 0, diffPp: 0 },
      v2p1: { hits: 0, misses: 0, hitRate: 0, diffPp: 0 },
      v2p2: { hits: 0, misses: 0, hitRate: 0, diffPp: 0 },
      streaks: {
        v1: { currentHit: 0, currentMiss: 0, maxHit: 0, maxMiss: 0 },
        v2p1: { currentHit: 0, currentMiss: 0, maxHit: 0, maxMiss: 0 },
        v2p2: { currentHit: 0, currentMiss: 0, maxHit: 0, maxMiss: 0 },
      },
      agreementMatrix: {
        allThreeHit: 0,
        allThreeMiss: 0,
        v1Only: 0,
        v2p1Only: 0,
        v2p2Only: 0,
        v1_v2p1_hit: 0,
        v1_v2p2_hit: 0,
        v2p1_v2p2_hit: 0,
      },
      v2p2SignalQualityBreakdown: {
        strong: { hits: 0, total: 0, hitRate: 0 },
        medium: { hits: 0, total: 0, hitRate: 0 },
        weak: { hits: 0, total: 0, hitRate: 0 },
        noSignal: { hits: 0, total: 0, hitRate: 0 },
      },
    },

    twoDozen: {
      hits: 0,
      misses: 0,
      hitRate: 0,
      diffPp: 0,
      zeroCount: 0,
      zeroRate: 0,
      streaks: {
        currentHit: 0,
        currentMiss: 0,
        maxHit: 0,
        maxMiss: 0,
      },
      pairs: {
        D1_D2: { n: 0, hits: 0, misses: 0, hitRate: 0 },
        D1_D3: { n: 0, hits: 0, misses: 0, hitRate: 0 },
        D2_D3: { n: 0, hits: 0, misses: 0, hitRate: 0 },
      },
      actualDozenRankings: {
        rank1: { count: 0, rate: 0 },
        rank2: { count: 0, rate: 0 },
        rank3: { count: 0, rate: 0 },
        zero: { count: 0, rate: 0 },
      },
      excludedDiagnostics: {
        D1: { excludedCount: 0, missPushedToThisDozen: 0 },
        D2: { excludedCount: 0, missPushedToThisDozen: 0 },
        D3: { excludedCount: 0, missPushedToThisDozen: 0 },
      },
      signalQualityBreakdown: {
        strong: { hits: 0, total: 0, hitRate: 0 },
        medium: { hits: 0, total: 0, hitRate: 0 },
        weak: { hits: 0, total: 0, hitRate: 0 },
        noSignal: { hits: 0, total: 0, hitRate: 0 },
      },
    },

    checkpoints: [],
    pendingPreSpinSnapshot: null,
    records: [],
  };
}

/**
 * Step 1-4 of Pre-Spin Lifecycle:
 * Generates and freezes V1, V2 Phase-1, V2 Phase-2, and Two-Dozen pre-spin predictions BEFORE spin T is accepted.
 */
export function freezePhase2PreSpinSnapshot(
  run: Phase2BlindValidationRun,
  historySpinsBeforeSpin: SpinItem[],
  wheelType: WheelType = 'European',
  prevV2Phase2Cycle?: V2Phase2PredictionCycle | null
): Phase2BlindValidationRun['pendingPreSpinSnapshot'] {
  const spinNumber = run.totalSpins + 1;
  const targetSpinIndex = historySpinsBeforeSpin.length + 1;
  const historyHash = computeHistoryHash(historySpinsBeforeSpin);

  // 1. Production V1 (Frozen)
  const v1Cycle = computeCanonicalPredictionCycle(
    run.sessionId,
    historySpinsBeforeSpin,
    wheelType,
    ENGINE_V1_FROZEN.weights
  );

  // 2. V2 Phase-1 (Frozen)
  const v2p1Cycle = computeV2PredictionCycle(
    run.sessionId,
    historySpinsBeforeSpin,
    wheelType,
    ENGINE_V2_PHASE1_FROZEN.familyWeights
  );

  // 3. V2 Phase-2 Research
  const v2p2Cycle = computeV2Phase2PredictionCycle(
    run.sessionId,
    historySpinsBeforeSpin,
    wheelType,
    ENGINE_V2_PHASE2_FROZEN.familyWeights,
    prevV2Phase2Cycle
  );

  // 4. Two-Dozen Research Prediction
  const twoDozenCycle = computeTwoDozenPrediction(historySpinsBeforeSpin, wheelType);

  return Object.freeze({
    spinNumber,
    targetSpinIndex,
    historyHash,
    v1Cycle: Object.freeze({ ...v1Cycle }),
    v2p1Cycle: Object.freeze({ ...v2p1Cycle }),
    v2p2Cycle: Object.freeze({ ...v2p2Cycle }),
    twoDozenCycle: Object.freeze({ ...twoDozenCycle }),
    frozenAt: Date.now(),
  });
}

/**
 * Step 5-9 of Pre-Spin Lifecycle:
 * Settles actual spin T against the previously frozen pre-spin snapshots.
 */
export function settlePhase2ValidationSpin(
  run: Phase2BlindValidationRun,
  pendingSnapshot: NonNullable<Phase2BlindValidationRun['pendingPreSpinSnapshot']>,
  actualSpin: SpinItem,
  historySpinsBeforeSpin: SpinItem[]
): Phase2BlindValidationRun {
  // Config lock check
  if (
    run.v1ConfigHash !== ENGINE_V1_FROZEN.configHash ||
    run.v2Phase1ConfigHash !== ENGINE_V2_PHASE1_FROZEN.configHash ||
    run.v2Phase2ConfigHash !== ENGINE_V2_PHASE2_FROZEN.configHash ||
    run.twoDozenConfigHash !== TWO_DOZEN_FROZEN.configHash
  ) {
    return {
      ...run,
      status: 'INVALIDATED_BY_CONFIG_CHANGE',
      isConfigLocked: true,
    };
  }

  const normActual = normalizePocket(actualSpin.number);
  const actualDozen = getPocketDozen(normActual);
  const isZero = actualDozen === null;
  const spinNumber = run.totalSpins + 1;
  const targetSpinIndex = historySpinsBeforeSpin.length + 1;

  // 1. Settle V1 Top18
  const v1IsHit = pendingSnapshot.v1Cycle.exactTop18.map(normalizePocket).includes(normActual);
  const v1Eval: 'HIT' | 'MISS' = v1IsHit ? 'HIT' : 'MISS';
  const v1RankItem = pendingSnapshot.v1Cycle.fullRanking0to36.find(
    (r: any) => normalizePocket(r.number) === normActual
  );
  const v1PreSpinRank = v1RankItem ? v1RankItem.rank : 99;

  // 2. Settle V2 Phase-1 Top18
  const v2p1IsHit = pendingSnapshot.v2p1Cycle.exactTop18.map(normalizePocket).includes(normActual);
  const v2p1Eval: 'HIT' | 'MISS' = v2p1IsHit ? 'HIT' : 'MISS';
  const v2p1RankItem = pendingSnapshot.v2p1Cycle.fullRanking.find(
    (r: any) => normalizePocket(r.number) === normActual
  );
  const v2p1PreSpinRank = v2p1RankItem ? v2p1RankItem.rank : 99;

  // 3. Settle V2 Phase-2 Top18
  const v2p2IsHit = pendingSnapshot.v2p2Cycle.exactTop18.map(normalizePocket).includes(normActual);
  const v2p2Eval: 'HIT' | 'MISS' = v2p2IsHit ? 'HIT' : 'MISS';
  const v2p2RankItem = pendingSnapshot.v2p2Cycle.fullRanking.find(
    (r: any) => normalizePocket(r.number) === normActual
  );
  const v2p2PreSpinRank = v2p2RankItem ? v2p2RankItem.rank : 99;
  const v2p2PreSpinScore = v2p2RankItem ? v2p2RankItem.totalScore : 0;

  // Turnover relative to last record
  let turnover = 0;
  if (run.records.length > 0) {
    const prevSet = new Set(run.records[run.records.length - 1].v2Phase2.exactTop18);
    const curSet = new Set(pendingSnapshot.v2p2Cycle.exactTop18);
    turnover = [...curSet].filter((x) => !prevSet.has(x)).length;
  }

  // 4. Settle Two-Dozen Prediction
  const twoDozenCycle = pendingSnapshot.twoDozenCycle;
  const selectedDozens = twoDozenCycle.selectedDozens;
  const twoDozenIsHit = actualDozen !== null && selectedDozens.includes(actualDozen);
  const twoDozenEval: 'HIT' | 'MISS' = twoDozenIsHit ? 'HIT' : 'MISS';

  // Single dozen rank diagnostic
  let actualDozenRank: 1 | 2 | 3 | 'ZERO' = 'ZERO';
  if (actualDozen) {
    actualDozenRank = twoDozenCycle.dozens[actualDozen].rank;
  }

  // Create immutable spin record
  const record: Phase2ValidationSpinRecord = Object.freeze({
    validationRunId: run.validationRunId,
    spinNumber,
    spinIndex: targetSpinIndex,
    actualNumber: normActual,
    actualDozen,
    settledAt: Date.now(),

    v1: {
      cycleId: pendingSnapshot.v1Cycle.cycleId,
      configHash: run.v1ConfigHash,
      exactTop18: pendingSnapshot.v1Cycle.exactTop18,
      actualPreSpinRank: v1PreSpinRank,
      evaluation: v1Eval,
    },

    v2Phase1: {
      cycleId: pendingSnapshot.v2p1Cycle.cycleId,
      configHash: run.v2Phase1ConfigHash,
      exactTop18: pendingSnapshot.v2p1Cycle.exactTop18,
      actualPreSpinRank: v2p1PreSpinRank,
      evaluation: v2p1Eval,
      signalQualityLabel: pendingSnapshot.v2p1Cycle.signalQuality?.label || 'MEDIUM',
    },

    v2Phase2: {
      cycleId: pendingSnapshot.v2p2Cycle.cycleId,
      configHash: run.v2Phase2ConfigHash,
      exactTop18: pendingSnapshot.v2p2Cycle.exactTop18,
      fullRanking: pendingSnapshot.v2p2Cycle.fullRanking.map((r) => ({
        number: r.number,
        rank: r.rank,
        score: r.totalScore,
      })),
      actualPreSpinRank: v2p2PreSpinRank,
      actualPreSpinScore: v2p2PreSpinScore,
      evaluation: v2p2Eval,
      signalQuality: pendingSnapshot.v2p2Cycle.signalQuality,
      regime: pendingSnapshot.v2p2Cycle.regime.state,
      turnover,
    },

    twoDozen: {
      predictionId: twoDozenCycle.predictionId,
      configHash: run.twoDozenConfigHash,
      selectedDozens: twoDozenCycle.selectedDozens,
      selectedPair: twoDozenCycle.selectedPair,
      excludedDozen: twoDozenCycle.excludedDozen,
      actualDozenRank,
      evaluation: twoDozenEval,
      isZero,
      dozenScores: {
        D1: twoDozenCycle.dozens.D1.score,
        D2: twoDozenCycle.dozens.D2.score,
        D3: twoDozenCycle.dozens.D3.score,
      },
      signalQuality: twoDozenCycle.signalQuality,
    },
  });

  const updatedRecords = [...run.records, record];
  const newTotalSpins = spinNumber;

  // ── UPDATE TOP18 STATS ──
  const v1Hits = run.top18.v1.hits + (v1IsHit ? 1 : 0);
  const v1Misses = run.top18.v1.misses + (v1IsHit ? 0 : 1);
  const v1HitRate = Math.round((v1Hits / newTotalSpins) * 10000) / 100;
  const v1DiffPp = Math.round((v1HitRate - RAW_TOP18_COVERAGE_REFERENCE) * 100) / 100;

  const v2p1Hits = run.top18.v2p1.hits + (v2p1IsHit ? 1 : 0);
  const v2p1Misses = run.top18.v2p1.misses + (v2p1IsHit ? 0 : 1);
  const v2p1HitRate = Math.round((v2p1Hits / newTotalSpins) * 10000) / 100;
  const v2p1DiffPp = Math.round((v2p1HitRate - RAW_TOP18_COVERAGE_REFERENCE) * 100) / 100;

  const v2p2Hits = run.top18.v2p2.hits + (v2p2IsHit ? 1 : 0);
  const v2p2Misses = run.top18.v2p2.misses + (v2p2IsHit ? 0 : 1);
  const v2p2HitRate = Math.round((v2p2Hits / newTotalSpins) * 10000) / 100;
  const v2p2DiffPp = Math.round((v2p2HitRate - RAW_TOP18_COVERAGE_REFERENCE) * 100) / 100;

  // Top18 Streaks
  function nextStreak(curr: { currentHit: number; currentMiss: number; maxHit: number; maxMiss: number }, hit: boolean) {
    const cHit = hit ? curr.currentHit + 1 : 0;
    const cMiss = hit ? 0 : curr.currentMiss + 1;
    return {
      currentHit: cHit,
      currentMiss: cMiss,
      maxHit: Math.max(curr.maxHit, cHit),
      maxMiss: Math.max(curr.maxMiss, cMiss),
    };
  }

  const v1Streaks = nextStreak(run.top18.streaks.v1, v1IsHit);
  const v2p1Streaks = nextStreak(run.top18.streaks.v2p1, v2p1IsHit);
  const v2p2Streaks = nextStreak(run.top18.streaks.v2p2, v2p2IsHit);

  // Top18 3-Way Agreement Matrix
  const aggr = { ...run.top18.agreementMatrix };
  if (v1IsHit && v2p1IsHit && v2p2IsHit) aggr.allThreeHit++;
  else if (!v1IsHit && !v2p1IsHit && !v2p2IsHit) aggr.allThreeMiss++;
  else if (v1IsHit && !v2p1IsHit && !v2p2IsHit) aggr.v1Only++;
  else if (!v1IsHit && v2p1IsHit && !v2p2IsHit) aggr.v2p1Only++;
  else if (!v1IsHit && !v2p1IsHit && v2p2IsHit) aggr.v2p2Only++;

  if (v1IsHit && v2p1IsHit) aggr.v1_v2p1_hit++;
  if (v1IsHit && v2p2IsHit) aggr.v1_v2p2_hit++;
  if (v2p1IsHit && v2p2IsHit) aggr.v2p1_v2p2_hit++;

  // Top18 V2 Phase-2 Signal Quality breakdown
  const v2p2SqLabel = pendingSnapshot.v2p2Cycle.signalQuality.label.toLowerCase() as
    | 'strong'
    | 'medium'
    | 'weak'
    | 'noSignal';
  const sqKeyMap: Record<string, 'strong' | 'medium' | 'weak' | 'noSignal'> = {
    strong: 'strong',
    medium: 'medium',
    weak: 'weak',
    no_signal: 'noSignal',
    nosignal: 'noSignal',
  };
  const mappedSqKey = sqKeyMap[v2p2SqLabel] || 'noSignal';
  const v2p2Sq = { ...run.top18.v2p2SignalQualityBreakdown };
  v2p2Sq[mappedSqKey].total++;
  if (v2p2IsHit) v2p2Sq[mappedSqKey].hits++;
  v2p2Sq[mappedSqKey].hitRate =
    Math.round((v2p2Sq[mappedSqKey].hits / v2p2Sq[mappedSqKey].total) * 1000) / 10;

  // ── UPDATE TWO-DOZEN STATS ──
  const tdHits = run.twoDozen.hits + (twoDozenIsHit ? 1 : 0);
  const tdMisses = run.twoDozen.misses + (twoDozenIsHit ? 0 : 1);
  const tdHitRate = Math.round((tdHits / newTotalSpins) * 10000) / 100;
  const tdDiffPp = Math.round((tdHitRate - RAW_TWO_DOZEN_COVERAGE_REFERENCE) * 100) / 100;

  const tdZeroCount = run.twoDozen.zeroCount + (isZero ? 1 : 0);
  const tdZeroRate = Math.round((tdZeroCount / newTotalSpins) * 10000) / 100;

  const tdStreaks = nextStreak(run.twoDozen.streaks, twoDozenIsHit);

  // Pair performance
  const tdPairs = { ...run.twoDozen.pairs };
  const pair = twoDozenCycle.selectedPair;
  tdPairs[pair].n++;
  if (twoDozenIsHit) tdPairs[pair].hits++;
  else tdPairs[pair].misses++;
  tdPairs[pair].hitRate = Math.round((tdPairs[pair].hits / tdPairs[pair].n) * 1000) / 10;

  // Actual dozen ranking breakdown
  const tdRankings = { ...run.twoDozen.actualDozenRankings };
  if (isZero) tdRankings.zero.count++;
  else if (actualDozenRank === 1) tdRankings.rank1.count++;
  else if (actualDozenRank === 2) tdRankings.rank2.count++;
  else if (actualDozenRank === 3) tdRankings.rank3.count++;

  tdRankings.rank1.rate = Math.round((tdRankings.rank1.count / newTotalSpins) * 1000) / 10;
  tdRankings.rank2.rate = Math.round((tdRankings.rank2.count / newTotalSpins) * 1000) / 10;
  tdRankings.rank3.rate = Math.round((tdRankings.rank3.count / newTotalSpins) * 1000) / 10;
  tdRankings.zero.rate = Math.round((tdRankings.zero.count / newTotalSpins) * 1000) / 10;

  // Excluded dozen diagnostics
  const tdExcluded = { ...run.twoDozen.excludedDiagnostics };
  tdExcluded[twoDozenCycle.excludedDozen].excludedCount++;
  if (!twoDozenIsHit && !isZero && actualDozen === twoDozenCycle.excludedDozen) {
    tdExcluded[twoDozenCycle.excludedDozen].missPushedToThisDozen++;
  }

  // Dozen Signal quality breakdown
  const tdSqLabelKey = sqKeyMap[twoDozenCycle.signalQuality.label.toLowerCase()] || 'noSignal';
  const tdSq = { ...run.twoDozen.signalQualityBreakdown };
  tdSq[tdSqLabelKey].total++;
  if (twoDozenIsHit) tdSq[tdSqLabelKey].hits++;
  tdSq[tdSqLabelKey].hitRate = Math.round((tdSq[tdSqLabelKey].hits / tdSq[tdSqLabelKey].total) * 1000) / 10;

  // ── CHECKPOINTS AT 25, 50, 100, 200 ──
  const updatedCheckpoints = [...run.checkpoints];
  if ([25, 50, 100, 200].includes(newTotalSpins as any)) {
    const cp: Phase2ValidationCheckpoint = {
      milestone: newTotalSpins as any,
      reachedAt: Date.now(),
      totalSpins: newTotalSpins,
      top18: {
        v1: { hits: v1Hits, misses: v1Misses, hitRate: v1HitRate, diffPp: v1DiffPp },
        v2p1: { hits: v2p1Hits, misses: v2p1Misses, hitRate: v2p1HitRate, diffPp: v2p1DiffPp },
        v2p2: { hits: v2p2Hits, misses: v2p2Misses, hitRate: v2p2HitRate, diffPp: v2p2DiffPp },
        baselineReference: RAW_TOP18_COVERAGE_REFERENCE,
      },
      twoDozen: {
        hits: tdHits,
        misses: tdMisses,
        hitRate: tdHitRate,
        diffPp: tdDiffPp,
        baselineReference: RAW_TWO_DOZEN_COVERAGE_REFERENCE,
        zeroCount: tdZeroCount,
        zeroRate: tdZeroRate,
        pairBreakdown: tdPairs,
      },
    };
    updatedCheckpoints.push(cp);
  }

  return {
    ...run,
    totalSpins: newTotalSpins,
    top18: {
      v1: { hits: v1Hits, misses: v1Misses, hitRate: v1HitRate, diffPp: v1DiffPp },
      v2p1: { hits: v2p1Hits, misses: v2p1Misses, hitRate: v2p1HitRate, diffPp: v2p1DiffPp },
      v2p2: { hits: v2p2Hits, misses: v2p2Misses, hitRate: v2p2HitRate, diffPp: v2p2DiffPp },
      streaks: { v1: v1Streaks, v2p1: v2p1Streaks, v2p2: v2p2Streaks },
      agreementMatrix: aggr,
      v2p2SignalQualityBreakdown: v2p2Sq,
    },
    twoDozen: {
      hits: tdHits,
      misses: tdMisses,
      hitRate: tdHitRate,
      diffPp: tdDiffPp,
      zeroCount: tdZeroCount,
      zeroRate: tdZeroRate,
      streaks: tdStreaks,
      pairs: tdPairs,
      actualDozenRankings: tdRankings,
      excludedDiagnostics: tdExcluded,
      signalQualityBreakdown: tdSq,
    },
    checkpoints: updatedCheckpoints,
    pendingPreSpinSnapshot: null,
    records: updatedRecords,
  };
}

/**
 * Loads Phase 2 blind validation run from localStorage.
 */
export function loadPhase2ValidationRun(): Phase2BlindValidationRun | null {
  try {
    const raw = localStorage.getItem(PHASE2_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Persists Phase 2 blind validation run to localStorage.
 */
export function savePhase2ValidationRun(run: Phase2BlindValidationRun | null): void {
  try {
    if (!run) {
      localStorage.removeItem(PHASE2_STORAGE_KEY);
    } else {
      localStorage.setItem(PHASE2_STORAGE_KEY, JSON.stringify(run));
    }
  } catch (e) {
    console.error('Failed to save Phase 2 validation run to localStorage:', e);
  }
}

/**
 * Exports Phase 2 validation run as JSON.
 */
export function exportPhase2ValidationAsJson(run: Phase2BlindValidationRun): string {
  return JSON.stringify(run, null, 2);
}

/**
 * Exports Phase 2 validation run as CSV.
 */
export function exportPhase2ValidationAsCsv(run: Phase2BlindValidationRun): string {
  const headers = [
    'spinNumber',
    'spinIndex',
    'actualNumber',
    'settledAt',
    'v1Hit',
    'v1PreSpinRank',
    'v2p1Hit',
    'v2p1PreSpinRank',
    'v2p2Hit',
    'v2p2PreSpinRank',
    'v2p2Score',
    'v2p2SignalQuality',
    'v2p2Regime',
    'twoDozenHit',
    'selectedPair',
    'excludedDozen',
    'actualDozen',
    'isZero',
    'twoDozenSignalQuality',
  ];

  const rows = run.records.map((r) => [
    r.spinNumber,
    r.spinIndex,
    r.actualNumber,
    new Date(r.settledAt).toISOString(),
    r.v1.evaluation === 'HIT' ? 1 : 0,
    r.v1.actualPreSpinRank,
    r.v2Phase1.evaluation === 'HIT' ? 1 : 0,
    r.v2Phase1.actualPreSpinRank,
    r.v2Phase2.evaluation === 'HIT' ? 1 : 0,
    r.v2Phase2.actualPreSpinRank,
    r.v2Phase2.actualPreSpinScore,
    r.v2Phase2.signalQuality.label,
    r.v2Phase2.regime,
    r.twoDozen.evaluation === 'HIT' ? 1 : 0,
    r.twoDozen.selectedPair,
    r.twoDozen.excludedDozen,
    r.actualDozen || 'ZERO',
    r.twoDozen.isZero ? 1 : 0,
    r.twoDozen.signalQuality.label,
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

/**
 * Exports Two-Dozen validation as dedicated CSV.
 */
export function exportTwoDozenValidationAsCsv(run: Phase2BlindValidationRun): string {
  const headers = [
    'spinNumber',
    'actualNumber',
    'actualDozen',
    'D1Score',
    'D2Score',
    'D3Score',
    'selectedDozens',
    'excludedDozen',
    'signalQuality',
    'result',
    'rawReference',
  ];

  const rows = run.records.map((r) => [
    r.spinNumber,
    r.actualNumber,
    r.actualDozen || '0',
    r.twoDozen.dozenScores.D1,
    r.twoDozen.dozenScores.D2,
    r.twoDozen.dozenScores.D3,
    `"${r.twoDozen.selectedDozens.join(';')}"`,
    r.twoDozen.excludedDozen,
    r.twoDozen.signalQuality.label,
    r.twoDozen.evaluation,
    RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}
