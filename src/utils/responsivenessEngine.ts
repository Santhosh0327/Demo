/**
 * responsivenessEngine.ts
 *
 * Audit & Responsiveness Engine for Prediction Recalculation & Candidate Dynamics.
 * Implements:
 *   1. Rank Movement Analysis (Entered, Exited, Unchanged, Rank Up, Rank Down per pocket)
 *   2. Candidate Turnover Rate & Set Retention Rate
 *   3. Boundary Candidates Analysis (Ranks 15–22 scores & deltas)
 *   4. Multi-Set Movement Tracking (Set A, Set B, Set C, 2/3 & 3/3 Consensus)
 *   5. Stale Output Warning Detection (Diagnostic warning when engine state fails to move with history)
 *   6. Miss-Streak Turnover Observational Analytics (Purely observational, NO candidate manipulation)
 *   7. Strategy Lab Chronological Walk-Forward Simulation (Legacy Engine vs Family-Normalized Engine)
 */

import { WheelType, SpinItem, CandidateSnapshotRecord, ConsolidatedEvaluationRecord } from '../types/roulette';
import { normalizePocket } from './candidateDiff';
import { getAllWheelNumbers, getPocketColor } from './rouletteRules';
import { computeAllCandidateMethods } from './candidateEngineLab';
import { buildTheoryUnion } from './theoryUnion';
import { runV2PatternEngine, V2PatternEngineOutput } from './patternEngineV2';
import { generateCandidatePrediction } from './candidateEngine';

export interface PocketRankMovement {
  pocket: string;
  oldRank: number | null;
  newRank: number;
  rankDelta: number; // positive = moved up in rank, negative = moved down
  oldScore: number;
  newScore: number;
  scoreDelta: number;
  status: 'ENTERED' | 'EXITED' | 'RANK_UP' | 'RANK_DOWN' | 'UNCHANGED';
  familyScores?: Record<string, number>;
}

export interface SetMovementStats {
  added: string[];
  removed: string[];
  unchanged: string[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
  turnoverRate: number; // 0..100%
  retentionRate: number; // 0..100%
}

export interface EngineResponsivenessDiagnostics {
  calculationVersion: number;
  historyCutoff: number;
  spinNumber: string | null;
  candidateSetSize: number;

  // Main Candidate Set Dynamics
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
  turnoverRate: number;
  retentionRate: number;
  rankMoversCount: number;

  // Entered / Exited Lists
  enteredPockets: string[];
  exitedPockets: string[];

  // Boundary Candidates (Ranks 15-22)
  boundaryCandidates: PocketRankMovement[];

  // Multi-Set Movements (Set A, Set B, Set C, 2/3, 3/3)
  setMovements: {
    setA: SetMovementStats;
    setB: SetMovementStats;
    setC: SetMovementStats;
    consensus2of3: SetMovementStats;
    consensus3of3: SetMovementStats;
  };

  // Integrity Check for Suspicious Static Output
  isStaleWarning: boolean;
  staleStatusText: string;

