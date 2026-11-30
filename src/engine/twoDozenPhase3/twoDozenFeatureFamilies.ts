import { SpinItem, WheelType } from '../../types/roulette';
import { normalizePocket } from '../../utils/candidateDiff';
import {
  DozenId,
  FamilyExclusionOutput,
  getPocketDozen,
  ZeroDiagnostics,
  RegimeLabelPhase3,
} from './twoDozenPhase3Types';

const DOZENS: DozenId[] = ['D1', 'D2', 'D3'];
const PRIOR_DOZEN = 12 / 37; // ~0.324324
const PRIOR_ZERO = 1 / 37;   // ~0.027027

// European Wheel Sectors
const VOISINS_POCKETS = [22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25];
const TIERS_POCKETS = [27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33];
const ORPHELINS_POCKETS = [1, 20, 14, 31, 9, 17, 34, 6];

/**
 * Normalizes scores so they lie in [0, 100] and sum to a readable magnitude.
 */
function normalizeScores(scores: Record<DozenId, number>): Record<DozenId, number> {
  const minVal = Math.min(scores.D1, scores.D2, scores.D3);
  const maxVal = Math.max(scores.D1, scores.D2, scores.D3);
  const range = maxVal - minVal;

  if (range < 0.0001) {
    return { D1: 33.33, D2: 33.33, D3: 33.33 };
  }

  const s1 = ((scores.D1 - minVal) / range) * 100;
  const s2 = ((scores.D2 - minVal) / range) * 100;
  const s3 = ((scores.D3 - minVal) / range) * 100;
  const sum = s1 + s2 + s3 || 1;

  return {
    D1: Math.round(((s1 / sum) * 100) * 100) / 100,
    D2: Math.round(((s2 / sum) * 100) * 100) / 100,
    D3: Math.round(((s3 / sum) * 100) * 100) / 100,
  };
}

/**
 * Determines the best excluded dozen from scores (highest score = best to exclude).
 */
function pickExclusionFromScores(scores: Record<DozenId, number>, thresholdDiff: number = 2.0): DozenId | 'NEUTRAL' {
  const sorted = DOZENS.slice().sort((a, b) => scores[b] - scores[a]);
  if (scores[sorted[0]] - scores[sorted[1]] < thresholdDiff) {
    return 'NEUTRAL';
  }
  return sorted[0];
}

/**
 * Computes Zero Diagnostics strictly from pre-spin history.
 */
export function computeZeroDiagnostics(spins: SpinItem[]): ZeroDiagnostics {
  const total = spins.length;
  if (total === 0) {
    return {
      zeroProbabilityDiagnostic: PRIOR_ZERO,
      zeroRecency: 99,
      zeroGap: 99,
      zeroFrequency5: 0,
      zeroFrequency10: 0,
      zeroFrequency20: 0,
      zeroFrequency50: 0,
      zeroTransitionContext: PRIOR_ZERO,
    };
  }

  const numbers = spins.map((s) => normalizePocket(s.number));
  let zeroRecency = 99;
  for (let i = numbers.length - 1; i >= 0; i--) {
    if (numbers[i] === '0') {
      zeroRecency = numbers.length - 1 - i;
      break;
    }
  }

  function countZeroInWindow(w: number): number {
    const slice = numbers.slice(-w);
    return slice.filter((n) => n === '0').length;
  }

  const z5 = countZeroInWindow(5);
  const z10 = countZeroInWindow(10);
  const z20 = countZeroInWindow(20);
  const z50 = countZeroInWindow(50);

  // Transition from last pocket to zero
  const lastPocket = numbers[numbers.length - 1];
  let transitionsFromLast = 0;
  let transitionsToZero = 0;
  for (let i = 0; i < numbers.length - 1; i++) {
    if (numbers[i] === lastPocket) {
      transitionsFromLast++;
      if (numbers[i + 1] === '0') {
        transitionsToZero++;
      }
    }
  }

  // Empirical Bayes shrinkage toward wheel prior (1/37)
  const lambda = transitionsFromLast / (transitionsFromLast + 10);
  const zeroTransitionContext = transitionsFromLast > 0
    ? lambda * (transitionsToZero / transitionsFromLast) + (1 - lambda) * PRIOR_ZERO
    : PRIOR_ZERO;

  // Bayesian overall probability with Beta(1, 36) prior
  const totalZeros = numbers.filter((n) => n === '0').length;
  const zeroProbabilityDiagnostic = (totalZeros + 1) / (total + 37);

  return {
    zeroProbabilityDiagnostic,
    zeroRecency,
    zeroGap: zeroRecency,
    zeroFrequency5: z5 / 5,
    zeroFrequency10: z10 / 10,
    zeroFrequency20: z20 / 20,
    zeroFrequency50: z50 / Math.min(50, total),
    zeroTransitionContext,
  };
}

