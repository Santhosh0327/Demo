import { SpinItem, WheelType } from '../../types/roulette';
import { normalizePocket } from '../../utils/candidateDiff';
import { computeHistoryHash } from '../../utils/canonicalEngine';
import {
  DozenId,
  DozenPair,
  ExclusionId,
  EXCLUSION_TO_PAIR_MAP,
  DOZEN_POCKETS,
  getPocketDozen,
  MultiHorizonExclusion,
  ExclusionConsensus,
  TwoDozenPhase3PredictionCycle,
  TWO_DOZEN_PHASE3_VERSION,
  TWO_DOZEN_PHASE3_CONFIG_HASH,
  FamilyExclusionOutput,
} from './twoDozenPhase3Types';
import {
  computeZeroDiagnostics,
  computeFamilyA_MultiWindowFrequency,
  computeFamilyB_RecencyGap,
  computeFamilyC_Transitions,
  computeFamilyD_MarkovSequence,
  computeFamilyE_StreakOscillation,
  computeFamilyF_RegimeChangePoint,
  computeFamilyG_Entropy,
  computeFamilyH_WheelGeometry,
  computeFamilyI_ExclusionFailureMemory,
} from './twoDozenFeatureFamilies';
import { computeTwoDozenSignalQualityV3 } from './twoDozenSignalQualityV3';

const DOZENS: DozenId[] = ['D1', 'D2', 'D3'];

/**
 * Computes agreement across multiple horizons (short, medium, long).
 */
function evaluateMultiHorizonConsensus(
  famA: FamilyExclusionOutput,
  famB: FamilyExclusionOutput,
  famC: FamilyExclusionOutput,
  famD: FamilyExclusionOutput,
  famF: FamilyExclusionOutput
): MultiHorizonExclusion {
  // Short horizon: fast frequency + transitions
  const shortScores: Record<DozenId, number> = {
    D1: famA.scores.D1 * 0.5 + famC.scores.D1 * 0.5,
    D2: famA.scores.D2 * 0.5 + famC.scores.D2 * 0.5,
    D3: famA.scores.D3 * 0.5 + famC.scores.D3 * 0.5,
  };
  const shortSorted = DOZENS.slice().sort((a, b) => shortScores[b] - shortScores[a]);
  const shortHorizonExclusion: DozenId | 'NEUTRAL' =
    shortScores[shortSorted[0]] - shortScores[shortSorted[1]] > 2.5 ? shortSorted[0] : 'NEUTRAL';

  // Medium horizon: recency gap + regime drift
  const medScores: Record<DozenId, number> = {
    D1: famB.scores.D1 * 0.5 + famF.scores.D1 * 0.5,
    D2: famB.scores.D2 * 0.5 + famF.scores.D2 * 0.5,
    D3: famB.scores.D3 * 0.5 + famF.scores.D3 * 0.5,
  };
  const medSorted = DOZENS.slice().sort((a, b) => medScores[b] - medScores[a]);
  const mediumHorizonExclusion: DozenId | 'NEUTRAL' =
    medScores[medSorted[0]] - medScores[medSorted[1]] > 2.5 ? medSorted[0] : 'NEUTRAL';

  // Long horizon: full markov sequence backoff + longer frequency
  const longScores: Record<DozenId, number> = {
    D1: famD.scores.D1 * 0.6 + famA.scores.D1 * 0.4,
    D2: famD.scores.D2 * 0.6 + famA.scores.D2 * 0.4,
    D3: famD.scores.D3 * 0.6 + famA.scores.D3 * 0.4,
  };
  const longSorted = DOZENS.slice().sort((a, b) => longScores[b] - longScores[a]);
  const longHorizonExclusion: DozenId | 'NEUTRAL' =
    longScores[longSorted[0]] - longScores[longSorted[1]] > 2.5 ? longSorted[0] : 'NEUTRAL';

  // Horizon agreement
  const activeExclusions = [shortHorizonExclusion, mediumHorizonExclusion, longHorizonExclusion].filter(
    (x) => x !== 'NEUTRAL'
  );

  let horizonAgreement = 0.33;
  if (activeExclusions.length >= 2) {
    if (activeExclusions.length === 3 && activeExclusions[0] === activeExclusions[1] && activeExclusions[1] === activeExclusions[2]) {
      horizonAgreement = 1.0;
    } else if (
      (activeExclusions[0] === activeExclusions[1]) ||
      (activeExclusions[0] === activeExclusions[2]) ||
      (activeExclusions[1] === activeExclusions[2])
    ) {
      horizonAgreement = 0.70;
    } else {
      horizonAgreement = 0.20;
    }
  }

  return {
    shortHorizonExclusion,
    mediumHorizonExclusion,
    longHorizonExclusion,
    horizonAgreement,
  };
}

/**
 * Computes pre-spin prediction cycle for Two-Dozen Phase 3.
 * Primary task: EXCLUDED DOZEN INTELLIGENCE ENGINE.
 */
