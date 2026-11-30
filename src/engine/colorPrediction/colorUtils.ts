import { SpinItem } from '../../types/roulette';
import { computeHistoryHash } from '../../utils/canonicalEngine';
import {
  BLACK_POCKETS,
  ColorBankrollSimulation,
  ColorCalibrationBucket,
  getPocketColor,
  RAW_COLOR_REFERENCE,
  RED_POCKETS,
  RouletteColor,
  SignalQualityLabel,
  ZERO_POCKETS,
} from './colorTypes';

/**
 * Validates the European roulette color mapping.
 * Ensures 18 RED pockets, 18 BLACK pockets, 1 ZERO pocket, mutually exclusive and exhaustive across 0-36.
 */
export function verifyEuropeanColorMapping(): {
  isValid: boolean;
  redCount: number;
  blackCount: number;
  zeroCount: number;
  errors: string[];
} {
  const errors: string[] = [];
  const seenPockets = new Set<number>();

  const redCount = RED_POCKETS.length;
  const blackCount = BLACK_POCKETS.length;
  const zeroCount = ZERO_POCKETS.length;

  if (redCount !== 18) {
    errors.push(`Expected 18 RED pockets, found ${redCount}`);
  }
  if (blackCount !== 18) {
    errors.push(`Expected 18 BLACK pockets, found ${blackCount}`);
  }
  if (zeroCount !== 1) {
    errors.push(`Expected 1 ZERO pocket, found ${zeroCount}`);
  }

  // Check 0-36
  for (let i = 0; i <= 36; i++) {
    const color = getPocketColor(i);
    if (i === 0 && color !== 'ZERO') {
      errors.push(`Pocket 0 did not map to ZERO (got ${color})`);
    } else if (i !== 0 && color === 'ZERO') {
      errors.push(`Pocket ${i} incorrectly mapped to ZERO`);
    }

    if (RED_POCKETS.includes(i)) {
      if (seenPockets.has(i)) errors.push(`Pocket ${i} duplicated`);
      seenPockets.add(i);
    }
    if (BLACK_POCKETS.includes(i)) {
      if (seenPockets.has(i)) errors.push(`Pocket ${i} duplicated`);
      seenPockets.add(i);
    }
    if (ZERO_POCKETS.includes(i)) {
      if (seenPockets.has(i)) errors.push(`Pocket ${i} duplicated`);
      seenPockets.add(i);
    }
  }

  if (seenPockets.size !== 37) {
    errors.push(`Expected 37 distinct pockets, found ${seenPockets.size}`);
  }

  return {
    isValid: errors.length === 0,
    redCount,
    blackCount,
    zeroCount,
    errors,
  };
}

/**
 * Calculates 95% Wilson Score Confidence Interval.
 */
export function calculateWilsonConfidenceInterval(
  hits: number,
  n: number,
  z: number = 1.96
): [number, number] {
  if (n <= 0) return [0, 0];
  const p = hits / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;

  const lower = Math.max(0, Math.round((center - margin) * 10000) / 100);
  const upper = Math.min(100, Math.round((center + margin) * 10000) / 100);
  return [lower, upper];
}

/**
 * Calculates normalized Shannon entropy in [0, 1] for RED, BLACK, ZERO counts.
 */
export function calculateColorEntropy(
  redCount: number,
  blackCount: number,
  zeroCount: number
): number {
  const total = redCount + blackCount + zeroCount;
  if (total <= 0) return 1.0;

  const pRed = redCount / total;
  const pBlack = blackCount / total;
  const pZero = zeroCount / total;

  let entropy = 0;
  if (pRed > 0) entropy -= pRed * Math.log2(pRed);
  if (pBlack > 0) entropy -= pBlack * Math.log2(pBlack);
  if (pZero > 0) entropy -= pZero * Math.log2(pZero);

  // Maximum entropy for 3 states is log2(3) ≈ 1.58496
  const maxEntropy = Math.log2(3);
  return Math.min(1.0, Math.max(0.0, entropy / maxEntropy));
}

/**
 * Computes deterministic history hash from SpinItems.
 */
export function computeColorHistoryHash(spins: SpinItem[]): string {
  return computeHistoryHash(spins);
}

/**
 * Creates initial empty calibration buckets.
 */
export function createInitialCalibrationBuckets(): ColorCalibrationBucket[] {
  return [
    { range: '0-20%', minConfidence: 0, maxConfidence: 20, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '20-40%', minConfidence: 20, maxConfidence: 40, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '40-60%', minConfidence: 40, maxConfidence: 60, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '60-80%', minConfidence: 60, maxConfidence: 80, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '80-100%', minConfidence: 80, maxConfidence: 100, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
  ];
}

/**
 * Creates initial signal quality stats dictionary.
 */
export function createInitialSignalQualityStats(): Record<
  SignalQualityLabel,
  { total: number; hits: number; misses: number; hitRate: number; coverage: number }
> {
  return {
    STRONG: { total: 0, hits: 0, misses: 0, hitRate: 0, coverage: 0 },
    MEDIUM: { total: 0, hits: 0, misses: 0, hitRate: 0, coverage: 0 },
    WEAK: { total: 0, hits: 0, misses: 0, hitRate: 0, coverage: 0 },
    NO_SIGNAL: { total: 0, hits: 0, misses: 0, hitRate: 0, coverage: 0 },
  };
}

/**
 * Creates initial informational bankroll simulation.
 */
export function createInitialBankrollSimulation(): ColorBankrollSimulation {
  return {
    startingBankroll: 4000,
    stakePerPrediction: 100,
    totalAmountStaked: 0,
    grossReturns: 0,
    netPnl: 0,
    endingBankroll: 4000,
    lowestBankroll: 4000,
    highestBankroll: 4000,
    maxDrawdown: 0,
    becameInsufficient: false,
  };
}