/**
 * FAMILY A — MULTI-WINDOW FREQUENCY
 * Measures frequency, expected frequency, deviation, short-vs-long momentum, acceleration/deceleration.
 * Low sustained frequency + decelerating momentum = strong exclusion candidate.
 */
export function computeFamilyA_MultiWindowFrequency(
  dozenHistory: Array<{ dozen: DozenId | null }>
): FamilyExclusionOutput {
  const total = dozenHistory.length;
  if (total === 0) {
    return {
      familyId: 'familyA_frequency',
      familyName: 'Multi-Window Frequency',
      predictedExclusion: 'NEUTRAL',
      scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
      evidenceStrength: 0,
      sampleSize: 0,
      reliability: 0,
      uncertainty: 1,
    };
  }

  function getWindowFreq(w: number): Record<DozenId, number> {
    const slice = dozenHistory.slice(-w);
    const counts: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
    slice.forEach((item) => {
      if (item.dozen) counts[item.dozen]++;
    });
    const len = slice.length || 1;
    return {
      D1: counts.D1 / len,
      D2: counts.D2 / len,
      D3: counts.D3 / len,
    };
  }

  const f5 = getWindowFreq(5);
  const f10 = getWindowFreq(10);
  const f20 = getWindowFreq(20);
  const f30 = getWindowFreq(30);
  const f50 = getWindowFreq(50);
  const f100 = getWindowFreq(100);
  const fAll = getWindowFreq(total);

  const rawExclusionScores: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };

  DOZENS.forEach((d) => {
    // Negative deviation from expected prior (12/37 ~ 0.324) across horizons indicates coldness
    const devShort = PRIOR_DOZEN - f5[d];
    const devMed = PRIOR_DOZEN - f20[d];
    const devLong = PRIOR_DOZEN - f50[d];

    // Momentum: short window vs long window
    const momentumShortLong = f50[d] - f5[d]; // Positive if collapsing from long to short
    const accelDecel = (f20[d] - f10[d]) - (f10[d] - f5[d]); // Deceleration

    // Higher score = stronger evidence for exclusion
    const score = (devShort * 0.35) + (devMed * 0.30) + (devLong * 0.15) + (momentumShortLong * 0.15) + (accelDecel * 0.05);
    rawExclusionScores[d] = score;
  });

  const scores = normalizeScores(rawExclusionScores);
  const predictedExclusion = pickExclusionFromScores(scores, 3.0);
  const sampleReliability = Math.min(1.0, Math.sqrt(total / 30));
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 40) * sampleReliability;

  return {
    familyId: 'familyA_frequency',
    familyName: 'Multi-Window Frequency',
    predictedExclusion,
    scores,
    evidenceStrength,
    sampleSize: total,
    reliability: sampleReliability,
    uncertainty: 1 - evidenceStrength,
    diagnostics: { f5, f20, f50, fAll },
  };
}

/**
 * FAMILY B — RECENCY / GAP ANALYSIS
 * Descriptive probabilistic features without gambler's fallacy.
 * High current gap exceeding mean + volatility indicates persistent absence.
 */
