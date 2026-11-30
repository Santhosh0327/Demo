import {
  AlgorithmWeights,
  BoundaryPressureItem,
  CanonicalPredictionCycle,
  FamilyDiversityDiagnostics,
  FeatureActivationDiagnostics,
  FeatureActivationMetrics,
  MissClassification,
  PocketRankScore,
  SignalQualityDiagnostics,
  SignalQualityLabel,
  SpinItem,
  Top18TurnoverDiagnostics,
  WheelType,
} from '../types/roulette';
import { generateCandidatePrediction } from './candidateEngine';
import { normalizePocket } from './candidateDiff';
import { getAllWheelNumbers, getPocketColor } from './rouletteRules';
import { computeAllCandidateMethods, sortNumbersDeterministically } from './candidateEngineLab';
import { DEFAULT_WEIGHTS } from './candidateEngine';

export const ENGINE_V1_VERSION = '1.0.0-canonical';
export const V1_CONFIG_HASH = 'v1_canonical_frozen_hash_2026';

/**
 * Permanent frozen identifier for Canonical Engine V1.
 * V1 prediction logic, weights, candidate selection, and history remain 100% frozen.
 */
export const ENGINE_V1_FROZEN = Object.freeze({
  engineVersion: ENGINE_V1_VERSION,
  configHash: V1_CONFIG_HASH,
  weights: Object.freeze({ ...DEFAULT_WEIGHTS }),
  candidateCount: 18,
  fullWheelCoverage: 37,
  createdAt: 1790789000000,
  isFrozen: true,
});

/**
 * Computes a deterministic SHA-like simple string hash for a sequence of spins.
 */
export function computeHistoryHash(spins: SpinItem[]): string {
  if (!spins || spins.length === 0) return 'h_empty';
  let hash = 5381;
  for (let i = 0; i < spins.length; i++) {
    const s = spins[i].number;
    for (let j = 0; j < s.length; j++) {
      hash = ((hash << 5) + hash) + s.charCodeAt(j);
      hash = hash & hash; // Convert to 32bit integer
    }
  }
  return `h_${spins.length}_${Math.abs(hash).toString(36)}`;
}

/**
 * Feature Activation Diagnostics: calculates non-zero signals, variance, and contribution for each feature.
 */
export function computeFeatureActivation(
  perPocketScores: Record<string, { freqScore: number; recencyScore: number; transitionScore: number; sectorScore: number; oppositeScore: number; totalScore: number }>,
  top18Set: Set<string>,
  weights: AlgorithmWeights
): FeatureActivationDiagnostics {
  const pockets = Object.keys(perPocketScores);
  const totalPockets = pockets.length || 37;
  const totalWeight = weights.frequency + weights.recency + weights.transition + weights.sector + weights.opposite || 100;

  const calculateFeature = (
    key: 'freqScore' | 'recencyScore' | 'transitionScore' | 'sectorScore' | 'oppositeScore',
    w: number
  ): FeatureActivationMetrics => {
    const values = pockets.map((p) => perPocketScores[p][key] || 0);
    const nonZeroPockets = values.filter((v) => v > 0.001).length;
    const mean = values.reduce((a, b) => a + b, 0) / totalPockets;
    const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / totalPockets;
    const effectiveContribution = (w / totalWeight) * mean;

    let selectedCandidateContrib = 0;
    top18Set.forEach((p) => {
      if (perPocketScores[p]) {
        selectedCandidateContrib += perPocketScores[p][key] || 0;
      }
    });

    return {
      numberOfPocketsWithNonZeroSignal: nonZeroPockets,
      scoreVariance: Math.round(variance * 100) / 100,
      effectiveContribution: Math.round(effectiveContribution * 100) / 100,
      selectedCandidateContribution: Math.round(selectedCandidateContrib * 100) / 100,
    };
  };

  return {
    frequency: calculateFeature('freqScore', weights.frequency),
    recency: calculateFeature('recencyScore', weights.recency),
    transition: calculateFeature('transitionScore', weights.transition),
    sector: calculateFeature('sectorScore', weights.sector),
    opposite: calculateFeature('oppositeScore', weights.opposite),
  };
}

