import { PocketRankScore, SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { sortNumbersDeterministically } from '../../utils/candidateEngineLab';
import { computeHistoryHash } from '../../utils/canonicalEngine';
import { computeRegimeDetector } from '../v2/regimeDetector';
import {
  computeFamilyAFrequency,
  computeFamilyBRecency,
  computeFamilyEWheelGeometry,
  computeFamilyFSectorTransition,
} from '../v2/featureFamilies';
import { computeTransitionModelPhase2 } from './transitionModelPhase2';
import { computeMarkovModelPhase2 } from './markovModelPhase2';
import { computeRegimeAdaptiveInertia } from './regimeAdaptiveInertia';
import { computeMultiWindowEvidence } from './multiWindowEvidence';
import { computeFamilyDeCorrelation } from './familyDeCorrelation';
import { computeSignalQualityV2 } from './signalQualityV2';
import {
  RegimeAdaptiveDynamicsItem,
  V2Phase2PredictionCycle,
} from './v2Phase2Types';

export const ENGINE_V2_PHASE2_VERSION = '2.1.0-research';
export const V2_PHASE2_CONFIG_HASH = 'v2_phase2_frozen_2026_10_15';

export const DEFAULT_PHASE2_FAMILY_WEIGHTS: Record<string, number> = {
  familyA_frequency: 20,
  familyB_recency: 15,
  familyC_transition: 20,
  familyD_markov: 20,
  familyE_wheelGeometry: 15,
  familyF_sectorTransition: 10,
  familyG_candidateDynamics: 10,
};

export const ENGINE_V2_PHASE2_FROZEN = Object.freeze({
  engineVersion: ENGINE_V2_PHASE2_VERSION,
  configHash: V2_PHASE2_CONFIG_HASH,
  familyWeights: { ...DEFAULT_PHASE2_FAMILY_WEIGHTS },
  candidatePoolSize: 18,
  createdAt: 1792100000000,
  isFrozen: true,
});

/**
 * Computes a complete V2 Phase-2 Prediction Cycle strictly before actual spin T is received.
 */
export function computeV2Phase2PredictionCycle(
  sessionId: string,
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  familyWeights: Record<string, number> = DEFAULT_PHASE2_FAMILY_WEIGHTS,
  previousCycle?: V2Phase2PredictionCycle | null
): V2Phase2PredictionCycle {
  const historyCountBeforeSpin = spins.length;
  const targetSpinIndex = historyCountBeforeSpin + 1;
  const historyHashBeforeSpin = computeHistoryHash(spins);
  const createdAt = Date.now();
  const snapshotId = `snap_v2p2_cut${historyCountBeforeSpin}`;
  const cycleId = `v2p2_${sessionId}_cut${historyCountBeforeSpin}_${createdAt}`;

  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);

  // 1. Multi-Window Cross-Timescale Evidence
  const multiWindow = computeMultiWindowEvidence(spins, wheelType);

  // 2. Regime Detection
  const regime = computeRegimeDetector(spins, wheelType, multiWindow.windowConflict);

  // 3. Compute 7 Feature Families with Phase-2 Shrinkage Improvements
  const famA = computeFamilyAFrequency(spins, wheelType);
  const famB = computeFamilyBRecency(spins, wheelType);
  const famC = computeTransitionModelPhase2(spins, wheelType);
  const famD = computeMarkovModelPhase2(spins, wheelType);
  const famE = computeFamilyEWheelGeometry(spins, wheelType);
  const famF = computeFamilyFSectorTransition(spins, wheelType);

  const familyScores: Record<string, Record<string, number>> = {
    familyA_frequency: famA.pocketScores,
    familyB_recency: famB.pocketScores,
    familyC_transition: famC.pocketScores,
    familyD_markov: famD.pocketScores,
    familyE_wheelGeometry: famE.pocketScores,
    familyF_sectorTransition: famF.pocketScores,
  };

  const familyReliabilities: Record<string, number> = {
    familyA_frequency: famA.reliability,
    familyB_recency: famB.reliability,
    familyC_transition: famC.reliability,
    familyD_markov: famD.reliability,
    familyE_wheelGeometry: famE.reliability,
    familyF_sectorTransition: famF.reliability,
    familyG_candidateDynamics: 0.8,
  };

  // 4. Family De-Correlation & Cluster Weight Balancing (Part H)
  const { normalizedWeights, diagnostic: correlationDiagnostic } = computeFamilyDeCorrelation(
    familyScores,
    allPockets,
    familyWeights
  );

  // 5. Aggregate base 6 families
  const baseAggregated: Record<string, number> = {};
  allPockets.forEach((p) => (baseAggregated[p] = 0));
  let totalEffectiveWeightSum = 0;

  Object.entries(familyScores).forEach(([fKey, scores]) => {
    const w = normalizedWeights[fKey] || 15;
    const rel = familyReliabilities[fKey] || 0.1;
    const effW = w * (0.3 + 0.7 * rel);
    totalEffectiveWeightSum += effW;

    allPockets.forEach((p) => {
      baseAggregated[p] += effW * (scores[p] || 0);
    });
  });

  const normalizedBaseScores: Record<string, number> = {};
  allPockets.forEach((p) => {
    normalizedBaseScores[p] = totalEffectiveWeightSum > 0 ? baseAggregated[p] / totalEffectiveWeightSum : 0;
  });

  // 6. Regime-Adaptive Candidate Inertia (Family G)
  const prevRankMap = new Map<string, number>();
  const prevScoreMap = new Map<string, number>();
  if (previousCycle) {
    previousCycle.fullRanking.forEach((r) => {
      prevRankMap.set(normalizePocket(r.number), r.rank);
      prevScoreMap.set(normalizePocket(r.number), r.totalScore);
    });
  }

  const { adjustedScores, dynamicsMap } = computeRegimeAdaptiveInertia(
    allPockets,
    previousCycle?.candidateDynamics,
    prevRankMap,
    prevScoreMap,
    normalizedBaseScores,
    regime.state,
    regime.strength
  );

  // Add Family G to scores map
  const dynPocketScores: Record<string, number> = {};
  allPockets.forEach((p) => {
    dynPocketScores[p] = Math.round((dynamicsMap[p]?.persistenceContribution || 0) * 1000) / 1000;
  });
  familyScores['familyG_candidateDynamics'] = dynPocketScores;

  // 7. Deterministic Sorting to produce EXACT Top18
  const spinStrings = spins.map((s) => s.number);
  const sortedNumbers = sortNumbersDeterministically(
    allPockets,
    adjustedScores,
    false,
    spinStrings,
    wheelType
  ).map(normalizePocket);

  const exactTop18 = sortedNumbers.slice(0, 18);
  const top18Set = new Set(exactTop18);

  // 8. Update dynamics items with final post-sort rank
  const fullRanking: PocketRankScore[] = sortedNumbers.map((numStr, idx) => {
    const norm = normalizePocket(numStr);
    const currentRank = idx + 1;
    const totalScore = adjustedScores[norm] || 0;

    const pRank = prevRankMap.get(norm) ?? currentRank;
    const rVel = pRank - currentRank;

    if (dynamicsMap[norm]) {
      dynamicsMap[norm].currentRank = currentRank;
      dynamicsMap[norm].rankVelocity = rVel;
    }

    return {
      number: norm,
      rank: currentRank,
      totalScore,
    };
  });

  // 9. Measure Boundary Instability & Ranking Separation
  const rank18Score = fullRanking[17]?.totalScore || 0;
  const rank19Score = fullRanking[18]?.totalScore || 0;
  const rankingSeparation = Math.max(0, rank18Score - rank19Score);

  let boundaryCount = 0;
  fullRanking.forEach((r) => {
    if (Math.abs(r.totalScore - rank18Score) <= 0.02) boundaryCount++;
  });
  const boundaryInstability = Math.min(1.0, boundaryCount / 10);

  // Average family reliability
  const avgFamReliability =
    Object.values(familyReliabilities).reduce((a, b) => a + b, 0) /
    Object.values(familyReliabilities).length;

  // 10. Phase-2 Signal Quality with Multiplicative Gating
  const signalQuality = computeSignalQualityV2({
    familyReliability: avgFamReliability,
    effectiveIndependentFamilies: correlationDiagnostic.effectiveIndependentFamilyCount,
    windowAgreement: multiWindow.windowAgreement,
    rankingSeparation,
    regimeState: regime.state,
    regimeStrength: regime.strength,
    boundaryInstability,
    sampleSize: spins.length,
  });

  return {
    engineVersion: ENGINE_V2_PHASE2_VERSION,
    configHash: V2_PHASE2_CONFIG_HASH,
    cycleId,
    snapshotId,
    sessionId,
    targetSpinIndex,
    historyCountBeforeSpin,
    historyHashBeforeSpin,
    createdAt,
    exactTop18,
    fullRanking,
    pocketScores: adjustedScores,
    familyScores,
    familyReliabilities,
    activeFamilies: Object.keys(familyScores),
    candidateDynamics: dynamicsMap,
    multiWindowEvidence: multiWindow,
    correlationDiagnostic,
    regime: {
      state: regime.state,
      strength: regime.strength,
      windowDivergence: regime.windowDivergence,
    },
    signalQuality,
  };
}