export function computeFamilyB_RecencyGap(
  dozenHistory: Array<{ dozen: DozenId | null }>
): FamilyExclusionOutput {
  const total = dozenHistory.length;
  if (total === 0) {
    return {
      familyId: 'familyB_recencyGap',
      familyName: 'Recency & Gap Structure',
      predictedExclusion: 'NEUTRAL',
      scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
      evidenceStrength: 0,
      sampleSize: 0,
      reliability: 0,
      uncertainty: 1,
    };
  }

  // Calculate gaps for each dozen
  const currentGaps: Record<DozenId, number> = { D1: total, D2: total, D3: total };
  const allGaps: Record<DozenId, number[]> = { D1: [], D2: [], D3: [] };

  const lastSeenIndices: Record<DozenId, number> = { D1: -1, D2: -1, D3: -1 };

  for (let i = 0; i < total; i++) {
    const d = dozenHistory[i].dozen;
    if (d) {
      if (lastSeenIndices[d] !== -1) {
        allGaps[d].push(i - lastSeenIndices[d] - 1);
      }
      lastSeenIndices[d] = i;
    }
  }

  DOZENS.forEach((d) => {
    if (lastSeenIndices[d] !== -1) {
      currentGaps[d] = total - 1 - lastSeenIndices[d];
    }
  });

  const rawExclusionScores: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
  const gapDiagnostics: Record<string, unknown> = {};

  DOZENS.forEach((d) => {
    const gaps = allGaps[d];
    const meanGap = gaps.length > 0 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 2.5;
    const sortedGaps = gaps.slice().sort((a, b) => a - b);
    const medianGap = sortedGaps.length > 0 ? sortedGaps[Math.floor(sortedGaps.length / 2)] : 2;

    // Standard deviation of gaps
    const variance = gaps.length > 1
      ? gaps.reduce((acc, g) => acc + Math.pow(g - meanGap, 2), 0) / (gaps.length - 1)
      : 2.0;
    const gapVolatility = Math.sqrt(variance);

    // Current gap z-score relative to normal gap behavior
    const gapZScore = (currentGaps[d] - meanGap) / (gapVolatility || 1.0);

    // If gap is very large, the dozen has faded from recent activity
    rawExclusionScores[d] = gapZScore;
    gapDiagnostics[d] = { currentGap: currentGaps[d], meanGap, medianGap, gapVolatility, gapZScore };
  });

  const scores = normalizeScores(rawExclusionScores);
  const predictedExclusion = pickExclusionFromScores(scores, 3.0);
  const sampleReliability = Math.min(1.0, Math.sqrt(total / 25));
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 40) * sampleReliability;

  return {
    familyId: 'familyB_recencyGap',
    familyName: 'Recency & Gap Structure',
    predictedExclusion,
    scores,
    evidenceStrength,
    sampleSize: total,
    reliability: sampleReliability,
    uncertainty: 1 - evidenceStrength,
    diagnostics: gapDiagnostics,
  };
}

/**
 * FAMILY C — DOZEN TRANSITIONS WITH EMPIRICAL BAYES SHRINKAGE
 * States: D1, D2, D3, ZERO.
 * Transitions shrink toward wheel prior (12/37 for dozen, 1/37 for zero).
 * Lowest shrunk probability = strongest exclusion evidence.
 */