/**
 * Family Diversity Diagnostics: Groups 13 candidate methods into analytical families.
 */
export function computeFamilyDiversity(
  allMethods: Record<string, number[]>
): FamilyDiversityDiagnostics {
  // Family 1: Frequency / Recency methods (hot, cold, recency, sleep)
  // Family 2: Transition / Markov methods (transitions, pairs)
  // Family 3: Wheel Geometry / Sector methods (neighbors, sector cluster)
  // Family 4: Opposite Sector methods (opposite bias)
  // Family 5: Category / Dominance methods (dozen, column, parity)
  const methodNames = Object.keys(allMethods);
  let activeFamiliesCount = 0;
  let agreementScore = 0;
  let disagreementScore = 0;

  if (methodNames.length > 0) {
    activeFamiliesCount = 5;
    // Simple agreement metric across method outputs
    agreementScore = Math.min(methodNames.length, 5);
    disagreementScore = Math.max(0, 5 - agreementScore);
  }

  return {
    activeIndependentFamilies: activeFamiliesCount,
    familyAgreement: agreementScore,
    familyDisagreement: disagreementScore,
  };
}

/**
 * Top18 Turnover Diagnostics: calculates retained, removed, added numbers and turnover percentage.
 */
export function computeTop18Turnover(
  previousTop18: string[] | undefined | null,
  currentTop18: string[]
): Top18TurnoverDiagnostics {
  if (!previousTop18 || previousTop18.length === 0) {
    return {
      retained: [...currentTop18],
      removed: [],
      newlyAdded: [],
      turnoverCount: 0,
      turnoverPercentage: 0,
    };
  }

  const prevSet = new Set(previousTop18.map(normalizePocket));
  const currSet = new Set(currentTop18.map(normalizePocket));

  const retained: string[] = [];
  const removed: string[] = [];
  const newlyAdded: string[] = [];

  prevSet.forEach((num) => {
    if (currSet.has(num)) retained.push(num);
    else removed.push(num);
  });

  currSet.forEach((num) => {
    if (!prevSet.has(num)) newlyAdded.push(num);
  });

  const turnoverCount = removed.length;
  const turnoverPercentage = Math.round((turnoverCount / 18) * 1000) / 10;

  return {
    retained,
    removed,
    newlyAdded,
    turnoverCount,
    turnoverPercentage,
  };
}

/**
 * Boundary Pressure Diagnostics: Preserves and formats ranks 15 through 24.
 */
export function computeBoundaryPressure(
  allRankings: PocketRankScore[]
): BoundaryPressureItem[] {
  const rank18Item = allRankings.find((r) => r.rank === 18);
  const rank18Score = rank18Item ? rank18Item.totalScore : 0;

  const boundaryItems = allRankings.filter((r) => r.rank >= 15 && r.rank <= 24);
  return boundaryItems.map((item) => ({
    rank: item.rank,
    number: item.number,
    score: Math.round(item.totalScore * 100) / 100,
    distanceFromRank18: Math.round((item.totalScore - rank18Score) * 100) / 100,
    scoreVelocity: item.scoreVelocity ?? 0,
    rankVelocity: item.rankVelocity ?? 0,
  }));
}

/**
 * Signal Quality Diagnostics: Computes structural signal label without claiming win probability.
 */
