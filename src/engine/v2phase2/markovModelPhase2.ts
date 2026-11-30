import { SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { MarkovModelPhase2Result } from './v2Phase2Types';
import { shrinkDistribution } from './reliabilityShrinkage';

/**
 * PHASE 2 IMPROVED SEQUENCE / MARKOV MODEL
 *
 * Implements:
 * 1. Strict hierarchical backoff: Order-2 -> Order-1 -> Global empirical prior.
 * 2. Empirical Bayes reliability shrinkage with tau shrinkage factor.
 * 3. Never outputs 0.0 probability for unobserved transitions.
 * 4. Reliability metric scales with statistical sample count to gate downstream aggregator influence.
 */
export function computeMarkovModelPhase2(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  minOrder2Samples: number = 3,
  minOrder1Samples: number = 2
): MarkovModelPhase2Result {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const pocketCount = allPockets.length || 37;
  const uniformPrior = 1 / pocketCount;

  // Base uniform prior distribution
  const globalPriorMap: Record<string, number> = {};
  allPockets.forEach((p) => (globalPriorMap[p] = uniformPrior));

  if (!spins || spins.length < 2) {
    const rawScores: Record<string, number> = {};
    allPockets.forEach((p) => (rawScores[p] = uniformPrior));
    return {
      pocketScores: rawScores,
      orderUsed: 0,
      sampleSize: 0,
      backoffUsed: 'GLOBAL_PRIOR',
      smoothedProbability: rawScores,
      reliability: 0.05,
      diagnostics: {},
    };
  }

  const normSpins = spins.map((s) => normalizePocket(s.number));
  const totalSpins = normSpins.length;

  // 1. Empirical global pocket distribution (Backoff Level 0)
  const globalCounts: Record<string, number> = {};
  allPockets.forEach((p) => (globalCounts[p] = 0));
  normSpins.forEach((s) => (globalCounts[s] = (globalCounts[s] || 0) + 1));

  const empiricalGlobalPrior: Record<string, number> = {};
  allPockets.forEach((p) => {
    // Laplace-smoothed empirical prior
    empiricalGlobalPrior[p] = (globalCounts[p] + 1) / (totalSpins + pocketCount);
  });

  // 2. Order-1 Context: Previous pocket (T-1)
  const last1 = normSpins[normSpins.length - 1];
  const order1Counts: Record<string, number> = {};
  allPockets.forEach((p) => (order1Counts[p] = 0));
  let order1Total = 0;

  for (let i = 0; i < normSpins.length - 1; i++) {
    if (normSpins[i] === last1) {
      const nextPocket = normSpins[i + 1];
      order1Counts[nextPocket] = (order1Counts[nextPocket] || 0) + 1;
      order1Total++;
    }
  }

  // Shrink Order-1 towards empirical global prior with tau = 10
  const order1Shrunk = shrinkDistribution(
    allPockets,
    order1Counts,
    order1Total,
    empiricalGlobalPrior,
    10.0,
    1
  );

  // 3. Order-2 Context: (T-2, T-1)
  let order2Total = 0;
  const order2Counts: Record<string, number> = {};
  allPockets.forEach((p) => (order2Counts[p] = 0));

  if (normSpins.length >= 3) {
    const last2 = normSpins[normSpins.length - 2];
    for (let i = 0; i < normSpins.length - 2; i++) {
      if (normSpins[i] === last2 && normSpins[i + 1] === last1) {
        const nextPocket = normSpins[i + 2];
        order2Counts[nextPocket] = (order2Counts[nextPocket] || 0) + 1;
        order2Total++;
      }
    }
  }

  // Decide backoff level
  let finalDistribution: Record<string, number>;
  let finalReliability: number;
  let orderUsed: 0 | 1 | 2;
  let backoffUsed: 'ORDER_2' | 'ORDER_1' | 'GLOBAL_PRIOR';
  let finalDiagnostics: MarkovModelPhase2Result['diagnostics'];

  if (order2Total >= minOrder2Samples) {
    // Order-2 active: shrink towards Order-1 shrunk distribution as prior
    const order2Shrunk = shrinkDistribution(
      allPockets,
      order2Counts,
      order2Total,
      order1Shrunk.shrunkDistribution,
      6.0,
      2
    );
    finalDistribution = order2Shrunk.shrunkDistribution;
    finalReliability = order2Shrunk.reliability;
    orderUsed = 2;
    backoffUsed = 'ORDER_2';
    finalDiagnostics = order2Shrunk.diagnostics;
  } else if (order1Total >= minOrder1Samples) {
    // Order-1 active: shrunk towards empirical global prior
    finalDistribution = order1Shrunk.shrunkDistribution;
    finalReliability = order1Shrunk.reliability;
    orderUsed = 1;
    backoffUsed = 'ORDER_1';
    finalDiagnostics = order1Shrunk.diagnostics;
  } else {
    // Global prior active: safe baseline, low reliability
    finalDistribution = empiricalGlobalPrior;
    finalReliability = Math.min(0.2, Math.round((totalSpins / 100) * 100) / 100);
    orderUsed = 0;
    backoffUsed = 'GLOBAL_PRIOR';
    finalDiagnostics = {};
    allPockets.forEach((p) => {
      finalDiagnostics[p] = {
        sampleSize: totalSpins,
        rawEstimate: empiricalGlobalPrior[p],
        priorEstimate: uniformPrior,
        reliability: finalReliability,
        shrunkEstimate: empiricalGlobalPrior[p],
        backoffLevel: 0,
      };
    });
  }

  // Normalize scores to [0, 1] relative ranking strength without crushing zero values
  const maxProb = Math.max(...Object.values(finalDistribution), 0.0001);
  const minProb = Math.min(...Object.values(finalDistribution));
  const range = maxProb - minProb || 0.0001;

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p) => {
    // Map probabilities smoothly to scores; lowest probability pocket still receives baseline > 0
    const normalized = (finalDistribution[p] - minProb) / range;
    // Base 0.15 floor so unobserved transitions never get punished as "impossible"
    pocketScores[p] = Math.round((0.15 + 0.85 * normalized) * 10000) / 10000;
  });

  return {
    pocketScores,
    orderUsed,
    sampleSize: orderUsed === 2 ? order2Total : orderUsed === 1 ? order1Total : totalSpins,
    backoffUsed,
    smoothedProbability: finalDistribution,
    reliability: finalReliability,
    diagnostics: finalDiagnostics,
  };
}