  // Observational Miss Streak Correlation
  missStreakObservation?: {
    currentMissStreak: number;
    avgTurnoverAfter1Miss: number;
    avgTurnoverAfter2Misses: number;
    avgTurnoverAfter3Misses: number;
  };
}

export interface WalkForwardEngineComparisonResult {
  evaluatedSpinsCount: number;
  legacyEngine: {
    hits: number;
    misses: number;
    observedHitRate: number; // 0..1
    avgCandidateSetSize: number;
    avgTurnoverRate: number; // 0..100%
    avgRetentionRate: number; // 0..100%
  };
  familyNormalizedEngine: {
    hits: number;
    misses: number;
    observedHitRate: number; // 0..1
    avgCandidateSetSize: number;
    avgTurnoverRate: number; // 0..100%
    avgRetentionRate: number; // 0..100%
  };
  sampleSpinCutoffRange: { start: number; end: number };
}

/**
 * Calculates Candidate Turnover Rate (%) and Set Retention Rate (%)
 */
export function calculateSetMovementStats(
  prevSet: string[] | null | undefined,
  currSet: string[]
): SetMovementStats {
  const normCurr = currSet.map(normalizePocket).filter(Boolean);
  if (!prevSet || prevSet.length === 0) {
    return {
      added: [],
      removed: [],
      unchanged: normCurr,
      addedCount: 0,
      removedCount: 0,
      unchangedCount: normCurr.length,
      turnoverRate: 0,
      retentionRate: 100,
    };
  }

  const normPrev = prevSet.map(normalizePocket).filter(Boolean);
  const prevObj = new Set(normPrev);
  const currObj = new Set(normCurr);

  const added = normCurr.filter((p) => !prevObj.has(p));
  const removed = normPrev.filter((p) => !currObj.has(p));
  const unchanged = normCurr.filter((p) => prevObj.has(p));

  const setSize = normPrev.length || 1;
  const turnoverRate = (added.length / setSize) * 100;
  const retentionRate = (unchanged.length / setSize) * 100;

  return {
    added,
    removed,
    unchanged,
    addedCount: added.length,
    removedCount: removed.length,
    unchangedCount: unchanged.length,
    turnoverRate,
    retentionRate,
  };
}

/**
 * Calculates Rank Movement Analysis across all pockets
 */
export function computeRankMovementAnalysis(
  prevSnapshot: CandidateSnapshotRecord | null | undefined,
  currSnapshot: CandidateSnapshotRecord
): PocketRankMovement[] {
  const prevPockets = prevSnapshot?.v2PatternOutput?.allPocketsSorted || [];
  const currPockets = currSnapshot?.v2PatternOutput?.allPocketsSorted || [];

  const prevRankMap = new Map<string, { rank: number; score: number }>();
  prevPockets.forEach((p, idx) => {
    prevRankMap.set(normalizePocket(p.pocket), { rank: idx + 1, score: p.ensembleScore });
  });

  const prevTopSet = new Set((prevSnapshot?.targetNumbers || []).map(normalizePocket));
  const currTopSet = new Set((currSnapshot.targetNumbers || []).map(normalizePocket));

  return currPockets.map((p, idx) => {
    const norm = normalizePocket(p.pocket);
    const newRank = idx + 1;
    const newScore = p.ensembleScore;

    const prevData = prevRankMap.get(norm);
    const oldRank = prevData ? prevData.rank : null;
    const oldScore = prevData ? prevData.score : 0;

    const rankDelta = oldRank !== null ? oldRank - newRank : 0;
    const scoreDelta = oldScore !== 0 ? newScore - oldScore : 0;

    const inPrev = prevTopSet.has(norm);
    const inCurr = currTopSet.has(norm);

    let status: PocketRankMovement['status'] = 'UNCHANGED';
    if (!inPrev && inCurr) {
      status = 'ENTERED';
    } else if (inPrev && !inCurr) {
      status = 'EXITED';
    } else if (rankDelta > 0) {
      status = 'RANK_UP';
    } else if (rankDelta < 0) {
      status = 'RANK_DOWN';
    }

    return {
      pocket: norm,
      oldRank,
      newRank,
      rankDelta,
      oldScore,
      newScore,
      scoreDelta,
      status,
      familyScores: p.familyScores,
    };
  });
}

/**
 * Computes Boundary Candidate Analysis (Ranks 15–22)
 */
export function computeBoundaryCandidateAnalysis(
  rankMovements: PocketRankMovement[]
): PocketRankMovement[] {
  return rankMovements.filter((m) => m.newRank >= 15 && m.newRank <= 22);
}

/**
 * Detects Suspicious Static Output Integrity Warning
 */
export function checkSuspiciousStaticOutput(
  snapshotsHistory: CandidateSnapshotRecord[]
): { isStale: boolean; statusText: string } {
  if (snapshotsHistory.length < 4) {
    return { isStale: false, statusText: 'RESPONSIVENESS CHECK: HISTORY BUILDING (HEALTHY)' };
  }

  const recent3 = snapshotsHistory.slice(-4);
  let staticCount = 0;

  for (let i = 1; i < recent3.length; i++) {
    const prev = recent3[i - 1];
    const curr = recent3[i];

    if (prev.spinCutoffIndex !== curr.spinCutoffIndex) {
      const prevSet = (prev.targetNumbers || []).map(normalizePocket).sort().join(',');
      const currSet = (curr.targetNumbers || []).map(normalizePocket).sort().join(',');
      if (prevSet === currSet) {
        staticCount++;
      }
    }
  }

  if (staticCount >= 3) {
    return {
      isStale: true,
      statusText: 'PREDICTION RESPONSIVENESS CHECK: History changed: YES | Candidates unchanged for 3+ spins — ENGINE STATE MAY BE STALE',
    };
  }

  return { isStale: false, statusText: 'RESPONSIVENESS CHECK: DYNAMIC RECALCULATION ACTIVE (HEALTHY)' };
}

/**
 * Computes Miss-Streak Candidate Turnover Observational Analytics
 */
export function computeMissStreakTurnoverAnalytics(
  evaluations: ConsolidatedEvaluationRecord[],
  snapshots: CandidateSnapshotRecord[]
): {
  currentMissStreak: number;
  avgTurnoverAfter1Miss: number;
  avgTurnoverAfter2Misses: number;
  avgTurnoverAfter3Misses: number;
} {
  const miss1Turnovers: number[] = [];
  const miss2Turnovers: number[] = [];
  const miss3Turnovers: number[] = [];

  const snapMap = new Map<number, CandidateSnapshotRecord>();
  snapshots.forEach((s) => snapMap.set(s.spinCutoffIndex, s));

  for (let i = 1; i < evaluations.length; i++) {
    const prevEval = evaluations[i - 1];
    const currCutoff = evaluations[i].snapshotCutoff;

    if (currCutoff !== undefined) {
      const prevSnap = snapMap.get(currCutoff - 1);
      const currSnap = snapMap.get(currCutoff);

      if (prevSnap && currSnap) {
        const stats = calculateSetMovementStats(prevSnap.targetNumbers, currSnap.targetNumbers);
        const streak = prevEval.currentMissStreak ?? 0;
        if (streak === 1) miss1Turnovers.push(stats.turnoverRate);
        if (streak === 2) miss2Turnovers.push(stats.turnoverRate);
        if (streak >= 3) miss3Turnovers.push(stats.turnoverRate);
      }
    }
  }

  const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const latestEval = evaluations.length > 0 ? evaluations[evaluations.length - 1] : null;

  return {
    currentMissStreak: latestEval?.currentMissStreak ?? 0,
    avgTurnoverAfter1Miss: avg(miss1Turnovers),
    avgTurnoverAfter2Misses: avg(miss2Turnovers),
    avgTurnoverAfter3Misses: avg(miss3Turnovers),
  };
}

/**
 * Builds Full Engine Responsiveness Diagnostics for a Snapshot
 */
export function computeEngineResponsivenessDiagnostics(
  snapshotsHistory: CandidateSnapshotRecord[],
  evaluationsHistory: ConsolidatedEvaluationRecord[],
  latestSpinNumber: string | null = null
): EngineResponsivenessDiagnostics | null {
  if (!snapshotsHistory || snapshotsHistory.length === 0) return null;

  const currSnapshot = snapshotsHistory[snapshotsHistory.length - 1];
  const prevSnapshot = snapshotsHistory.length > 1 ? snapshotsHistory[snapshotsHistory.length - 2] : null;

  const currTop18 = currSnapshot.targetNumbers || [];
  const prevTop18 = prevSnapshot?.targetNumbers || [];

  const mainStats = calculateSetMovementStats(prevTop18, currTop18);
  const rankMovements = computeRankMovementAnalysis(prevSnapshot, currSnapshot);
  const boundaryCandidates = computeBoundaryCandidateAnalysis(rankMovements);

  const prevV2 = prevSnapshot?.v2PatternOutput;
  const currV2 = currSnapshot.v2PatternOutput;

  const setMovements = {
    setA: calculateSetMovementStats(prevV2?.setA, currV2?.setA || []),
    setB: calculateSetMovementStats(prevV2?.setB, currV2?.setB || []),
    setC: calculateSetMovementStats(prevV2?.setC, currV2?.setC || []),
    consensus2of3: calculateSetMovementStats(prevV2?.consensus2of3, currV2?.consensus2of3 || []),
    consensus3of3: calculateSetMovementStats(prevV2?.consensus3of3, currV2?.consensus3of3 || []),
  };

  const staleCheck = checkSuspiciousStaticOutput(snapshotsHistory);
  const missStreakObs = computeMissStreakTurnoverAnalytics(evaluationsHistory, snapshotsHistory);

  const rankMoversCount = rankMovements.filter((m) => m.rankDelta !== 0).length;

  return {
    calculationVersion: currSnapshot.version,
    historyCutoff: currSnapshot.spinCutoffIndex,
    spinNumber: latestSpinNumber,
    candidateSetSize: currTop18.length,

    addedCount: mainStats.addedCount,
    removedCount: mainStats.removedCount,
    unchangedCount: mainStats.unchangedCount,
    turnoverRate: mainStats.turnoverRate,
    retentionRate: mainStats.retentionRate,
    rankMoversCount,

    enteredPockets: mainStats.added,
    exitedPockets: mainStats.removed,

    boundaryCandidates,
    setMovements,

    isStaleWarning: staleCheck.isStale,
    staleStatusText: staleCheck.statusText,

    missStreakObservation: missStreakObs,
  };
}

/**
 * Strategy Lab: Chronological Walk-Forward Simulation
 * Compares Legacy Engine vs Family-Normalized Engine on identical spin history cutoffs.
 */
export function runEngineWalkForwardComparison(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  minHistoryRequired: number = 10
): WalkForwardEngineComparisonResult {
  if (!spins || spins.length < minHistoryRequired + 5) {
    return {
      evaluatedSpinsCount: 0,
      legacyEngine: { hits: 0, misses: 0, observedHitRate: 0, avgCandidateSetSize: 18, avgTurnoverRate: 0, avgRetentionRate: 100 },
      familyNormalizedEngine: { hits: 0, misses: 0, observedHitRate: 0, avgCandidateSetSize: 18, avgTurnoverRate: 0, avgRetentionRate: 100 },
      sampleSpinCutoffRange: { start: 0, end: 0 },
    };
  }

  let legacyHits = 0;
  let legacyMisses = 0;
  let familyHits = 0;
  let familyMisses = 0;

  const legacyTurnovers: number[] = [];
  const familyTurnovers: number[] = [];

  let prevLegacyPockets: string[] = [];
  let prevFamilyPockets: string[] = [];

  const startIdx = minHistoryRequired;
  const endIdx = spins.length;

  for (let i = startIdx; i < endIdx; i++) {
    const historicalSpins = spins.slice(0, i);
    const targetSpin = normalizePocket(spins[i].number);

    // 1. Generate Legacy Engine Candidate Prediction
    const legacyPred = generateCandidatePrediction(historicalSpins, wheelType);
    const legacyPockets = (legacyPred?.candidateNumbers || []).map(normalizePocket);

    if (legacyPockets.length > 0) {
      if (legacyPockets.includes(targetSpin)) legacyHits++;
      else legacyMisses++;

      if (prevLegacyPockets.length > 0) {
        const stats = calculateSetMovementStats(prevLegacyPockets, legacyPockets);
        legacyTurnovers.push(stats.turnoverRate);
      }
      prevLegacyPockets = legacyPockets;
    }

    // 2. Generate Family-Normalized Engine Candidate Snapshot
    const allMethods = computeAllCandidateMethods(historicalSpins, wheelType);
    const v2Out = runV2PatternEngine(historicalSpins, wheelType, allMethods, i + 1);
    const familyPockets = (v2Out.setA.length >= 18 ? v2Out.setA : v2Out.allPocketsSorted.slice(0, 18).map((p) => p.pocket)).map(normalizePocket);

    if (familyPockets.length > 0) {
      if (familyPockets.includes(targetSpin)) familyHits++;
      else familyMisses++;

      if (prevFamilyPockets.length > 0) {
        const stats = calculateSetMovementStats(prevFamilyPockets, familyPockets);
        familyTurnovers.push(stats.turnoverRate);
      }
      prevFamilyPockets = familyPockets;
    }
  }

  const evaluatedCount = endIdx - startIdx;
  const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

  const legTurn = avg(legacyTurnovers);
  const famTurn = avg(familyTurnovers);

  return {
    evaluatedSpinsCount: evaluatedCount,
    legacyEngine: {
      hits: legacyHits,
      misses: legacyMisses,
      observedHitRate: evaluatedCount > 0 ? legacyHits / evaluatedCount : 0,
      avgCandidateSetSize: 18,
      avgTurnoverRate: legTurn,
      avgRetentionRate: 100 - legTurn,
    },
    familyNormalizedEngine: {
      hits: familyHits,
      misses: familyMisses,
      observedHitRate: evaluatedCount > 0 ? familyHits / evaluatedCount : 0,
      avgCandidateSetSize: 18,
      avgTurnoverRate: famTurn,
      avgRetentionRate: 100 - famTurn,
    },
    sampleSpinCutoffRange: { start: startIdx + 1, end: endIdx },
  };
}
