import { SpinItem, WheelType } from '../../types/roulette';
import { DEFAULT_WEIGHTS } from '../../utils/candidateEngine';
import {
  computeCanonicalPredictionCycle,
  settleCanonicalPredictionCycle,
} from '../../utils/canonicalEngine';
import { normalizePocket } from '../../utils/candidateDiff';
import {
  computeV2PredictionCycle,
  settleV2PredictionCycle,
} from './ResearchEngineV2';
import {
  ReplaySpinRecord,
  ResearchReplayResult,
  V2PredictionCycle,
} from './v2Types';

/**
 * Executes a strict chronological walk-forward Research Replay on historical spins.
 * Guarantees zero future data leakage.
 */
export function runResearchReplay(
  fullSpinHistory: SpinItem[],
  startIndex: number = 252, // history count before 1st test spin
  wheelType: WheelType = 'European',
  sessionId: string = 'replay_session'
): ResearchReplayResult {
  const perSpinRecords: ReplaySpinRecord[] = [];

  let v1Hits = 0;
  let v1Misses = 0;
  let v2Hits = 0;
  let v2Misses = 0;

  const sqBreakdown = {
    strong: { hits: 0, total: 0, hitRate: 0 },
    medium: { hits: 0, total: 0, hitRate: 0 },
    weak: { hits: 0, total: 0, hitRate: 0 },
    noSignal: { hits: 0, total: 0, hitRate: 0 },
  };

  const contingencyMatrix = {
    bothHit: 0,
    v1OnlyHit: 0,
    v2OnlyHit: 0,
    bothMiss: 0,
  };

  const familyActiveCounts: Record<string, number> = {
    familyA_frequency: 0,
    familyB_recency: 0,
    familyC_transition: 0,
    familyD_markov: 0,
    familyE_wheelGeometry: 0,
    familyF_sectorTransition: 0,
    familyG_candidateDynamics: 0,
  };

  let totalEffectiveFamilies = 0;
  let totalTurnoverPct = 0;

  const missRankDist = {
    boundaryMiss: 0, // 19..21
    nearMiss: 0,     // 22..24
    midMiss: 0,      // 25..30
    deepMiss: 0,     // 31..37
  };

  let prevV2Cycle: V2PredictionCycle | null = null;
  let testSpinCounter = 1;

  // Process spins sequentially from startIndex to full length
  for (let cut = startIndex; cut < fullSpinHistory.length; cut++) {
    // 1. Expose history strictly up to cut (T-1)
    const historyBeforeSpin = fullSpinHistory.slice(0, cut);
    const actualSpin = fullSpinHistory[cut];
    const normActual = normalizePocket(actualSpin.number);
    const targetSpinIndex = cut + 1;

    // 2. Compute V1 prediction
    const v1Cycle = computeCanonicalPredictionCycle(
      sessionId,
      historyBeforeSpin,
      wheelType,
      DEFAULT_WEIGHTS
    );

    // 3. Compute V2 prediction
    const v2Cycle = computeV2PredictionCycle(
      sessionId,
      historyBeforeSpin,
      wheelType,
      undefined,
      prevV2Cycle
    );

    // 4. Settle V1 prediction against actual result T
    const settledV1 = settleCanonicalPredictionCycle(
      v1Cycle,
      actualSpin,
      targetSpinIndex,
      historyBeforeSpin
    );

    // 5. Settle V2 prediction against actual result T
    const settledV2 = settleV2PredictionCycle(
      v2Cycle,
      actualSpin,
      targetSpinIndex,
      historyBeforeSpin
    );

    prevV2Cycle = settledV2;

    // Evaluate V1 & V2 outcomes
    const v1IsHit = settledV1.evaluation === 'HIT';
    const v2IsHit = settledV2.exactTop18.includes(normActual);

    if (v1IsHit) v1Hits++;
    else v1Misses++;

    if (v2IsHit) v2Hits++;
    else v2Misses++;

    // Contingency matrix
    if (v1IsHit && v2IsHit) contingencyMatrix.bothHit++;
    else if (v1IsHit && !v2IsHit) contingencyMatrix.v1OnlyHit++;
    else if (!v1IsHit && v2IsHit) contingencyMatrix.v2OnlyHit++;
    else contingencyMatrix.bothMiss++;

    // Signal Quality breakdown
    const sqLabel = settledV2.signalQuality.label;
    if (sqLabel === 'STRONG') {
      sqBreakdown.strong.total++;
      if (v2IsHit) sqBreakdown.strong.hits++;
    } else if (sqLabel === 'MEDIUM') {
      sqBreakdown.medium.total++;
      if (v2IsHit) sqBreakdown.medium.hits++;
    } else if (sqLabel === 'WEAK') {
      sqBreakdown.weak.total++;
      if (v2IsHit) sqBreakdown.weak.hits++;
    } else {
      sqBreakdown.noSignal.total++;
      if (v2IsHit) sqBreakdown.noSignal.hits++;
    }

    // Family activation metrics
    Object.entries(settledV2.familyDiagnostics).forEach(([famKey, diag]) => {
      if (diag.activationState === 'ACTIVE') {
        familyActiveCounts[famKey] = (familyActiveCounts[famKey] || 0) + 1;
      }
    });

    totalEffectiveFamilies += settledV2.effectiveIndependentFamilies;
    totalTurnoverPct += settledV2.top18Turnover.turnoverPercentage;

    // Miss rank distribution for V2
    if (!v2IsHit) {
      const foundItem = settledV2.fullRanking.find((r) => normalizePocket(r.number) === normActual);
      const v2Rank = foundItem ? foundItem.rank : 99;
      if (v2Rank >= 19 && v2Rank <= 21) missRankDist.boundaryMiss++;
      else if (v2Rank >= 22 && v2Rank <= 24) missRankDist.nearMiss++;
      else if (v2Rank >= 25 && v2Rank <= 30) missRankDist.midMiss++;
      else missRankDist.deepMiss++;
    }

    // Per-spin ranking for V1 and V2
    const v1RankItem = v1Cycle.fullRanking0to36.find((r) => normalizePocket(r.number) === normActual);
    const v2RankItem = settledV2.fullRanking.find((r) => normalizePocket(r.number) === normActual);

    perSpinRecords.push({
      testSpinNumber: testSpinCounter++,
      targetSpinIndex,
      actualResult: normActual,
      v1Top18: [...v1Cycle.exactTop18],
      v1Rank: v1RankItem ? v1RankItem.rank : 99,
      v1Hit: v1IsHit,
      v2Top18: [...settledV2.exactTop18],
      v2Rank: v2RankItem ? v2RankItem.rank : 99,
      v2Hit: v2IsHit,
      v2SignalQuality: sqLabel,
      v2SignalQualityScore: settledV2.signalQuality.score,
      v2Regime: settledV2.regime.state,
      v2FamilyAgreement: settledV2.signalQuality.familyAgreement,
      v2IsNoSignal: settledV2.isNoSignal,
    });
  }

  const totalTestSpins = perSpinRecords.length;

  // Calculate hit rates
  const v1HitRate = totalTestSpins > 0 ? Math.round((v1Hits / totalTestSpins) * 1000) / 10 : 0;
  const v2HitRate = totalTestSpins > 0 ? Math.round((v2Hits / totalTestSpins) * 1000) / 10 : 0;

  sqBreakdown.strong.hitRate =
    sqBreakdown.strong.total > 0
      ? Math.round((sqBreakdown.strong.hits / sqBreakdown.strong.total) * 1000) / 10
      : 0;
  sqBreakdown.medium.hitRate =
    sqBreakdown.medium.total > 0
      ? Math.round((sqBreakdown.medium.hits / sqBreakdown.medium.total) * 1000) / 10
      : 0;
  sqBreakdown.weak.hitRate =
    sqBreakdown.weak.total > 0
      ? Math.round((sqBreakdown.weak.hits / sqBreakdown.weak.total) * 1000) / 10
      : 0;
  sqBreakdown.noSignal.hitRate =
    sqBreakdown.noSignal.total > 0
      ? Math.round((sqBreakdown.noSignal.hits / sqBreakdown.noSignal.total) * 1000) / 10
      : 0;

  const familyActivationPercentage: Record<string, number> = {};
  Object.entries(familyActiveCounts).forEach(([k, cnt]) => {
    familyActivationPercentage[k] =
      totalTestSpins > 0 ? Math.round((cnt / totalTestSpins) * 1000) / 10 : 0;
  });

  return {
    totalSpins: totalTestSpins,
    v1Hits,
    v1Misses,
    v1HitRate,
    v2Hits,
    v2Misses,
    v2HitRate,
    v2SignalQualityBreakdown: sqBreakdown,
    contingencyMatrix,
    familyActivationPercentage,
    effectiveIndependentFamiliesAvg:
      totalTestSpins > 0 ? Math.round((totalEffectiveFamilies / totalTestSpins) * 10) / 10 : 0,
    averageTop18Turnover:
      totalTestSpins > 0 ? Math.round((totalTurnoverPct / totalTestSpins) * 10) / 10 : 0,
    missRankDistributionV2: missRankDist,
    perSpinRecords,
  };
}