export function computeFamilyC_Transitions(
  dozenHistory: Array<{ dozen: DozenId | null }>
): FamilyExclusionOutput {
  const total = dozenHistory.length;
  if (total < 2) {
    return {
      familyId: 'familyC_transitions',
      familyName: 'Dozen Transitions (EB Shrinkage)',
      predictedExclusion: 'NEUTRAL',
      scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
      evidenceStrength: 0,
      sampleSize: total,
      reliability: 0,
      uncertainty: 1,
    };
  }

  type State4 = 'D1' | 'D2' | 'D3' | 'ZERO';
  const stateSeq: State4[] = dozenHistory.map((h) => (h.dozen ? h.dozen : 'ZERO'));
  const currentState = stateSeq[stateSeq.length - 1];

  // Count transitions from currentState
  const transitionCounts: Record<State4, number> = { D1: 0, D2: 0, D3: 0, ZERO: 0 };
  let contextOccurrences = 0;

  for (let i = 0; i < stateSeq.length - 1; i++) {
    if (stateSeq[i] === currentState) {
      contextOccurrences++;
      transitionCounts[stateSeq[i + 1]]++;
    }
  }

  // Empirical Bayes Shrinkage with pseudo-count M = 8
  const M = 8;
  const shrinkageWeight = contextOccurrences / (contextOccurrences + M);

  const shrunkProbabilities: Record<DozenId, number> = { D1: PRIOR_DOZEN, D2: PRIOR_DOZEN, D3: PRIOR_DOZEN };
  const rawProbabilities: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };

  DOZENS.forEach((d) => {
    const raw = contextOccurrences > 0 ? transitionCounts[d] / contextOccurrences : PRIOR_DOZEN;
    rawProbabilities[d] = raw;
    shrunkProbabilities[d] = shrinkageWeight * raw + (1 - shrinkageWeight) * PRIOR_DOZEN;
  });

  // Inverse probability: lower probability to land = higher exclusion evidence
  const rawExclusionScores: Record<DozenId, number> = {
    D1: 1.0 - shrunkProbabilities.D1,
    D2: 1.0 - shrunkProbabilities.D2,
    D3: 1.0 - shrunkProbabilities.D3,
  };

  const scores = normalizeScores(rawExclusionScores);
  const predictedExclusion = pickExclusionFromScores(scores, 2.5);
  const reliability = shrinkageWeight; // Reliability is mathematically defined by sample size
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 35) * reliability;

  return {
    familyId: 'familyC_transitions',
    familyName: 'Dozen Transitions (EB Shrinkage)',
    predictedExclusion,
    scores,
    evidenceStrength,
    sampleSize: contextOccurrences,
    reliability,
    uncertainty: 1 - reliability,
    diagnostics: {
      currentState,
      contextOccurrences,
      rawProbabilities,
      shrunkProbabilities,
      shrinkageWeight,
    },
  };
}

/**
 * FAMILY D — MARKOV / SEQUENCE WITH HIERARCHICAL BACKOFF
 * Order-3 -> Order-2 -> Order-1 -> Global Prior.
 */
