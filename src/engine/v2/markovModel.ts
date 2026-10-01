import { SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { MarkovModelResult } from './v2Types';

/**
 * Computes Order-1 and Order-2 Markov transition probabilities with strict backoff logic.
 * Backoff hierarchy: Order-2 -> Order-1 -> Global distribution.
 */
export function computeMarkovModel(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  minOrder2Samples: number = 2
): MarkovModelResult {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const pocketCount = allPockets.length || 37;
  const rawScores: Record<string, number> = {};

  if (!spins || spins.length < 2) {
    const uniform = 1 / pocketCount;
    allPockets.forEach((p) => (rawScores[p] = uniform));
    return {
      markovScore: rawScores,
      sampleSize: 0,
      orderUsed: 0,
      reliability: 0,
    };
  }

  const normSpins = spins.map((s) => normalizePocket(s.number));

  // 1. Calculate global distribution for backoff level 0
  const globalFreq: Record<string, number> = {};
  allPockets.forEach((p) => (globalFreq[p] = 0));
  normSpins.forEach((s) => (globalFreq[s] = (globalFreq[s] || 0) + 1));
  const totalSpins = normSpins.length;

  const globalProb: Record<string, number> = {};
  allPockets.forEach((p) => {
    globalProb[p] = (globalFreq[p] + 0.1) / (totalSpins + 0.1 * pocketCount);
  });

  // 2. Order-1 Context: last spin
  const last1 = normSpins[normSpins.length - 1];
  const order1Transitions = new Map<string, number>();
  let order1Total = 0;

  for (let i = 0; i < normSpins.length - 1; i++) {
    if (normSpins[i] === last1) {
      const next = normSpins[i + 1];
      order1Transitions.set(next, (order1Transitions.get(next) || 0) + 1);
      order1Total++;
    }
  }

  // 3. Order-2 Context: last 2 spins
  let order2Total = 0;
  const order2Transitions = new Map<string, number>();
  if (normSpins.length >= 3) {
    const last2 = normSpins[normSpins.length - 2];
    for (let i = 0; i < normSpins.length - 2; i++) {
      if (normSpins[i] === last2 && normSpins[i + 1] === last1) {
        const next = normSpins[i + 2];
        order2Transitions.set(next, (order2Transitions.get(next) || 0) + 1);
        order2Total++;
      }
    }
  }

  let orderUsed: 0 | 1 | 2 = 0;
  let sampleSize = 0;

  if (order2Total >= minOrder2Samples) {
    // Order-2 active
    orderUsed = 2;
    sampleSize = order2Total;
    allPockets.forEach((p) => {
      const count2 = order2Transitions.get(p) || 0;
      // Interpolate Order-2 with Order-1 backoff
      const p2 = (count2 + 0.1) / (order2Total + 0.1 * pocketCount);
      const count1 = order1Transitions.get(p) || 0;
      const p1 = order1Total > 0 ? (count1 + 0.1) / (order1Total + 0.1 * pocketCount) : globalProb[p];
      rawScores[p] = 0.7 * p2 + 0.3 * p1;
    });
  } else if (order1Total > 0) {
    // Order-1 active with Order-0 backoff
    orderUsed = 1;
    sampleSize = order1Total;
    allPockets.forEach((p) => {
      const count1 = order1Transitions.get(p) || 0;
      const p1 = (count1 + 0.1) / (order1Total + 0.1 * pocketCount);
      rawScores[p] = 0.8 * p1 + 0.2 * globalProb[p];
    });
  } else {
    // Order-0 active (Global empirical distribution)
    orderUsed = 0;
    sampleSize = totalSpins;
    allPockets.forEach((p) => {
      rawScores[p] = globalProb[p];
    });
  }

  // Normalize scores so max is 1.0
  const maxVal = Math.max(...Object.values(rawScores), 0.0001);
  const markovScore: Record<string, number> = {};
  allPockets.forEach((p) => {
    markovScore[p] = Math.round((rawScores[p] / maxVal) * 10000) / 10000;
  });

  const reliability = Math.min(
    1.0,
    Math.round((sampleSize / (orderUsed === 2 ? 5 : 10)) * 100) / 100
  );

  return {
    markovScore,
    sampleSize,
    orderUsed,
    reliability,
  };
}