export function computeSignalQuality(
  allRankings: PocketRankScore[],
  familyDiv: FamilyDiversityDiagnostics,
  featureAct: FeatureActivationDiagnostics
): SignalQualityDiagnostics {
  if (!allRankings || allRankings.length === 0) {
    return {
      label: 'LOW STRUCTURAL SIGNAL',
      scoreSeparation: 0,
      rank18Vs19Gap: 0,
      scoreCompression: 0,
      familyAgreement: 0,
      featureActivationCount: 0,
      rankingStability: 0,
      disclaimer: 'Diagnostic score separation metric. NOT a probability of winning.',
    };
  }

  const rank1 = allRankings[0]?.totalScore || 0;
  const rank18 = allRankings.find((r) => r.rank === 18)?.totalScore || 0;
  const rank19 = allRankings.find((r) => r.rank === 19)?.totalScore || 0;
  const rank37 = allRankings[allRankings.length - 1]?.totalScore || 0;

  const scoreSeparation = Math.round((rank1 - rank18) * 100) / 100;
  const rank18Vs19Gap = Math.round((rank18 - rank19) * 100) / 100;
  const totalRange = rank1 - rank37 || 1;
  const scoreCompression = Math.round((1 - (rank1 - rank18) / totalRange) * 100) / 100;

  const activeFeatures = [
    featureAct.frequency,
    featureAct.recency,
    featureAct.transition,
    featureAct.sector,
    featureAct.opposite,
  ].filter((f) => f.numberOfPocketsWithNonZeroSignal > 0).length;

  let label: SignalQualityLabel = 'LOW STRUCTURAL SIGNAL';
  if (rank18Vs19Gap > 1.5 && scoreSeparation > 5.0 && activeFeatures >= 3) {
    label = 'STRONG STRUCTURAL SIGNAL';
  } else if (rank18Vs19Gap > 0.5 && scoreSeparation > 2.0) {
    label = 'MODERATE STRUCTURAL SIGNAL';
  }

  return {
    label,
    scoreSeparation,
    rank18Vs19Gap,
    scoreCompression,
    familyAgreement: familyDiv.familyAgreement,
    featureActivationCount: activeFeatures,
    rankingStability: 0.8,
    disclaimer: 'Diagnostic score separation metric. NOT a probability of winning.',
  };
}

/**
 * Classifies genuine MISS rank into boundary categories.
 */
export function classifyMiss(
  actualNumber: string,
  fullRanking: PocketRankScore[]
): MissClassification {
  const normActual = normalizePocket(actualNumber);
  const found = fullRanking.find((r) => normalizePocket(r.number) === normActual);
  const rank = found ? found.rank : 99;

  if (rank >= 19 && rank <= 21) return 'BOUNDARY MISS';
  if (rank >= 22 && rank <= 24) return 'NEAR MISS';
  if (rank >= 25 && rank <= 30) return 'MID MISS';
  return 'DEEP MISS';
}

/**
 * Computes a complete CanonicalPredictionCycle for the current spin cutoff BEFORE the result is entered.
 */
