import { SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { getPocketSectorIndex } from './sectorTransitionModel';
import { RegimeDiagnostics, RegimeState } from './v2Types';

/**
 * Calculates Shannon entropy of a distribution array.
 */
export function calculateShannonEntropy(probs: number[]): number {
  let entropy = 0;
  probs.forEach((p) => {
    if (p > 0) {
      entropy -= p * Math.log2(p);
    }
  });
  return entropy;
}

/**
 * Detects pre-spin distribution changes and returns regime state and strength.
 */
export function computeRegimeDetector(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  windowDivergence: number = 0
): RegimeDiagnostics {
  const totalSpins = spins.length;
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const pocketCount = allPockets.length || 37;

  if (totalSpins < 10) {
    return {
      state: 'LOW_INFORMATION',
      strength: 0,
      distributionChange: 0,
      entropyChange: 0,
      sectorDistributionChange: 0,
      rankingInstability: 0,
      windowDivergence: 0,
    };
  }

  const normSpins = spins.map((s) => normalizePocket(s.number));

  // 1. Rolling distribution change (last 15 vs prior 35)
  const recent15 = normSpins.slice(-15);
  const prior35 = normSpins.slice(-50, -15);

  const freq15: Record<string, number> = {};
  const freq35: Record<string, number> = {};
  allPockets.forEach((p) => {
    freq15[p] = 0;
    freq35[p] = 0;
  });

  recent15.forEach((s) => (freq15[s] = (freq15[s] || 0) + 1));
  prior35.forEach((s) => (freq35[s] = (freq35[s] || 0) + 1));

  let distDiffSum = 0;
  allPockets.forEach((p) => {
    const p15 = freq15[p] / (recent15.length || 1);
    const p35 = freq35[p] / (prior35.length || 1);
    distDiffSum += Math.abs(p15 - p35);
  });
  const distributionChange = Math.min(1.0, Math.round((distDiffSum / 2.0) * 100) / 100);

  // 2. Entropy Change
  const p15Arr = allPockets.map((p) => (freq15[p] + 0.01) / (recent15.length + 0.01 * pocketCount));
  const p35Arr = allPockets.map((p) => (freq35[p] + 0.01) / (prior35.length + 0.01 * pocketCount));
  const entropy15 = calculateShannonEntropy(p15Arr);
  const entropy35 = calculateShannonEntropy(p35Arr);
  const maxEntropy = Math.log2(pocketCount);
  const normEntropyDiff = Math.abs(entropy15 - entropy35) / maxEntropy;
  const entropyChange = Math.min(1.0, Math.round(normEntropyDiff * 100) / 100);

  // 3. Sector Distribution Change
  const secCounts15 = [0, 0, 0, 0, 0, 0];
  const secCounts35 = [0, 0, 0, 0, 0, 0];
  recent15.forEach((s) => secCounts15[getPocketSectorIndex(s)]++);
  prior35.forEach((s) => secCounts35[getPocketSectorIndex(s)]++);

  let secDiffSum = 0;
  for (let i = 0; i < 6; i++) {
    const p15 = secCounts15[i] / (recent15.length || 1);
    const p35 = secCounts35[i] / (prior35.length || 1);
    secDiffSum += Math.abs(p15 - p35);
  }
  const sectorDistributionChange = Math.min(1.0, Math.round((secDiffSum / 2.0) * 100) / 100);

  // 4. Ranking Instability
  const rankingInstability = Math.min(1.0, Math.round((distributionChange + windowDivergence) / 2.0 * 100) / 100);

  // Overall Regime Strength (composite score 0..1 representing degree of instability/change)
  const compositeInstability =
    0.3 * distributionChange +
    0.2 * entropyChange +
    0.2 * sectorDistributionChange +
    0.3 * windowDivergence;

  const strength = Math.min(1.0, Math.round(compositeInstability * 100) / 100);

  let state: RegimeState = 'STABLE';
  if (totalSpins < 15) {
    state = 'LOW_INFORMATION';
  } else if (strength >= 0.65) {
    state = 'HIGH_VOLATILITY';
  } else if (strength >= 0.35) {
    state = 'TRANSITIONING';
  } else {
    state = 'STABLE';
  }

  return {
    state,
    strength,
    distributionChange,
    entropyChange,
    sectorDistributionChange,
    rankingInstability,
    windowDivergence,
  };
}