export function computeFamilyD_MarkovSequence(
  dozenHistory: Array<{ dozen: DozenId | null }>
): FamilyExclusionOutput {
  const total = dozenHistory.length;
  if (total < 3) {
    return {
      familyId: 'familyD_markov',
      familyName: 'Markov Sequence (Hierarchical Backoff)',
      predictedExclusion: 'NEUTRAL',
      scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
      evidenceStrength: 0,
      sampleSize: total,
      reliability: 0,
      uncertainty: 1,
    };
  }

  type State4 = 'D1' | 'D2' | 'D3' | 'ZERO';
  const seq: State4[] = dozenHistory.map((h) => (h.dozen ? h.dozen : 'ZERO'));

  function findTransitionsForContext(contextLen: number): { counts: Record<State4, number>; occurrences: number } | null {
    if (seq.length <= contextLen) return null;
    const targetCtx = seq.slice(-contextLen).join('|');
    const counts: Record<State4, number> = { D1: 0, D2: 0, D3: 0, ZERO: 0 };
    let occurrences = 0;

    for (let i = 0; i <= seq.length - contextLen - 1; i++) {
      const windowCtx = seq.slice(i, i + contextLen).join('|');
      if (windowCtx === targetCtx) {
        occurrences++;
        counts[seq[i + contextLen]]++;
      }
    }
    return { counts, occurrences };
  }

  // Hierarchy: Order-3 (min 6), Order-2 (min 4), Order-1 (min 2), Order-0
  let orderUsed = 0;
  let contextStr = '';
  let sampleSize = 0;
  let counts: Record<State4, number> = { D1: 0, D2: 0, D3: 0, ZERO: 0 };

  const o3 = findTransitionsForContext(3);
  if (o3 && o3.occurrences >= 6) {
    orderUsed = 3;
    contextStr = seq.slice(-3).join('->');
    sampleSize = o3.occurrences;
    counts = o3.counts;
  } else {
    const o2 = findTransitionsForContext(2);
    if (o2 && o2.occurrences >= 4) {
      orderUsed = 2;
      contextStr = seq.slice(-2).join('->');
      sampleSize = o2.occurrences;
      counts = o2.counts;
    } else {
      const o1 = findTransitionsForContext(1);
      if (o1 && o1.occurrences >= 2) {
        orderUsed = 1;
        contextStr = seq.slice(-1)[0];
        sampleSize = o1.occurrences;
        counts = o1.counts;
      } else {
        orderUsed = 0;
        contextStr = 'GLOBAL_PRIOR';
        sampleSize = total;
      }
    }
  }

  // Lidstone smoothing with alpha = 0.5
  const alpha = 0.5;
  const smoothedProbs: Record<DozenId, number> = { D1: PRIOR_DOZEN, D2: PRIOR_DOZEN, D3: PRIOR_DOZEN };
  const denominator = sampleSize + alpha * 4;

  DOZENS.forEach((d) => {
    if (orderUsed > 0) {
      smoothedProbs[d] = (counts[d] + alpha * (12 / 37 * 4)) / denominator;
    } else {
      smoothedProbs[d] = PRIOR_DOZEN;
    }
  });

  // Inverse probability for exclusion
  const rawExclusionScores: Record<DozenId, number> = {
    D1: 1.0 - smoothedProbs.D1,
    D2: 1.0 - smoothedProbs.D2,
    D3: 1.0 - smoothedProbs.D3,
  };

  const scores = normalizeScores(rawExclusionScores);
  const predictedExclusion = pickExclusionFromScores(scores, 2.5);
  const reliability = orderUsed === 3 ? 0.90 : orderUsed === 2 ? 0.75 : orderUsed === 1 ? 0.50 : 0.20;
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 35) * reliability;

  return {
    familyId: 'familyD_markov',
    familyName: 'Markov Sequence (Hierarchical Backoff)',
    predictedExclusion,
    scores,
    evidenceStrength,
    sampleSize,
    reliability,
    uncertainty: 1 - reliability,
    diagnostics: {
      orderUsed,
      contextStr,
      sampleSize,
      smoothedProbs,
      backoffLevel: 3 - orderUsed,
    },
  };
}

/**
 * FAMILY E — RUN / STREAK & OSCILLATION STRUCTURE
 * Tracks streak length, alternating pairs, two-state oscillations, switch rate.
 */
export function computeFamilyE_StreakOscillation(
  dozenHistory: Array<{ dozen: DozenId | null }>
): FamilyExclusionOutput {
  const nonZero = dozenHistory.filter((h): h is { dozen: DozenId } => h.dozen !== null);
  const total = nonZero.length;

  if (total < 4) {
    return {
      familyId: 'familyE_streak',
      familyName: 'Run & Streak Structure',
      predictedExclusion: 'NEUTRAL',
      scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
      evidenceStrength: 0,
      sampleSize: total,
      reliability: 0,
      uncertainty: 1,
    };
  }

  // 1. Current streak
  const lastDozen = nonZero[total - 1].dozen;
  let streakLen = 0;
  for (let i = total - 1; i >= 0; i--) {
    if (nonZero[i].dozen === lastDozen) streakLen++;
    else break;
  }

  // 2. Oscillations between two dozens in last 8 spins
  const last8 = nonZero.slice(-8).map((x) => x.dozen);
  const uniqueInLast8 = Array.from(new Set(last8));
  const isTwoStateOscillation = uniqueInLast8.length === 2 && last8.length >= 4;

  // 3. Switch rate in last 12 spins
  const last12 = nonZero.slice(-12);
  let switches = 0;
  for (let i = 0; i < last12.length - 1; i++) {
    if (last12[i].dozen !== last12[i + 1].dozen) switches++;
  }
  const switchRate = last12.length > 1 ? switches / (last12.length - 1) : 0.5;

  const rawExclusionScores: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };

  // If two-state oscillation, the third dozen is heavily excluded
  if (isTwoStateOscillation) {
    const missingDozen = DOZENS.find((d) => !uniqueInLast8.includes(d));
    if (missingDozen) {
      rawExclusionScores[missingDozen] += 2.0;
    }
  }

  // If there's an ongoing single streak (e.g. 3 consecutive D1), both other dozens have equal pressure,
  // but if switch rate is very high, immediate repeat is less favored
  if (switchRate > 0.8 && streakLen >= 2) {
    rawExclusionScores[lastDozen] += 1.0;
  }

  const scores = normalizeScores(rawExclusionScores);
  const predictedExclusion = pickExclusionFromScores(scores, 3.0);
  const reliability = Math.min(1.0, total / 20);
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 40) * reliability;

  return {
    familyId: 'familyE_streak',
    familyName: 'Run & Streak Structure',
    predictedExclusion,
    scores,
    evidenceStrength,
    sampleSize: total,
    reliability,
    uncertainty: 1 - evidenceStrength,
    diagnostics: {
      currentStreakDozen: lastDozen,
      streakLen,
      isTwoStateOscillation,
      switchRate,
    },
  };
}

