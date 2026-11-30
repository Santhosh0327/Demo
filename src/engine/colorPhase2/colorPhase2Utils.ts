import { SpinItem } from '../../types/roulette';
import { computeHistoryHash } from '../../utils/canonicalEngine';
import {
  BLACK_POCKETS,
  CompetitorStats,
  getPocketColor,
  Phase2SignalBreakdown,
  RAW_EUROPEAN_COLOR_PROBABILITY,
  RED_POCKETS,
  RouletteColor,
  ZERO_POCKETS,
} from './colorPhase2Types';

/**
 * Validates the European roulette color mapping.
 * Asserts 18 RED pockets, 18 BLACK pockets, 1 ZERO pocket,
 * mutually exclusive and exhaustive across 0-36.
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
 * Calculates 95% Wilson Score Confidence Interval for binomial proportion.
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

  const lower = Math.max(0, Math.round((center - margin) * 1000) / 10);
  const upper = Math.min(100, Math.round((center + margin) * 1000) / 10);
  return [lower, upper];
}

/**
 * Computes deterministic history hash from SpinItems.
 */
export function computeColorP2HistoryHash(spins: SpinItem[]): string {
  return computeHistoryHash(spins);
}

/**
 * Creates empty CompetitorStats starting at 0/0.
 */
export function createInitialCompetitorStats(): CompetitorStats {
  return {
    predictions: 0,
    hits: 0,
    misses: 0,
    noSignalCount: 0,
    accuracy: 0,
    coverage: 0,
    diffVsReferencePp: 0,
    wilsonCi95: [0, 0],
  };
}

/**
 * Creates empty Phase2SignalBreakdown starting at 0/0.
 */
export function createInitialSignalBreakdown(): Phase2SignalBreakdown {
  return {
    strong: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    medium: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    weak: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    noSignal: { count: 0 },
  };
}

/**
 * Helper to update CompetitorStats given a new evaluation result.
 */
export function updateCompetitorStats(
  prev: CompetitorStats,
  result: 'HIT' | 'MISS' | 'NOT_EVALUATED'
): CompetitorStats {
  const isHit = result === 'HIT';
  const isMiss = result === 'MISS';
  const isEvaluated = isHit || isMiss;

  const hits = prev.hits + (isHit ? 1 : 0);
  const misses = prev.misses + (isMiss ? 1 : 0);
  const predictions = hits + misses;
  const noSignalCount = prev.noSignalCount + (result === 'NOT_EVALUATED' ? 1 : 0);
  const totalOpportunities = predictions + noSignalCount;

  const accuracy = predictions > 0 ? Math.round((hits / predictions) * 10000) / 100 : 0;
  const coverage =
    totalOpportunities > 0 ? Math.round((predictions / totalOpportunities) * 10000) / 100 : 0;

  const diffVsReferencePp =
    predictions > 0
      ? Math.round((accuracy - RAW_EUROPEAN_COLOR_PROBABILITY * 100) * 100) / 100
      : 0;

  const wilsonCi95 = calculateWilsonConfidenceInterval(hits, predictions);

  return {
    predictions,
    hits,
    misses,
    noSignalCount,
    accuracy,
    coverage,
    diffVsReferencePp,
    wilsonCi95,
  };
}
