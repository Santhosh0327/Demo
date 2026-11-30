import { SpinItem } from '../../types/roulette';
import { getPocketColor, RouletteColor } from '../colorPrediction/colorTypes';
import { ColorPhase3RawFeatures, ColorWindowMetrics } from './colorPhase3Types';

/**
 * Calculates Shannon entropy for binary color distribution (Red vs Black).
 * Zero pockets are excluded from conditional binary entropy calculation.
 */
function calculateBinaryEntropy(pRed: number, pBlack: number): number {
  if (pRed <= 0 || pBlack <= 0) return 0;
  const h = -(pRed * Math.log2(pRed) + pBlack * Math.log2(pBlack));
  return Math.max(0, Math.min(1, h));
}

/**
 * Computes window metrics for a specific window slice of spins.
 */
function computeWindowMetrics(spins: SpinItem[], windowSize: number | 'full'): ColorWindowMetrics {
  const slice = windowSize === 'full' ? spins : spins.slice(-windowSize);
  let redCount = 0;
  let blackCount = 0;
  let zeroCount = 0;

  for (const s of slice) {
    const col = getPocketColor(s.number);
    if (col === 'RED') redCount++;
    else if (col === 'BLACK') blackCount++;
    else if (col === 'ZERO') zeroCount++;
  }

  const nonZeroTotal = redCount + blackCount;
  const redShare = nonZeroTotal > 0 ? redCount / nonZeroTotal : 0.5;
  const blackShare = nonZeroTotal > 0 ? blackCount / nonZeroTotal : 0.5;
  const imbalance = Math.abs(redShare - 0.5);
  const entropy = nonZeroTotal > 0 ? calculateBinaryEntropy(redShare, blackShare) : 1.0;

  return {
    windowSize,
    redCount,
    blackCount,
    zeroCount,
    totalConsidered: slice.length,
    redShare: Number(redShare.toFixed(4)),
    blackShare: Number(blackShare.toFixed(4)),
    imbalance: Number(imbalance.toFixed(4)),
    entropy: Number(entropy.toFixed(4)),
  };
}

/**
 * Extracts raw descriptive features using strictly pre-spin history up to T-1.
 * Never accesses outcome at index T.
 */
export function extractColorPhase3Features(spins: SpinItem[]): ColorPhase3RawFeatures {
  const w5 = computeWindowMetrics(spins, 5);
  const w10 = computeWindowMetrics(spins, 10);
  const w15 = computeWindowMetrics(spins, 15);
  const w20 = computeWindowMetrics(spins, 20);
  const w30 = computeWindowMetrics(spins, 30);
  const w50 = computeWindowMetrics(spins, 50);
  const w75 = computeWindowMetrics(spins, 75);
  const w100 = computeWindowMetrics(spins, 100);
  const full = computeWindowMetrics(spins, 'full');

  // Streak & Alternation
  let currentStreakColor: RouletteColor | null = null;
  let currentStreakLength = 0;
  let alternationStreakLength = 0;

  if (spins.length > 0) {
    const lastPocket = spins[spins.length - 1].number;
    currentStreakColor = getPocketColor(lastPocket);

    // Consecutive same-color streak
    for (let i = spins.length - 1; i >= 0; i--) {
      const pocket = spins[i].number;
      const col = getPocketColor(pocket);
      if (col === currentStreakColor) {
        currentStreakLength++;
      } else {
        break;
      }
    }

    // Alternation streak (R-B-R-B or B-R-B-R, zeros break alternation)
    let prevCol: RouletteColor | null = null;
    for (let i = spins.length - 1; i >= 0; i--) {
      const pocket = spins[i].number;
      const col = getPocketColor(pocket);
      if (col === 'ZERO') break;
      if (prevCol === null) {
        prevCol = col;
        alternationStreakLength = 1;
      } else if (col !== prevCol) {
        alternationStreakLength++;
        prevCol = col;
      } else {
        break;
      }
    }
  }

  // First-order Markov transitions (Laplace smoothed with alpha=1, beta=2)
  let rrCount = 0;
  let rbCount = 0;
  let brCount = 0;
  let bbCount = 0;

  for (let i = 0; i < spins.length - 1; i++) {
    const c1 = getPocketColor(spins[i].number);
    const c2 = getPocketColor(spins[i + 1].number);
    if (c1 === 'RED' && c2 === 'RED') rrCount++;
    else if (c1 === 'RED' && c2 === 'BLACK') rbCount++;
    else if (c1 === 'BLACK' && c2 === 'RED') brCount++;
    else if (c1 === 'BLACK' && c2 === 'BLACK') bbCount++;
  }

  const lastPocket = spins.length > 0 ? spins[spins.length - 1].number : '0';
  const lastColor = getPocketColor(lastPocket);

  let pRedAfterLast = 0.5;
  let pBlackAfterLast = 0.5;

  if (lastColor === 'RED') {
    const totalAfterRed = rrCount + rbCount;
    // Laplace smoothing: (count + 1) / (total + 2)
    pRedAfterLast = (rrCount + 1) / (totalAfterRed + 2);
    pBlackAfterLast = (rbCount + 1) / (totalAfterRed + 2);
  } else if (lastColor === 'BLACK') {
    const totalAfterBlack = brCount + bbCount;
    pRedAfterLast = (brCount + 1) / (totalAfterBlack + 2);
    pBlackAfterLast = (bbCount + 1) / (totalAfterBlack + 2);
  }

  // Divergences (short vs long)
  const div_w5_w20 = Number((w5.redShare - w20.redShare).toFixed(4));
  const div_w10_w30 = Number((w10.redShare - w30.redShare).toFixed(4));
  const div_w10_w50 = Number((w10.redShare - w50.redShare).toFixed(4));
  const div_w20_w50 = Number((w20.redShare - w50.redShare).toFixed(4));
  const div_w20_w100 = Number((w20.redShare - w100.redShare).toFixed(4));

  // Multi-window slope (linear regression of redShare over window sizes [5, 10, 20, 50, 100])
  const xVals = [5, 10, 20, 50, 100];
  const yVals = [w5.redShare, w10.redShare, w20.redShare, w50.redShare, w100.redShare];
  const n = xVals.length;
  const sumX = xVals.reduce((a, b) => a + b, 0);
  const sumY = yVals.reduce((a, b) => a + b, 0);
  const sumXY = xVals.reduce((acc, x, idx) => acc + x * yVals[idx], 0);
  const sumX2 = xVals.reduce((acc, x) => acc + x * x, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);

  // Window dispersion (variance across redShares)
  const meanRedShare = sumY / n;
  const variance = yVals.reduce((acc, y) => acc + Math.pow(y - meanRedShare, 2), 0) / n;
  const dispersion = Math.sqrt(variance);

  return {
    windows: {
      w5,
      w10,
      w15,
      w20,
      w30,
      w50,
      w75,
      w100,
      full,
    },
    streak: {
      currentStreakColor,
      currentStreakLength,
      alternationStreakLength,
    },
    transition: {
      lastColor,
      rrCount,
      rbCount,
      brCount,
      bbCount,
      pRedAfterLast: Number(pRedAfterLast.toFixed(4)),
      pBlackAfterLast: Number(pBlackAfterLast.toFixed(4)),
    },
    divergence: {
      div_w5_w20,
      div_w10_w30,
      div_w10_w50,
      div_w20_w50,
      div_w20_w100,
    },
    slope: Number(slope.toFixed(6)),
    dispersion: Number(dispersion.toFixed(4)),
  };
}