/**
 * FAMILY F — RECENT MOVEMENT / CHANGE POINT (Regime Analysis)
 * Compares 5 vs 20, 10 vs 30, 20 vs 50, 30 vs 100.
 */
export function computeFamilyF_RegimeChangePoint(
  dozenHistory: Array<{ dozen: DozenId | null }>
): { output: FamilyExclusionOutput; regime: RegimeLabelPhase3; regimeStrength: number } {
  const total = dozenHistory.length;
  if (total < 10) {
    return {
      output: {
        familyId: 'familyF_regime',
        familyName: 'Regime & Change-Point Movement',
        predictedExclusion: 'NEUTRAL',
        scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
        evidenceStrength: 0,
        sampleSize: total,
        reliability: 0,
        uncertainty: 1,
      },
      regime: 'LOW_INFORMATION',
      regimeStrength: 0,
    };
  }

  function getDist(w: number): [number, number, number] {
    const slice = dozenHistory.slice(-w);
    let c1 = 0, c2 = 0, c3 = 0;
    slice.forEach((s) => {
      if (s.dozen === 'D1') c1++;
      else if (s.dozen === 'D2') c2++;
      else if (s.dozen === 'D3') c3++;
    });
    const len = slice.length || 1;
    return [c1 / len, c2 / len, c3 / len];
  }

  const d5 = getDist(5);
  const d20 = getDist(20);
  const d10 = getDist(10);
  const d30 = getDist(30);

  function euclideanDist(p1: [number, number, number], p2: [number, number, number]): number {
    return Math.sqrt(
      Math.pow(p1[0] - p2[0], 2) + Math.pow(p1[1] - p2[1], 2) + Math.pow(p1[2] - p2[2], 2)
    );
  }

  const drift5_20 = euclideanDist(d5, d20);
  const drift10_30 = euclideanDist(d10, d30);
  const avgDrift = (drift5_20 + drift10_30) / 2;

  let regime: RegimeLabelPhase3 = 'STABLE';
  let regimeStrength = 0.5;

  if (total < 15) {
    regime = 'LOW_INFORMATION';
    regimeStrength = 0.2;
  } else if (avgDrift > 0.35) {
    regime = 'VOLATILE';
    regimeStrength = Math.min(1.0, avgDrift * 2);
  } else if (avgDrift > 0.18) {
    regime = 'SHIFTING';
    regimeStrength = Math.min(1.0, avgDrift * 2.5);
  } else {
    regime = 'STABLE';
    regimeStrength = Math.min(1.0, 1.0 - avgDrift * 2);
  }

  // Exclusion score: whichever dozen has negative drift (dropping fastest)
  const rawScores: Record<DozenId, number> = {
    D1: d20[0] - d5[0],
    D2: d20[1] - d5[1],
    D3: d20[2] - d5[2],
  };

  const scores = normalizeScores(rawScores);
  const predictedExclusion = pickExclusionFromScores(scores, 3.0);
  const reliability = Math.min(1.0, total / 30);
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 40) * reliability;

  return {
    output: {
      familyId: 'familyF_regime',
      familyName: 'Regime & Change-Point Movement',
      predictedExclusion,
      scores,
      evidenceStrength,
      sampleSize: total,
      reliability,
      uncertainty: 1 - evidenceStrength,
      diagnostics: { avgDrift, regime, regimeStrength },
    },
    regime,
    regimeStrength,
  };
}

