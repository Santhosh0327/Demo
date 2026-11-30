import { SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { TransitionModelPhase2Result } from './v2Phase2Types';
import { shrinkDistribution } from './reliabilityShrinkage';

/**
 * PHASE 2 IMPROVED TRANSITION / CONDITIONAL MODEL
 *
 * Tracks 1-step and 2-step conditional transitions from the previous pocket (T-1)
 * with Empirical Bayes shrinkage towards the wheel prior distribution.
 *
 * Low sample size lowers reliability but does NOT penalize candidates with zero scores.
 */
export function computeTransitionModelPhase2(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  tau: number = 10.0
): TransitionModelPhase2Result {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const pocketCount = allPockets.length || 37;
  const uniformPrior = 1 / pocketCount;

  const priorDist: Record<string, number> = {};
  allPockets.forEach((p) => (priorDist[p] = uniformPrior));

  if (!spins || spins.length < 2) {
    const rawScores: Record<string, number> = {};
    allPockets.forEach((p) => (rawScores[p] = 0.5));
    return {
      pocketScores: rawScores,
      contextPocket: 'none',
      sampleSize: 0,
      rawTransitionProbability: priorDist,
      shrunkProbability: priorDist,
      reliability: 0.05,
    };
  }

  const normSpins = spins.map((s) => normalizePocket(s.number));
  const totalTransitions = normSpins.length - 1;
  const lastPocket = normSpins[normSpins.length - 1];

  // Count transitions from lastPocket
  const transitionCounts: Record<string, number> = {};
  allPockets.forEach((p) => (transitionCounts[p] = 0));
  let contextSamples = 0;

  for (let i = 0; i < normSpins.length - 1; i++) {
    if (normSpins[i] === lastPocket) {
      const nextP = normSpins[i + 1];
      transitionCounts[nextP] = (transitionCounts[nextP] || 0) + 1;
      contextSamples++;
    }
  }

  // Calculate raw transition probabilities
  const rawTransitionProbability: Record<string, number> = {};
  allPockets.forEach((p) => {
    rawTransitionProbability[p] = contextSamples > 0 ? transitionCounts[p] / contextSamples : uniformPrior;
  });

  // Apply Empirical Bayes shrinkage towards the uniform prior
  const { shrunkDistribution, reliability } = shrinkDistribution(
    allPockets,
    transitionCounts,
    contextSamples,
    priorDist,
    tau,
    1
  );

  // Map shrunk probabilities to normalized family scores [0.15, 1.0]
  // Never assign 0.0 to prevent severe penalties on sparse transitions
  const maxProb = Math.max(...Object.values(shrunkDistribution), 0.0001);
  const minProb = Math.min(...Object.values(shrunkDistribution));
  const range = maxProb - minProb || 0.0001;

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p) => {
    const relNorm = (shrunkDistribution[p] - minProb) / range;
    pocketScores[p] = Math.round((0.15 + 0.85 * relNorm) * 10000) / 10000;
  });

  return {
    pocketScores,
    contextPocket: lastPocket,
    sampleSize: contextSamples,
    rawTransitionProbability,
    shrunkProbability: shrunkDistribution,
    reliability,
  };
}
