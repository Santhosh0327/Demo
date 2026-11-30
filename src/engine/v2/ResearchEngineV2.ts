import {
  MissClassification,
  PocketRankScore,
  SpinItem,
  WheelType,
} from '../../types/roulette';
import { computeHistoryHash, computeTop18Turnover, classifyMiss } from '../../utils/canonicalEngine';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { sortNumbersDeterministically } from '../../utils/candidateEngineLab';
import {
  aggregateFeatureFamilies,
  DEFAULT_V2_FAMILY_WEIGHTS,
} from './familyAggregator';
import { computeMultiWindowAnalysis } from './featureFamilies';
import { computeRegimeDetector } from './regimeDetector';
import { computeSignalQualityV2 } from './signalQuality';
import {
  BoundaryPressureItemV2,
  CandidateDynamicsItem,
  V2PredictionCycle,
} from './v2Types';

export const ENGINE_V2_VERSION = '2.0.1-phase1';
export const V2_CONFIG_HASH = 'v2_phase1_frozen_2026_10_15';

/**
 * Permanent frozen identifier for Research Engine V2 Phase-1.
 * Prediction behaviour and configuration must not silently change.
 */
export const ENGINE_V2_PHASE1_FROZEN = Object.freeze({
  engineVersion: ENGINE_V2_VERSION,
  configHash: V2_CONFIG_HASH,
  familyConfiguration: {
    familyA_frequency: 20,
    familyB_recency: 15,
    familyC_transition: 20,
    familyD_markov: 20,
    familyE_wheelGeometry: 15,
    familyF_sectorTransition: 10,
    familyG_candidateDynamics: 10,
  },
  familyWeights: { ...DEFAULT_V2_FAMILY_WEIGHTS },
  signalQualityConfiguration: Object.freeze({
    weights: {
      familyAgreement: 0.25,
      rankingSeparation: 0.20,
      top18CutoffMargin: 0.15,
      regimeStability: 0.15,
      sampleReliability: 0.15,
      windowAgreement: 0.10,
    },
    thresholds: {
      strongMinScore: 70,
      strongMinCutoffMargin: 0.05,
      mediumMinScore: 45,
      weakMinScore: 25,
      minSampleReliability: 0.20,
      minActiveFamilies: 2,
    },
  }),
  regimeConfiguration: Object.freeze({
    windowRecent: 15,
    windowPrior: 35,
    highVolatilityThreshold: 0.65,
    transitioningThreshold: 0.35,
    minSpinsForInformation: 15,
  }),
  featureConfiguration: Object.freeze({
    effectiveFamiliesCount: 7,
    candidatePoolSize: 18,
    fullWheelCoverage: 37,
  }),
  createdAt: 1790789997000,
  isFrozen: true,
});

/**
 * Computes deterministic simple hash for V2 configuration.
 */
export function getV2ConfigFingerprint(familyWeights = DEFAULT_V2_FAMILY_WEIGHTS) {
  return {
    engineVersion: ENGINE_V2_VERSION,
    configHash: V2_CONFIG_HASH,
    methodArchitecture: '7_FAMILY_AGREEMENT_ARCHITECTURE',
    familyWeights: { ...familyWeights },
    createdAt: ENGINE_V2_PHASE1_FROZEN.createdAt,
    frozenConfig: ENGINE_V2_PHASE1_FROZEN,
  };
}

/**
 * Computes a complete V2PredictionCycle for the current spin cutoff BEFORE the result is entered.
 */