export function computeTwoDozenPhase3PredictionCycle(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  priorSettledExclusions: Array<{ excludedDozen: DozenId; actualDozen: DozenId | 'ZERO' }> = [],
  validationRunId: string | null = null
): TwoDozenPhase3PredictionCycle {
  const historyLength = spins.length;
  const targetSpinIndex = historyLength + 1;
  const historyHash = computeHistoryHash(spins);
  const timestamp = Date.now();
  const predictionId = `p3_2d_${targetSpinIndex}_${timestamp}_${Math.random().toString(36).substring(2, 6)}`;
  const cycleId = `cycle_${predictionId}`;

  // Map spins to dozen history
  const dozenHistory = spins.map((s) => ({
    dozen: getPocketDozen(s.number),
    raw: normalizePocket(s.number),
  }));

  // Explicit Zero Diagnostics
  const zeroDiagnostics = computeZeroDiagnostics(spins);

  // Compute 9 Feature Families
  const famA = computeFamilyA_MultiWindowFrequency(dozenHistory);
  const famB = computeFamilyB_RecencyGap(dozenHistory);
  const famC = computeFamilyC_Transitions(dozenHistory);
  const famD = computeFamilyD_MarkovSequence(dozenHistory);
  const famE = computeFamilyE_StreakOscillation(dozenHistory);
  const { output: famF, regime, regimeStrength } = computeFamilyF_RegimeChangePoint(dozenHistory);
  const { output: famG, entropy } = computeFamilyG_Entropy(dozenHistory);
  const famH = computeFamilyH_WheelGeometry(spins);
  const famI = computeFamilyI_ExclusionFailureMemory(priorSettledExclusions);

  const familyOutputs: Record<string, FamilyExclusionOutput> = {
    familyA_frequency: famA,
    familyB_recencyGap: famB,
    familyC_transitions: famC,
    familyD_markov: famD,
    familyE_streak: famE,
    familyF_regime: famF,
    familyG_entropy: famG,
    familyH_wheelGeometry: famH,
    familyI_exclusionMemory: famI,
  };

  const familyReliabilities: Record<string, number> = {
    familyA_frequency: famA.reliability,
    familyB_recencyGap: famB.reliability,
    familyC_transitions: famC.reliability,
    familyD_markov: famD.reliability,
    familyE_streak: famE.reliability,
    familyF_regime: famF.reliability,
    familyG_entropy: famG.reliability,
    familyH_wheelGeometry: famH.reliability,
    familyI_exclusionMemory: famI.reliability,
  };

  // Multi-Horizon Consensus
  const horizonConsensus = evaluateMultiHorizonConsensus(famA, famB, famC, famD, famF);

  // Cluster-based Family Voting & De-correlation
  // 7 Effective Clusters:
  // Cluster 1: Frequency & Recency (A, B) -> weight 1.2
  // Cluster 2: Sequential Transitions & Markov (C, D) -> weight 1.5
  // Cluster 3: Streak & Oscillation Dynamics (E) -> weight 1.0
  // Cluster 4: Regime & Change Point (F) -> weight 0.8
  // Cluster 5: Entropy & Uncertainty (G) -> weight 0.8
  // Cluster 6: Physical Wheel Geometry (H) -> weight 0.7
  // Cluster 7: Prior Exclusion Calibration (I) -> weight 0.8
  const clusters = [
    { name: 'Cluster_FreqRecency', families: [famA, famB], weight: 1.2 },
    { name: 'Cluster_Sequential', families: [famC, famD], weight: 1.5 },
    { name: 'Cluster_Streak', families: [famE], weight: 1.0 },
    { name: 'Cluster_Regime', families: [famF], weight: 0.8 },
    { name: 'Cluster_Entropy', families: [famG], weight: 0.8 },
    { name: 'Cluster_WheelGeom', families: [famH], weight: 0.7 },
    { name: 'Cluster_ExclusionCalib', families: [famI], weight: 0.8 },
  ];

  const effectiveIndependentFamilies = clusters.length;

  // Aggregate Cluster Scores for D1, D2, D3
  const clusterAggScores: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
  let totalClusterWeight = 0;

  clusters.forEach((cl) => {
    // Average scores of families in this cluster weighted by their individual reliabilities
    const clScores: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
    let famWeightSum = 0;

    cl.families.forEach((f) => {
      const w = Math.max(0.1, f.reliability * f.evidenceStrength);
      famWeightSum += w;
      DOZENS.forEach((d) => {
        clScores[d] += f.scores[d] * w;
      });
    });

    if (famWeightSum > 0) {
      DOZENS.forEach((d) => {
        clScores[d] /= famWeightSum;
        clusterAggScores[d] += clScores[d] * cl.weight;
      });
      totalClusterWeight += cl.weight;
    }
  });

  const finalExclusionScores: Record<DozenId, number> = { D1: 33.33, D2: 33.33, D3: 33.33 };
  if (totalClusterWeight > 0) {
    DOZENS.forEach((d) => {
      finalExclusionScores[d] = clusterAggScores[d] / totalClusterWeight;
    });
  }

  // Normalize final exclusion scores so they sum to 100
  const sumScores = finalExclusionScores.D1 + finalExclusionScores.D2 + finalExclusionScores.D3 || 1;
  const excludeScoreD1 = Math.round(((finalExclusionScores.D1 / sumScores) * 100) * 10) / 10;
  const excludeScoreD2 = Math.round(((finalExclusionScores.D2 / sumScores) * 100) * 10) / 10;
  const excludeScoreD3 = Math.round(((finalExclusionScores.D3 / sumScores) * 100) * 10) / 10;

  // Rank exclusions (higher score = stronger candidate to exclude)
  const ranked = [
    { dozen: 'D1' as DozenId, score: excludeScoreD1 },
    { dozen: 'D2' as DozenId, score: excludeScoreD2 },
    { dozen: 'D3' as DozenId, score: excludeScoreD3 },
  ].sort((a, b) => b.score - a.score);

  const bestExcludedDozen = ranked[0].dozen;
  const secondBestExcludedDozen = ranked[1].dozen;
  const exclusionMargin = Math.round((ranked[0].score - ranked[1].score) * 10) / 10;

  // Family Agreement & Consensus
  let supportingFamiliesCount = 0;
  let opposingFamiliesCount = 0;
  let weightedSupport = 0;

  Object.values(familyOutputs).forEach((f) => {
    if (f.predictedExclusion === bestExcludedDozen) {
      supportingFamiliesCount++;
      weightedSupport += f.reliability * f.evidenceStrength;
    } else if (f.predictedExclusion !== 'NEUTRAL') {
      opposingFamiliesCount++;
    }
  });

  const activeFamilyDecisions = supportingFamiliesCount + opposingFamiliesCount;
  const familyAgreement = activeFamilyDecisions > 0 ? supportingFamiliesCount / activeFamilyDecisions : 0.33;

  const exclusionConsensus: ExclusionConsensus = {
    bestExcludedDozen,
    secondBestExcludedDozen,
    exclusionMargin,
    numberOfIndependentFamiliesSupportingExclusion: supportingFamiliesCount,
    weightedReliableSupport: Math.round(weightedSupport * 100) / 100,
    oppositionStrength: opposingFamiliesCount,
    netExclusionEvidence: Math.round((weightedSupport - opposingFamiliesCount * 0.2) * 100) / 100,
  };

  // Signal Quality V3 Evaluation
  const signalQuality = computeTwoDozenSignalQualityV3({
    exclusionMargin,
    effectiveIndependentFamilies,
    familyAgreement,
    horizonAgreement: horizonConsensus.horizonAgreement,
    transitionReliability: famC.reliability,
    markovReliability: famD.reliability,
    regimeStability: regime === 'STABLE' ? regimeStrength : 0.3,
    entropy,
    historyLength,
    pairReliability: 0.65, // Baseline expected
    exclusionCalibration: famI.reliability > 0 ? 0.75 : 0.5,
  });

  // Actionable Decision
  let exclusionAction: ExclusionId;
  let selectedPair: DozenPair | null = null;
  let selectedDozens: DozenId[] = [];

  if (signalQuality.shouldAbstain || historyLength < 6) {
    exclusionAction = 'NO_SIGNAL';
    selectedPair = null;
    selectedDozens = [];
  } else {
    exclusionAction = `EXCLUDE_${bestExcludedDozen}` as ExclusionId;
    selectedPair = EXCLUSION_TO_PAIR_MAP[exclusionAction as 'EXCLUDE_D1' | 'EXCLUDE_D2' | 'EXCLUDE_D3'];
    if (selectedPair === 'D1+D2') selectedDozens = ['D1', 'D2'];
    else if (selectedPair === 'D1+D3') selectedDozens = ['D1', 'D3'];
    else if (selectedPair === 'D2+D3') selectedDozens = ['D2', 'D3'];
  }

  const confidenceScore = signalQuality.score;

  return {
    predictionId,
    cycleId,
    validationRunId,
    targetSpinIndex,
    historyLength,
    historyHash,
    configHash: TWO_DOZEN_PHASE3_CONFIG_HASH,
    engineVersion: TWO_DOZEN_PHASE3_VERSION,
    timestamp,

    excludeScoreD1,
    excludeScoreD2,
    excludeScoreD3,

    rankedExclusions: ranked,
    bestExcludedDozen,
    secondBestExcludedDozen,
    exclusionMargin,

    exclusionAction,
    selectedPair,
    selectedDozens,

    signalQuality,
    confidenceScore,

    horizonConsensus,
    exclusionConsensus,

    familyOutputs,
    familyReliabilities,
    effectiveIndependentFamilies,

    regime,
    regimeStrength,
    entropy,
    zeroDiagnostics,
  };
}
