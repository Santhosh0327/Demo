import { SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { TransitionModelResult } from './v2Types';

/**
 * Computes 1-step and 2-step transition probabilities with Laplace smoothing and backoff.
 * Ensures Transition feature is active and non-zero when samples exist.
 */
export function computeTransitionModel(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  alpha: number = 0.1
): TransitionModelResult {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const pocketCount = allPockets.length || 37;
  const rawScores: Record<string, number> = {};
  allPockets.forEach((p) => (rawScores[p] = 0));

  if (!spins || spins.length < 2) {
    // Return uniform distribution when no transitions exist
    const uniform = 1 / pocketCount;
    allPockets.forEach((p) => (rawScores[p] = uniform));
    return {
      pocketScores: rawScores,
      sampleSize: 0,
      reliability: 0,
      order1Count: 0,
      order2Count: 0,
    };
  }

  const normSpins = spins.map((s) => normalizePocket(s.number));
  const totalTransitions = normSpins.length - 1;
  const lastPocket = normSpins[normSpins.length - 1];

  // 1. Order-1 Pocket Transitions (T-1 -> target)
  const order1Map = new Map<string, number>();
  let lastPocketTotalTransitions = 0;

  for (let i = 0; i < normSpins.length - 1; i++) {
    const from = normSpins[i];
    const to = normSpins[i + 1];
    if (from === lastPocket) {
      order1Map.set(to, (order1Map.get(to) || 0) + 1);
      lastPocketTotalTransitions++;
    }
  }

  // 2. Order-2 Pocket Transitions ((T-2, T-1) -> target)
  let order2TotalTransitions = 0;
  const order2Map = new Map<string, number>();
  if (normSpins.length >= 3) {
    const prev2 = normSpins[normSpins.length - 2];
    for (let i = 0; i < normSpins.length - 2; i++) {
      if (normSpins[i] === prev2 && normSpins[i + 1] === lastPocket) {
        const to = normSpins[i + 2];
        order2Map.set(to, (order2Map.get(to) || 0) + 1);
        order2TotalTransitions++;
      }
    }
  }

  // Calculate smoothed probabilities for each pocket
  const o1Weight = 0.7;
  const o2Weight = order2TotalTransitions >= 2 ? 0.3 : 0.0;
  const effectiveO1Weight = o2Weight > 0 ? o1Weight : 1.0;

  allPockets.forEach((pocket) => {
    // Order-1 smoothed prob: (count + alpha) / (total + alpha * 37)
    const o1Count = order1Map.get(pocket) || 0;
    const o1Prob =
      lastPocketTotalTransitions > 0
        ? (o1Count + alpha) / (lastPocketTotalTransitions + alpha * pocketCount)
        : 1 / pocketCount;

    // Order-2 smoothed prob
    let o2Prob = 1 / pocketCount;
    if (order2TotalTransitions > 0) {
      const o2Count = order2Map.get(pocket) || 0;
      o2Prob = (o2Count + alpha) / (order2TotalTransitions + alpha * pocketCount);
    }

    rawScores[pocket] = effectiveO1Weight * o1Prob + o2Weight * o2Prob;
  });

  // Normalize pocket scores so max score = 1.0 or sum = 1.0
  const maxScore = Math.max(...Object.values(rawScores), 0.0001);
  const normalizedScores: Record<string, number> = {};
  allPockets.forEach((p) => {
    normalizedScores[p] = Math.round((rawScores[p] / maxScore) * 10000) / 10000;
  });

  // Reliability is function of sample size for lastPocket transitions
  const reliability = Math.min(1.0, Math.round((lastPocketTotalTransitions / 10) * 100) / 100);

  return {
    pocketScores: normalizedScores,
    sampleSize: lastPocketTotalTransitions,
    reliability,
    order1Count: lastPocketTotalTransitions,
    order2Count: order2TotalTransitions,
  };
}