/**
 * FAMILY G — ENTROPY & UNCERTAINTY
 * Shannon entropy of dozen distribution.
 * If entropy is near maximum (log2(3) ~ 1.585), confidence drops sharply.
 */
export function computeFamilyG_Entropy(
  dozenHistory: Array<{ dozen: DozenId | null }>
): { output: FamilyExclusionOutput; entropy: number } {
  const total = dozenHistory.length;
  if (total < 10) {
    return {
      output: {
        familyId: 'familyG_entropy',
        familyName: 'Entropy & Uncertainty',
        predictedExclusion: 'NEUTRAL',
        scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
        evidenceStrength: 0,
        sampleSize: total,
        reliability: 0,
        uncertainty: 1,
      },
      entropy: 1.585,
    };
  }

  const slice = dozenHistory.slice(-30);
  let c1 = 0, c2 = 0, c3 = 0;
  slice.forEach((s) => {
    if (s.dozen === 'D1') c1++;
    else if (s.dozen === 'D2') c2++;
    else if (s.dozen === 'D3') c3++;
  });

  const sum = c1 + c2 + c3 || 1;
  const p1 = c1 / sum;
  const p2 = c2 / sum;
  const p3 = c3 / sum;

  let entropy = 0;
  [p1, p2, p3].forEach((p) => {
    if (p > 0.0001) entropy -= p * Math.log2(p);
  });
  entropy = Math.max(0, Math.min(1.585, entropy));

  // Max entropy is 1.58496. Uncertainty ratio = entropy / 1.585.
  const uncertainty = entropy / 1.585;
  const rawScores: Record<DozenId, number> = {
    D1: 1.0 - p1,
    D2: 1.0 - p2,
    D3: 1.0 - p3,
  };

  const scores = normalizeScores(rawScores);
  const predictedExclusion = pickExclusionFromScores(scores, 3.0);
  const evidenceStrength = (1.0 - uncertainty) * Math.min(1.0, total / 30);

  return {
    output: {
      familyId: 'familyG_entropy',
      familyName: 'Entropy & Uncertainty',
      predictedExclusion,
      scores,
      evidenceStrength,
      sampleSize: slice.length,
      reliability: Math.min(1.0, total / 25),
      uncertainty,
      diagnostics: { entropy, maxEntropy: 1.585, p1, p2, p3 },
    },
    entropy,
  };
}

/**
 * FAMILY H — WHEEL-GEOMETRY AGGREGATION
 * Maps recent physical ball landings across wheel sectors into dozen membership.
 */