export function computeV2PredictionCycle(
  sessionId: string,
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  familyWeights: Record<string, number> = DEFAULT_V2_FAMILY_WEIGHTS,
  previousCycle?: V2PredictionCycle | null
): V2PredictionCycle {
  const historyCountBeforeSpin = spins.length;
  const targetSpinIndex = historyCountBeforeSpin + 1;
  const historyHashBeforeSpin = computeHistoryHash(spins);
  const createdAt = Date.now();
  const calculationId = `calc_v2_cut${historyCountBeforeSpin}_${createdAt}`;
  const snapshotId = `snap_v2_cut${historyCountBeforeSpin}`;
  const cycleId = `v2_${sessionId}_cut${historyCountBeforeSpin}_${createdAt}`;

  const allWheelPockets = getAllWheelNumbers(wheelType).map(normalizePocket);

  // 1. Multi-window Analysis
  const multiWindow = computeMultiWindowAnalysis(spins, wheelType);

  // 2. Aggregate 7 Feature Families
  const {
    pocketScores,
    familyDiagnostics,
    candidateDynamics: rawDynamics,
    activeFamilies,
    inactiveFamilies,
    effectiveIndependentFamilies,
    familyAgreement,
    sampleReliability,
  } = aggregateFeatureFamilies(
    spins,
    wheelType,
    familyWeights,
    previousCycle?.candidateDynamics
  );

  // 3. Pre-spin Regime Detector
  const regime = computeRegimeDetector(spins, wheelType, multiWindow.windowDivergence);

  // 4. Sort all 0..36 pockets deterministically by aggregated V2 score
  const spinStrings = spins.map((s) => s.number);
  const sortedNumbers = sortNumbersDeterministically(
    allWheelPockets,
    pocketScores,
    false,
    spinStrings,
    wheelType
  ).map(normalizePocket);

  const exactTop18 = sortedNumbers.slice(0, 18);
  const top18Set = new Set(exactTop18);

  // 5. Update Candidate Dynamics with exact current rank
  const prevRankMap = new Map<string, number>();
  const prevScoreMap = new Map<string, number>();
  const prevAgeMap = new Map<string, number>();

  if (previousCycle) {
    previousCycle.fullRanking.forEach((r) => {
      prevRankMap.set(normalizePocket(r.number), r.rank);
      prevScoreMap.set(normalizePocket(r.number), r.totalScore);
    });
    Object.entries(previousCycle.candidateDynamics || {}).forEach(([num, dyn]) => {
      prevAgeMap.set(normalizePocket(num), dyn.candidateAge);
    });
  }

  const updatedDynamics: Record<string, CandidateDynamicsItem> = {};

  const fullRanking: PocketRankScore[] = sortedNumbers.map((numStr, idx) => {
    const norm = normalizePocket(numStr);
    const currentRank = idx + 1;
    const totalScore = pocketScores[norm] || 0;

    const pRank = prevRankMap.get(norm) ?? currentRank;
    const pScore = prevScoreMap.get(norm) ?? totalScore;
    const rVel = pRank - currentRank;
    const sVel = Math.round((totalScore - pScore) * 100) / 100;

    const prevAge = prevAgeMap.get(norm) || 0;
    const age = top18Set.has(norm) ? prevAge + 1 : 0;

    const dynItem = rawDynamics[norm] || {
      number: norm,
      currentRank,
      previousRank: pRank,
      rankVelocity: rVel,
      threeCycleRankVelocity: rVel,
      scoreVelocity: sVel,
      candidateAge: age,
      consecutiveTop18Appearances: age,
      timeSinceTop18Entry: 0,
      timeSinceTop18Exit: 0,
      state: 'STABLE',
    };

    dynItem.currentRank = currentRank;
    dynItem.previousRank = pRank;
    dynItem.rankVelocity = rVel;
    dynItem.scoreVelocity = sVel;
    dynItem.candidateAge = age;
    dynItem.consecutiveTop18Appearances = age;

    if (rVel >= 3) dynItem.state = 'RISING';
    else if (rVel <= -3) dynItem.state = 'FALLING';
    else if (age <= 1 && pRank > 18) dynItem.state = 'NEWLY_EMERGING';
    else dynItem.state = 'STABLE';

    updatedDynamics[norm] = dynItem;

    return {
      number: norm,
      rank: currentRank,
      totalScore,
      previousRank: pRank,
      rankVelocity: rVel,
      previousScore: pScore,
      scoreVelocity: sVel,
      candidateAge: age,
    };
  });

  // 6. Signal Quality V2
  const signalQuality = computeSignalQualityV2(
    fullRanking,
    familyAgreement,
    sampleReliability,
    multiWindow.windowAgreement,
    regime,
    activeFamilies.length
  );

  const isNoSignal = signalQuality.label === 'NO_SIGNAL';

  // 7. Boundary Pressure (Ranks 15-24)
  const rank18Item = fullRanking.find((r) => r.rank === 18);
  const rank18Score = rank18Item ? rank18Item.totalScore : 0;

  const boundaryPressure: BoundaryPressureItemV2[] = fullRanking
    .filter((r) => r.rank >= 15 && r.rank <= 24)
    .map((item) => ({
      rank: item.rank,
      number: item.number,
      score: Math.round(item.totalScore * 100) / 100,
      distanceFromRank18: Math.round((item.totalScore - rank18Score) * 100) / 100,
      rankVelocity: item.rankVelocity ?? 0,
      familyAgreement,
      signalStrength: signalQuality.score,
    }));

  // 8. Top18 Turnover
  const top18Turnover = computeTop18Turnover(previousCycle?.exactTop18, exactTop18);

  return {
    cycleId,
    sessionId,
    engineVersion: ENGINE_V2_VERSION,
    configHash: V2_CONFIG_HASH,
    historyHash: historyHashBeforeSpin,
    historyVersion: targetSpinIndex,
    calculationId,
    snapshotId,
    timestamp: createdAt,
    targetSpinIndex,
    historyCountBeforeSpin,
    familyConfiguration: { ...familyWeights },
    familyWeights: { ...familyWeights },
    familyDiagnostics,
    activeFamilies,
    inactiveFamilies,
    effectiveIndependentFamilies,
    fullRanking,
    exactTop18,
    scores: pocketScores,
    candidateDynamics: updatedDynamics,
    boundaryPressure,
    regime,
    signalQuality,
    isNoSignal,
    top18Turnover,
    actualResult: null,
    evaluation: 'PENDING',
    resolvedAt: null,
    missClassification: null,
    integrityStatus: 'VALID',
  };
}

