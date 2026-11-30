import { SpinItem } from '../../types/roulette';
import {
  ColorP3AntiInertiaDiagnostics,
  ColorP3CompetitorStats,
  ColorP3EvaluationRecord,
  ColorP3PredictionCycle,
  ColorP3SignalBreakdown,
  RAW_EUROPEAN_COLOR_PROBABILITY,
} from './colorPhase3Types';

/**
 * Computes a deterministic string hash for a sequence of spins.
 */
export function computePhase3HistoryHash(spins: SpinItem[]): string {
  if (!spins || spins.length === 0) return 'h_empty';
  let hash = 5381;
  for (let i = 0; i < spins.length; i++) {
    const s = spins[i].number;
    for (let j = 0; j < s.length; j++) {
      hash = (hash << 5) + hash + s.charCodeAt(j);
      hash = hash & hash;
    }
  }
  return `h_${spins.length}_${Math.abs(hash).toString(36)}`;
}

/**
 * 95% Wilson Score Confidence Interval for binomial proportion.
 */
export function calculateWilsonScoreInterval(
  hits: number,
  total: number,
  z: number = 1.95996
): [number, number] {
  if (total <= 0) return [0, 0];
  const p = hits / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  const lower = Math.max(0, center - margin);
  const upper = Math.min(1, center + margin);
  return [Number(lower.toFixed(4)), Number(upper.toFixed(4))];
}

/**
 * Recalculates stats for a single competitor across evaluation records.
 */
export function calculateCompetitorStats(
  evaluations: ColorP3EvaluationRecord[],
  competitorKey: 'phase1' | 'baseline50' | 'phase2' | 'phase3',
  totalOpportunities: number
): ColorP3CompetitorStats {
  // Deduplicate evaluations by spinNumber to strictly prevent double-counting
  const seenSpins = new Set<number>();
  const uniqueEvaluations: ColorP3EvaluationRecord[] = [];
  for (const record of evaluations) {
    if (!seenSpins.has(record.spinNumber)) {
      seenSpins.add(record.spinNumber);
      uniqueEvaluations.push(record);
    }
  }

  let hits = 0;
  let misses = 0;
  let noSignalCount = 0;
  let redPredictions = 0;
  let redHits = 0;
  let redMisses = 0;
  let blackPredictions = 0;
  let blackHits = 0;
  let blackMisses = 0;
  let greenCount = 0;

  for (const record of uniqueEvaluations) {
    const pred = record[`${competitorKey}Prediction`];
    const res = record[`${competitorKey}Result`];

    if (record.actualColor === 'ZERO') {
      greenCount++;
    }

    if (pred === 'NO_SIGNAL' || res === 'NOT_EVALUATED') {
      noSignalCount++;
    } else {
      if (pred === 'RED') {
        redPredictions++;
        if (res === 'HIT') {
          redHits++;
          hits++;
        } else if (res === 'MISS') {
          redMisses++;
          misses++;
        }
      } else if (pred === 'BLACK') {
        blackPredictions++;
        if (res === 'HIT') {
          blackHits++;
          hits++;
        } else if (res === 'MISS') {
          blackMisses++;
          misses++;
        }
      }
    }
  }

  const evaluated = hits + misses;
  const accuracy = evaluated > 0 ? hits / evaluated : 0;
  const coverage = totalOpportunities > 0 ? evaluated / totalOpportunities : 0;
  const diffVsReferencePp =
    evaluated > 0 ? (accuracy - RAW_EUROPEAN_COLOR_PROBABILITY) * 100 : 0;
  const wilsonCi95 = calculateWilsonScoreInterval(hits, evaluated);

  const redAccuracy = redPredictions > 0 ? Number((redHits / redPredictions).toFixed(4)) : 0;
  const blackAccuracy = blackPredictions > 0 ? Number((blackHits / blackPredictions).toFixed(4)) : 0;

  return {
    predictions: evaluated,
    hits,
    misses,
    noSignalCount,
    accuracy: Number(accuracy.toFixed(4)),
    coverage: Number(coverage.toFixed(4)),
    diffVsReferencePp: Number(diffVsReferencePp.toFixed(2)),
    wilsonCi95,
    redPredictions,
    redHits,
    redMisses,
    redAccuracy,
    blackPredictions,
    blackHits,
    blackMisses,
    blackAccuracy,
    greenCount,
  };
}

/**
 * Recalculates Phase-3 Signal breakdown stats.
 */
export function calculatePhase3SignalBreakdown(
  evaluations: ColorP3EvaluationRecord[]
): ColorP3SignalBreakdown {
  // Deduplicate evaluations by spinNumber to strictly prevent double-counting
  const seenSpins = new Set<number>();
  const uniqueEvaluations: ColorP3EvaluationRecord[] = [];
  for (const record of evaluations) {
    if (!seenSpins.has(record.spinNumber)) {
      seenSpins.add(record.spinNumber);
      uniqueEvaluations.push(record);
    }
  }

  const breakdown: ColorP3SignalBreakdown = {
    highEvidence: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    moderateEvidence: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    lowEvidence: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    noSignal: { count: 0 },
  };

  for (const record of uniqueEvaluations) {
    const sig = record.phase3Signal;
    const res = record.phase3Result;

    if (sig === 'NO_SIGNAL' || record.phase3Prediction === 'NO_SIGNAL') {
      breakdown.noSignal.count++;
      continue;
    }

    const bucketKey =
      sig === 'HIGH_EVIDENCE'
        ? 'highEvidence'
        : sig === 'MODERATE_EVIDENCE'
        ? 'moderateEvidence'
        : 'lowEvidence';

    breakdown[bucketKey].predictions++;
    if (res === 'HIT') breakdown[bucketKey].hits++;
    else if (res === 'MISS') breakdown[bucketKey].misses++;
  }

  for (const key of ['highEvidence', 'moderateEvidence', 'lowEvidence'] as const) {
    const b = breakdown[key];
    b.accuracy = b.predictions > 0 ? Number((b.hits / b.predictions).toFixed(4)) : 0;
  }

  return breakdown;
}