export function computeFamilyH_WheelGeometry(
  spins: SpinItem[]
): FamilyExclusionOutput {
  const total = spins.length;
  if (total < 8) {
    return {
      familyId: 'familyH_wheelGeometry',
      familyName: 'Wheel-Geometry Sector Aggregation',
      predictedExclusion: 'NEUTRAL',
      scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
      evidenceStrength: 0,
      sampleSize: total,
      reliability: 0,
      uncertainty: 1,
    };
  }

  const recent = spins.slice(-20).map((s) => parseInt(s.number, 10)).filter((n) => !isNaN(n));
  let voisinsCount = 0;
  let tiersCount = 0;
  let orphelinsCount = 0;

  recent.forEach((n) => {
    if (VOISINS_POCKETS.includes(n)) voisinsCount++;
    else if (TIERS_POCKETS.includes(n)) tiersCount++;
    else if (ORPHELINS_POCKETS.includes(n)) orphelinsCount++;
  });

  const recentTotal = recent.length || 1;
  const pVoisins = voisinsCount / recentTotal;
  const pTiers = tiersCount / recentTotal;
  const pOrphelins = orphelinsCount / recentTotal;

  // Map sector probabilities to dozen expectation based on geometric intersection:
  // Voisins (17 pockets): 5 in D1, 6 in D2, 5 in D3, 1 zero
  // Tiers (12 pockets): 4 in D1, 4 in D2, 4 in D3
  // Orphelins (8 pockets): 3 in D1, 2 in D2, 3 in D3
  const dozenGeometricScore: Record<DozenId, number> = {
    D1: pVoisins * (5 / 17) + pTiers * (4 / 12) + pOrphelins * (3 / 8),
    D2: pVoisins * (6 / 17) + pTiers * (4 / 12) + pOrphelins * (2 / 8),
    D3: pVoisins * (5 / 17) + pTiers * (4 / 12) + pOrphelins * (3 / 8),
  };

  // Lowest geometric density = strongest exclusion candidate
  const rawScores: Record<DozenId, number> = {
    D1: 1.0 - dozenGeometricScore.D1,
    D2: 1.0 - dozenGeometricScore.D2,
    D3: 1.0 - dozenGeometricScore.D3,
  };

  const scores = normalizeScores(rawScores);
  const predictedExclusion = pickExclusionFromScores(scores, 2.5);
  const reliability = Math.min(1.0, total / 35);
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 40) * reliability;

  return {
    familyId: 'familyH_wheelGeometry',
    familyName: 'Wheel-Geometry Sector Aggregation',
    predictedExclusion,
    scores,
    evidenceStrength,
    sampleSize: recent.length,
    reliability,
    uncertainty: 1 - evidenceStrength,
    diagnostics: { pVoisins, pTiers, pOrphelins },
  };
}

/**
 * FAMILY I — EXCLUSION FAILURE MEMORY
 * Strictly prior settled predictions only!
 * Tracks whether recent exclusion predictions for specific dozens failed (e.g. excluded D1, but D1 hit).
 */
export function computeFamilyI_ExclusionFailureMemory(
  priorSettledExclusions: Array<{ excludedDozen: DozenId; actualDozen: DozenId | 'ZERO' }>
): FamilyExclusionOutput {
  const total = priorSettledExclusions.length;
  if (total < 5) {
    return {
      familyId: 'familyI_exclusionMemory',
      familyName: 'Exclusion Failure Memory',
      predictedExclusion: 'NEUTRAL',
      scores: { D1: 33.33, D2: 33.33, D3: 33.33 },
      evidenceStrength: 0,
      sampleSize: total,
      reliability: 0,
      uncertainty: 1,
    };
  }

  const recent = priorSettledExclusions.slice(-15);
  const failCounts: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
  const totalExclusions: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };

  recent.forEach((rec) => {
    totalExclusions[rec.excludedDozen]++;
    if (rec.actualDozen === rec.excludedDozen) {
      failCounts[rec.excludedDozen]++; // Failure: we excluded it, but it hit!
    }
  });

  // Calculate error rate per dozen
  const rawScores: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
  DOZENS.forEach((d) => {
    const attempts = totalExclusions[d];
    if (attempts >= 2) {
      const failRate = failCounts[d] / attempts;
      // If failure rate is high (>0.40), the model is bad at excluding this dozen right now,
      // so downweight its exclusion evidence (i.e. lower score)
      rawScores[d] = 1.0 - failRate;
    } else {
      rawScores[d] = 0.5; // neutral
    }
  });

  const scores = normalizeScores(rawScores);
  const predictedExclusion = pickExclusionFromScores(scores, 3.0);
  const reliability = Math.min(1.0, total / 20);
  const maxScore = Math.max(scores.D1, scores.D2, scores.D3);
  const minScore = Math.min(scores.D1, scores.D2, scores.D3);
  const evidenceStrength = Math.min(1.0, (maxScore - minScore) / 40) * reliability;

  return {
    familyId: 'familyI_exclusionMemory',
    familyName: 'Exclusion Failure Memory',
    predictedExclusion,
    scores,
    evidenceStrength,
    sampleSize: recent.length,
    reliability,
    uncertainty: 1 - evidenceStrength,
    diagnostics: { failCounts, totalExclusions },
  };
}