/**
 * Settles a V2PredictionCycle when an actual result is entered.
 * THE PREDICTION PORTION IS NEVER ALTERED OR RECALCULATED.
 */
export function settleV2PredictionCycle(
  cycle: V2PredictionCycle,
  actualSpin: SpinItem,
  spinIndex: number,
  historicalSpins: SpinItem[]
): V2PredictionCycle {
  const normActual = normalizePocket(actualSpin.number);

  // Assertion 1: Spin index alignment check
  if (cycle.historyCountBeforeSpin !== spinIndex - 1) {
    console.warn(
      `[INTEGRITY ERROR V2] Spin index mismatch! Cycle cutoff #${cycle.historyCountBeforeSpin}, spin #${spinIndex}`
    );
    return {
      ...cycle,
      actualResult: normActual,
      evaluation: 'INTEGRITY_ERROR',
      resolvedAt: Date.now(),
      integrityStatus: 'INTEGRITY_ERROR',
    };
  }

  // Assertion 2: Pre-spin hash verification
  const expectedHash = computeHistoryHash(historicalSpins.slice(0, spinIndex - 1));
  if (cycle.historyHash && cycle.historyHash !== expectedHash) {
    console.warn(`[INTEGRITY ERROR V2] History hash changed before spin #${spinIndex}!`);
    return {
      ...cycle,
      actualResult: normActual,
      evaluation: 'INTEGRITY_ERROR',
      resolvedAt: Date.now(),
      integrityStatus: 'INTEGRITY_ERROR',
    };
  }

  const isHit = cycle.exactTop18.includes(normActual);
  let evaluation: V2PredictionCycle['evaluation'] = isHit ? 'HIT' : 'MISS';

  if (cycle.isNoSignal) {
    evaluation = isHit ? 'NO_SIGNAL_HIT' : 'NO_SIGNAL_MISS';
  }

  const missClassification = isHit ? null : classifyMiss(normActual, cycle.fullRanking);

  return {
    ...cycle,
    actualResult: normActual,
    evaluation,
    resolvedAt: Date.now(),
    missClassification,
    integrityStatus: 'VALID',
  };
}

/**
 * Converts a V2PredictionCycle to a ConsolidatedEvaluationRecord for single-source-of-truth UI rendering.
 */
export function convertV2CycleToEvaluationRecord(
  cycle: V2PredictionCycle,
  spin: SpinItem | null | undefined
): import('../../types/roulette').ConsolidatedEvaluationRecord {
  const isHit = cycle.evaluation === 'HIT' || cycle.evaluation === 'NO_SIGNAL_HIT';
  const isMiss = cycle.evaluation === 'MISS' || cycle.evaluation === 'NO_SIGNAL_MISS';
  const isError = cycle.evaluation === 'INTEGRITY_ERROR';

  let result: import('../../types/roulette').EvaluationResult = 'NOT_EVALUATED';
  if (isHit) result = 'HIT';
  else if (isMiss) result = 'MISS';
  else if (isError) result = 'UNVERIFIED';

  let verificationStatus: import('../../types/roulette').ConsolidatedEvaluationRecord['verificationStatus'] =
    'NOT_EVALUATED';
  if (isHit) verificationStatus = 'VERIFIED_HIT';
  else if (isMiss) verificationStatus = 'VERIFIED_MISS';
  else if (isError) verificationStatus = 'UNVERIFIED';

  return {
    id: `eval_${cycle.cycleId}`,
    sessionId: cycle.sessionId,
    spinId: spin ? spin.id : `spin_v2_cut${cycle.historyCountBeforeSpin}`,
    spinNumber: cycle.actualResult || (spin ? spin.number : '-'),
    spinIndex: cycle.targetSpinIndex,
    snapshotId: cycle.cycleId,
    snapshotVersion: cycle.targetSpinIndex,
    snapshotCutoff: cycle.historyCountBeforeSpin,
    snapshotTimestamp: cycle.timestamp,
    evaluatedFilter: 'top18',
    evaluatedNumbers: [...cycle.exactTop18],
    evaluatedSetSize: cycle.exactTop18.length,
    result,
    verificationStatus,
    currentStreak: 0,
    longestStreak: 0,
    timestamp: cycle.resolvedAt || cycle.timestamp,
    pnlRecord: null,
    categoryEvaluation: null,
  };
}