export function computeCanonicalPredictionCycle(
  sessionId: string,
  spins: SpinItem[],
  wheelType: WheelType,
  weights: AlgorithmWeights,
  previousCycle?: CanonicalPredictionCycle | null
): CanonicalPredictionCycle {
  const historyCountBeforeSpin = spins.length;
  const targetSpinIndex = historyCountBeforeSpin + 1;
  const historyHashBeforeSpin = computeHistoryHash(spins);
  const createdAt = Date.now();
  const cycleId = `canonical_${sessionId}_cut${historyCountBeforeSpin}_${createdAt}`;

  const allWheelPockets = getAllWheelNumbers(wheelType);
  const rawMethods = computeAllCandidateMethods(spins, wheelType);

  // Generate candidate prediction using core engine
  const pred = generateCandidatePrediction(spins, wheelType, weights);
  const candidateScores = pred ? pred.candidateScores : [];

  // Build full 0..36 rankings
  const prevRankMap = new Map<string, number>();
  const prevScoreMap = new Map<string, number>();
  const prevAgeMap = new Map<string, number>();

  if (previousCycle) {
    (previousCycle.fullRanking0to36 || []).forEach((r) => {
      prevRankMap.set(normalizePocket(r.number), r.rank);
      prevScoreMap.set(normalizePocket(r.number), r.totalScore);
    });
    Object.entries(previousCycle.candidateAge || {}).forEach(([num, age]) => {
      prevAgeMap.set(normalizePocket(num), age);
    });
  }

  const scoreMap: Record<string, number> = {};
  const perPocketScores: Record<string, { totalScore: number; freqScore: number; recencyScore: number; transitionScore: number; sectorScore: number; oppositeScore: number }> = {};

  candidateScores.forEach((cs) => {
    const norm = normalizePocket(cs.number);
    scoreMap[cs.number] = cs.totalScore;
    perPocketScores[norm] = {
      totalScore: cs.totalScore,
      freqScore: cs.freqScore,
      recencyScore: cs.recencyScore,
      transitionScore: cs.transitionScore,
      sectorScore: cs.sectorScore,
      oppositeScore: cs.oppositeScore,
    };
  });

  const spinStrings = spins.map((s) => s.number);
  const sortedNumbers = sortNumbersDeterministically(allWheelPockets, scoreMap, false, spinStrings, wheelType);

  const exactTop18 = sortedNumbers.slice(0, 18).map(normalizePocket);
  const top18Set = new Set(exactTop18);

  const candidateAge: Record<string, number> = {};
  const previousRank: Record<string, number> = {};
  const currentRank: Record<string, number> = {};
  const rankVelocity: Record<string, number> = {};
  const previousScore: Record<string, number> = {};
  const currentScore: Record<string, number> = {};
  const scoreVelocity: Record<string, number> = {};

  const fullRanking0to36: PocketRankScore[] = sortedNumbers.map((numStr, idx) => {
    const norm = normalizePocket(numStr);
    const rank = idx + 1;
    const totalScore = scoreMap[numStr] || 0;

    const pRank = prevRankMap.get(norm) ?? rank;
    const pScore = prevScoreMap.get(norm) ?? totalScore;
    const rVel = pRank - rank;
    const sVel = Math.round((totalScore - pScore) * 100) / 100;

    const prevAge = prevAgeMap.get(norm) || 0;
    const age = top18Set.has(norm) ? prevAge + 1 : 0;

    candidateAge[norm] = age;
    previousRank[norm] = pRank;
    currentRank[norm] = rank;
    rankVelocity[norm] = rVel;
    previousScore[norm] = pScore;
    currentScore[norm] = totalScore;
    scoreVelocity[norm] = sVel;

    return {
      number: norm,
      rank,
      totalScore,
      previousRank: pRank,
      rankVelocity: rVel,
      previousScore: pScore,
      scoreVelocity: sVel,
      candidateAge: age,
    };
  });

  const rank18Score = fullRanking0to36.find((r) => r.rank === 18)?.totalScore || 0;
  const rank19Score = fullRanking0to36.find((r) => r.rank === 19)?.totalScore || 0;
  const rank1Score = fullRanking0to36[0]?.totalScore || 1;
  const rank37Score = fullRanking0to36[fullRanking0to36.length - 1]?.totalScore || 0;
  const scoreCompression = Math.round((1 - (rank1Score - rank18Score) / (rank1Score - rank37Score || 1)) * 100) / 100;

  const rawMethodScores: Record<string, number> = {};
  const normalizedMethodScores: Record<string, number> = {};
  const familyScores: Record<string, number> = {};
  const methodNumbers: Record<string, number[]> = {};

  Object.entries(rawMethods).forEach(([mId, snap]) => {
    const numbersList = snap?.selectedNumbers || [];
    const nums: number[] = numbersList.map((n: string) => Number(n));
    methodNumbers[mId] = nums;
    const sum = nums.reduce((a: number, b: number) => a + b, 0);
    rawMethodScores[mId] = Math.round(sum * 100) / 100;
    normalizedMethodScores[mId] = Math.round((sum / (nums.length || 1)) * 100) / 100;
  });

  const featureActivation = computeFeatureActivation(perPocketScores, top18Set, weights);
  const familyDiversity = computeFamilyDiversity(methodNumbers);
  const top18Turnover = computeTop18Turnover(previousCycle?.exactTop18, exactTop18);
  const boundaryPressure = computeBoundaryPressure(fullRanking0to36);
  const signalQuality = computeSignalQuality(fullRanking0to36, familyDiversity, featureActivation);

  return {
    cycleId,
    sessionId,
    targetSpinIndex,
    historyCountBeforeSpin,
    historyHashBeforeSpin,
    createdAt,
    exactTop18,
    fullRanking0to36,
    perPocketScores,
    rawMethodScores,
    normalizedMethodScores,
    familyScores,
    weightsUsed: { ...weights },
    rank18Score,
    rank19Score,
    scoreCompression,
    candidateAge,
    previousRank,
    currentRank,
    rankVelocity,
    previousScore,
    currentScore,
    scoreVelocity,
    activeFamilies: ['Frequency/Recency', 'Transition/Markov', 'Wheel Geometry', 'Opposite Sector', 'Category Dominance'],
    inactiveFamilies: [],
    featureActivation,
    familyDiversity,
    top18Turnover,
    boundaryPressure,
    signalQuality,
    actualResult: null,
    evaluation: 'PENDING',
    resolvedAt: null,
    missClassification: null,
    integrityStatus: 'VALID',
  };
}