/**
 * Calculates anti-inertia diagnostics across Phase-3 predictions.
 */
export function calculateAntiInertiaDiagnostics(
  cycles: ColorP3PredictionCycle[]
): ColorP3AntiInertiaDiagnostics {
  // Deduplicate cycles by spinNumber to strictly prevent double-counting of duplicate cycles
  const seenCycleSpins = new Set<number>();
  const uniqueCycles: ColorP3PredictionCycle[] = [];
  // Prefer cycles that have an active prediction over NO_SIGNAL if duplicate exists
  for (const cycle of cycles) {
    if (!seenCycleSpins.has(cycle.spinNumber)) {
      seenCycleSpins.add(cycle.spinNumber);
      uniqueCycles.push(cycle);
    } else {
      const idx = uniqueCycles.findIndex((c) => c.spinNumber === cycle.spinNumber);
      if (idx !== -1) {
        const existing = uniqueCycles[idx];
        // If current cycle has prediction while existing was NO_SIGNAL (or has larger history), replace it
        if (existing.phase3Prediction === 'NO_SIGNAL' && cycle.phase3Prediction !== 'NO_SIGNAL') {
          uniqueCycles[idx] = cycle;
        } else if (cycle.historyLength > existing.historyLength) {
          uniqueCycles[idx] = cycle;
        }
      }
    }
  }

  let redCount = 0;
  let blackCount = 0;
  let noSignalCount = 0;

  let currentStreak = 0;
  let currentStreakColor: string | null = null;
  let longestRedStreak = 0;
  let longestBlackStreak = 0;

  let repeatCount = 0;
  let switchCount = 0;
  let prevColor: string | null = null;

  for (const cycle of uniqueCycles) {
    const pred = cycle.phase3Prediction;
    if (pred === 'RED') {
      redCount++;
      if (currentStreakColor === 'RED') {
        currentStreak++;
      } else {
        currentStreakColor = 'RED';
        currentStreak = 1;
      }
      longestRedStreak = Math.max(longestRedStreak, currentStreak);
    } else if (pred === 'BLACK') {
      blackCount++;
      if (currentStreakColor === 'BLACK') {
        currentStreak++;
      } else {
        currentStreakColor = 'BLACK';
        currentStreak = 1;
      }
      longestBlackStreak = Math.max(longestBlackStreak, currentStreak);
    } else {
      noSignalCount++;
      currentStreakColor = null;
      currentStreak = 0;
    }

    if (pred === 'RED' || pred === 'BLACK') {
      if (prevColor !== null) {
        if (prevColor === pred) repeatCount++;
        else switchCount++;
      }
      prevColor = pred;
    }
  }

  const directionalTotal = redCount + blackCount;
  const transitionsTotal = repeatCount + switchCount;
  const repeatRate =
    transitionsTotal > 0 ? Number((repeatCount / transitionsTotal).toFixed(4)) : 0;
  const switchRate =
    transitionsTotal > 0 ? Number((switchCount / transitionsTotal).toFixed(4)) : 0;

  let predictionEntropy = 1.0;
  if (directionalTotal > 0) {
    const pR = redCount / directionalTotal;
    const pB = blackCount / directionalTotal;
    if (pR > 0 && pB > 0) {
      predictionEntropy = Number((-(pR * Math.log2(pR) + pB * Math.log2(pB))).toFixed(4));
    } else {
      predictionEntropy = 0;
    }
  }

  return {
    redCount,
    blackCount,
    noSignalCount,
    repeatRate,
    switchRate,
    longestRedStreak,
    longestBlackStreak,
    predictionEntropy,
  };
}

/**
 * Calculates Brier score across settled evaluations:
 * Brier = (1/N) * sum (p_pred - actual_outcome)^2
 */
export function calculateBrierScore(evaluations: ColorP3EvaluationRecord[]): number {
  // Deduplicate evaluations by spinNumber to strictly prevent double-counting
  const seenSpins = new Set<number>();
  const uniqueEvaluations: ColorP3EvaluationRecord[] = [];
  for (const record of evaluations) {
    if (!seenSpins.has(record.spinNumber)) {
      seenSpins.add(record.spinNumber);
      uniqueEvaluations.push(record);
    }
  }

  const evaluated = uniqueEvaluations.filter((e) => e.phase3Result !== 'NOT_EVALUATED');
  if (evaluated.length === 0) return 0;

  let sumSquaredErr = 0;
  for (const record of evaluated) {
    // Probability assigned to the actual color
    const isHit = record.phase3Result === 'HIT';
    const probAssignedToHit = record.phase3Probability;
    const outcome = isHit ? 1 : 0;
    sumSquaredErr += Math.pow(probAssignedToHit - outcome, 2);
  }

  return Number((sumSquaredErr / evaluated.length).toFixed(4));
}
