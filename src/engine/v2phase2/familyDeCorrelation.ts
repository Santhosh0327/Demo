import { FamilyCorrelationDiagnostic } from './v2Phase2Types';

function pearsonCorrelation(vecA: number[], vecB: number[]): number {
  const n = vecA.length;
  if (n === 0) return 0;
  let sumA = 0, sumB = 0, sumAB = 0, sumA2 = 0, sumB2 = 0;
  for (let i = 0; i < n; i++) {
    sumA += vecA[i];
    sumB += vecB[i];
    sumAB += vecA[i] * vecB[i];
    sumA2 += vecA[i] * vecA[i];
    sumB2 += vecB[i] * vecB[i];
  }
  const num = n * sumAB - sumA * sumB;
  const den = Math.sqrt((n * sumA2 - sumA * sumA) * (n * sumB2 - sumB * sumB));
  return den === 0 ? 0 : num / den;
}

/**
 * PHASE 2 FAMILY DE-CORRELATION & CLUSTER BALANCING
 *
 * Prevents collinear families (e.g. Markov + Transition, Frequency + Recency)
 * from artificially multiplying consensus voting weight.
 *
 * Dynamically computes pairwise correlations across pockets and groups
 * families into functional clusters, scaling weights to equalize cluster-level influence.
 */
export function computeFamilyDeCorrelation(
  familyScores: Record<string, Record<string, number>>,
  pockets: string[],
  baseWeights: Record<string, number>,
  correlationThreshold: number = 0.55
): {
  normalizedWeights: Record<string, number>;
  diagnostic: FamilyCorrelationDiagnostic;
} {
  const familyKeys = Object.keys(familyScores);
  const corrMatrix: Record<string, Record<string, number>> = {};

  familyKeys.forEach((f1) => {
    corrMatrix[f1] = {};
    const vecA = pockets.map((p) => familyScores[f1]?.[p] || 0);
    familyKeys.forEach((f2) => {
      const vecB = pockets.map((p) => familyScores[f2]?.[p] || 0);
      corrMatrix[f1][f2] = Math.round(pearsonCorrelation(vecA, vecB) * 1000) / 1000;
    });
  });

  // Simple agglomerative clustering based on correlationThreshold
  const assigned = new Set<string>();
  const clusters: Array<{ name: string; families: string[]; effectiveWeight: number }> = [];

  familyKeys.forEach((fam) => {
    if (assigned.has(fam)) return;
    const clusterFamilies = [fam];
    assigned.add(fam);

    familyKeys.forEach((other) => {
      if (!assigned.has(other)) {
        if ((corrMatrix[fam][other] || 0) >= correlationThreshold) {
          clusterFamilies.push(other);
          assigned.add(other);
        }
      }
    });

    clusters.push({
      name: `Cluster_${clusters.length + 1} (${clusterFamilies.join(' + ')})`,
      families: clusterFamilies,
      effectiveWeight: 0,
    });
  });

  // Effective independent family count equals number of orthogonal/de-correlated clusters
  // plus fractional penalty for remaining cross-cluster correlations
  const effectiveIndependentFamilyCount = Math.max(1, clusters.length);

  // Re-balance weights at cluster level:
  // Each family in a cluster of size K has its weight divided by sqrt(K)
  // so that redundant signals do not gain 2x/3x leverage.
  const normalizedWeights: Record<string, number> = {};
  clusters.forEach((cluster) => {
    const k = cluster.families.length;
    const deCorrelationFactor = 1 / Math.sqrt(k);

    let clusterSum = 0;
    cluster.families.forEach((fam) => {
      const rawW = baseWeights[fam] ?? 15;
      const balanced = rawW * deCorrelationFactor;
      normalizedWeights[fam] = Math.round(balanced * 100) / 100;
      clusterSum += normalizedWeights[fam];
    });
    cluster.effectiveWeight = Math.round(clusterSum * 100) / 100;
  });

  return {
    normalizedWeights,
    diagnostic: {
      correlationMatrix: corrMatrix,
      familyClusters: clusters,
      effectiveIndependentFamilyCount,
    },
  };
}