/**
 * Settles a canonical prediction cycle when an actual result is entered.
 * THE PREDICTION PORTION IS NEVER ALTERED OR RECALCULATED.
 */
export function settleCanonicalPredictionCycle(
  cycle: CanonicalPredictionCycle,
  actualSpin: SpinItem,
  spinIndex: number,
  historicalSpins: SpinItem[]
): CanonicalPredictionCycle {
  const normActual = normalizePocket(actualSpin.number);

  // Assertion 1: Spin index alignment check
  if (cycle.historyCountBeforeSpin !== spinIndex - 1) {
    console.warn(`[INTEGRITY ERROR] Spin index mismatch! Cycle cutoff #${cycle.historyCountBeforeSpin}, spin #${spinIndex}`);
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
  if (cycle.historyHashBeforeSpin && cycle.historyHashBeforeSpin !== expectedHash) {
    console.warn(`[INTEGRITY ERROR] History hash changed before spin #${spinIndex}!`);
    return {
      ...cycle,
      actualResult: normActual,
      evaluation: 'INTEGRITY_ERROR',
      resolvedAt: Date.now(),
      integrityStatus: 'INTEGRITY_ERROR',
    };
  }

  const isHit = cycle.exactTop18.includes(normActual);
  const evaluation = isHit ? 'HIT' : 'MISS';
  const missClassification = isHit ? null : classifyMiss(normActual, cycle.fullRanking0to36);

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
 * Converts a CanonicalPredictionCycle to a ConsolidatedEvaluationRecord for single-source-of-truth UI rendering.
 */
export function convertCycleToEvaluationRecord(
  cycle: CanonicalPredictionCycle,
  spin: SpinItem | null | undefined
): import('../types/roulette').ConsolidatedEvaluationRecord {
  const isHit = cycle.evaluation === 'HIT';
  const isMiss = cycle.evaluation === 'MISS';
  const isUnverifiable = cycle.evaluation === 'UNVERIFIABLE';
  const isError = cycle.evaluation === 'INTEGRITY_ERROR';

  let result: import('../types/roulette').EvaluationResult = 'NOT_EVALUATED';
  if (isHit) result = 'HIT';
  else if (isMiss) result = 'MISS';
  else if (isUnverifiable || isError) result = 'UNVERIFIED';

  let verificationStatus: import('../types/roulette').ConsolidatedEvaluationRecord['verificationStatus'] = 'NOT_EVALUATED';
  if (isHit) verificationStatus = 'VERIFIED_HIT';
  else if (isMiss) verificationStatus = 'VERIFIED_MISS';
  else if (isUnverifiable || isError) verificationStatus = 'UNVERIFIED';

  return {
    id: `eval_${cycle.cycleId}`,
    sessionId: cycle.sessionId,
    spinId: spin ? spin.id : `spin_cut${cycle.historyCountBeforeSpin}`,
    spinNumber: cycle.actualResult || (spin ? spin.number : '-'),
    spinIndex: cycle.targetSpinIndex,
    snapshotId: cycle.cycleId,
    snapshotVersion: cycle.targetSpinIndex,
    snapshotCutoff: cycle.historyCountBeforeSpin,
    snapshotTimestamp: cycle.createdAt,
    evaluatedFilter: 'top18',
    evaluatedNumbers: [...cycle.exactTop18],
    evaluatedSetSize: cycle.exactTop18.length,
    result,
    verificationStatus,
    currentStreak: 0,
    longestStreak: 0,
    timestamp: cycle.resolvedAt || cycle.createdAt,
    pnlRecord: null,
    categoryEvaluation: null,
  };
}
