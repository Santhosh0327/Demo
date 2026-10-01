import { SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import {
  computeFamilyAFrequency,
  computeFamilyBRecency,
  computeFamilyCTransition,
  computeFamilyDMarkov,
  computeFamilyEWheelGeometry,
  computeFamilyFSectorTransition,
  computeFamilyGCandidateDynamics,
} from './featureFamilies';
import { CandidateDynamicsItem, FamilyDiagnostic } from './v2Types';

export const DEFAULT_V2_FAMILY_WEIGHTS: Record<string, number> = {
  familyA_frequency: 20,
  familyB_recency: 15,
  familyC_transition: 20,
  familyD_markov: 20,
  familyE_wheelGeometry: 15,
  familyF_sectorTransition: 10,
  familyG_candidateDynamics: 10,
};

/**
 * Computes cosine similarity between two numeric vectors.
 */
export function computeCosineSimilarity(vecA: number[], vecB: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Aggregates all 7 feature families into candidate scores and family diagnostics.
 */
export function aggregateFeatureFamilies(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  familyWeights: Record<string, number> = DEFAULT_V2_FAMILY_WEIGHTS,
  previousDynamics?: Record<string, CandidateDynamicsItem>
): {
  pocketScores: Record<string, number>;
  familyDiagnostics: Record<string, FamilyDiagnostic>;
  candidateDynamics: Record<string, CandidateDynamicsItem>;
  activeFamilies: string[];
  inactiveFamilies: string[];
  effectiveIndependentFamilies: number;
  familyAgreement: number;
  sampleReliability: number;
} {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);

  // Compute each family's diagnostic
  const famA = computeFamilyAFrequency(spins, wheelType);
  const famB = computeFamilyBRecency(spins, wheelType);
  const famC = computeFamilyCTransition(spins, wheelType);
  const famD = computeFamilyDMarkov(spins, wheelType);
  const famE = computeFamilyEWheelGeometry(spins, wheelType);
  const famF = computeFamilyFSectorTransition(spins, wheelType);
  const { diagnostic: famG, dynamicsMap } = computeFamilyGCandidateDynamics(
    spins,
    wheelType,
    previousDynamics
  );

  const familyDiagnostics: Record<string, FamilyDiagnostic> = {
    familyA_frequency: famA,
    familyB_recency: famB,
    familyC_transition: famC,
    familyD_markov: famD,
    familyE_wheelGeometry: famE,
    familyF_sectorTransition: famF,
    familyG_candidateDynamics: famG,
  };

  const activeFamilies: string[] = [];
  const inactiveFamilies: string[] = [];
  const activeVectors: number[][] = [];
  let totalReliabilitySum = 0;
  let activeCount = 0;
  let effectiveIndependentCount = 0;

  Object.values(familyDiagnostics).forEach((diag) => {
    if (diag.activationState === 'ACTIVE' || diag.activationState === 'SPARSE') {
      activeFamilies.push(diag.name);
      const vec = allPockets.map((p) => diag.pocketScores[p] || 0);
      activeVectors.push(vec);
      totalReliabilitySum += diag.reliability;
      activeCount++;
      if (diag.reliability >= 0.2) {
        effectiveIndependentCount++;
      }
    } else {
      inactiveFamilies.push(diag.name);
    }
  });

  // Calculate Family Agreement (average pairwise cosine similarity among active families)
  let pairSimSum = 0;
  let pairCount = 0;
  for (let i = 0; i < activeVectors.length; i++) {
    for (let j = i + 1; j < activeVectors.length; j++) {
      pairSimSum += computeCosineSimilarity(activeVectors[i], activeVectors[j]);
      pairCount++;
    }
  }
  const familyAgreement =
    pairCount > 0 ? Math.max(0, Math.round((pairSimSum / pairCount) * 100) / 100) : 0.5;

  const sampleReliability =
    activeCount > 0 ? Math.round((totalReliabilitySum / activeCount) * 100) / 100 : 0;

  // Aggregate pocket scores: PocketScore[p] = Sum_f ( Weight[f] * Reliability[f] * Score[f][p] )
  const aggregatedRaw: Record<string, number> = {};
  allPockets.forEach((p) => (aggregatedRaw[p] = 0));

  let totalWeightSum = 0;
  Object.entries(familyDiagnostics).forEach(([famId, diag]) => {
    const weight = familyWeights[famId] || 10;
    const effectiveWeight = weight * (diag.reliability > 0 ? diag.reliability : 0.1);
    totalWeightSum += effectiveWeight;

    allPockets.forEach((p) => {
      const pScore = diag.pocketScores[p] || 0;
      aggregatedRaw[p] += effectiveWeight * pScore;
    });
  });

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p) => {
    const norm = totalWeightSum > 0 ? aggregatedRaw[p] / totalWeightSum : aggregatedRaw[p];
    pocketScores[p] = Math.round(norm * 10000) / 10000;
  });

  return {
    pocketScores,
    familyDiagnostics,
    candidateDynamics: dynamicsMap,
    activeFamilies,
    inactiveFamilies,
    effectiveIndependentFamilies: effectiveIndependentCount,
    familyAgreement,
    sampleReliability,
  };
}
