import { WheelType } from '../types/roulette';
import { calculateBayesianSmoothedProbabilities } from './mathLab';
import { getAllWheelNumbers, getWheelNeighbours, getWheelSequence } from './rouletteRules';
import { getExactOppositePockets } from './wheelLab';
import { normalizePocket } from './candidateDiff';

export type CandidateMethodId =
  // CORE FAMILY (7)
  | 'frequency'
  | 'recency'
  | 'transition'
  | 'wheel_neighbour'
  | 'opposite_pocket'
  | 'sector'
  | 'bayesian'
  // TREND FAMILY (3)
  | 'hot_cold'
  | 'rolling_window'
  | 'ewma'
  // PHYSICAL FAMILY (2)
  | 'wheel_distance'
  | 'sector_transition'
  // CONDITIONAL FAMILY (1)
  | 'markov'
  // LEGACY ALIAS / ENSEMBLE
  | 'weighted_ensemble';

export interface CandidateEngineConfig {
  method: CandidateMethodId;
  minSpinsRequired: number;
  historyCutoff: number; // sample window or length
  wheelType: WheelType;
  priorAlpha?: number; // for Bayesian
  neighbourRadius?: number; // for Wheel Neighbour (default 8 => 17-18 pockets)
  decayAlpha?: number; // for EWMA
  ensembleWeights?: Record<string, number>;
}

export interface CandidateSnapshotRecord {
  id: string;
  timestamp: number;
  method: CandidateMethodId;
  parameters: CandidateEngineConfig;
  sourceSessionId: string;
  historyCutoff: number;
  selectedNumbers: string[]; // EXACTLY 18 numbers
  isSufficientData: boolean;
  modelVersion: string;
  disclaimer: string;
  rawScores?: Record<string, number>;
}

export const LAB_MODEL_VERSION = '2.0.0-13-ENGINE-UPGRADE';
export const CANDIDATE_ENGINE_DISCLAIMER =
  'EXPERIMENTAL CANDIDATE SELECTION ONLY. Roulette spins on a fair wheel are independent. Scores and analytical methods analyze historical observations and do NOT establish calibrated winning probabilities or eliminate the house edge.';

/**
 * Deterministic tie-breaker for candidate numbers
 */
/**
 * Dynamic, neutral tie-breaker for candidate numbers.
 * Primary tie-breaking is strictly based on analytical scores.
 * When analytical scores tie:
 *   1. Recency in spin history (more recently seen pocket gets higher priority).
 *   2. Physical wheel distance to latest spin (closer wheel distance gets higher priority).
 *   3. Neutral numeric string comparison as last-resort deterministic fallback.
 *
 * Previous candidate membership is NEVER used as a tie-breaker (No Incumbent Bias).
 */
export function sortNumbersDeterministically(
  numbers: string[],
  scores: Record<string, number>,
  ascending: boolean = false,
  spins?: string[],
  wheelType: WheelType = 'European'
): string[] {
  let lastSeenMap: Record<string, number> | null = null;
  let wheelDistMap: Record<string, number> | null = null;

  if (spins && spins.length > 0) {
    lastSeenMap = {};
    spins.forEach((s, idx) => {
      const norm = normalizePocket(s);
      lastSeenMap![norm] = idx;
    });

    const lastSpinStr = spins[spins.length - 1];
    if (lastSpinStr != null) {
      const lastSpin = normalizePocket(lastSpinStr);
      const seq = getWheelSequence(wheelType);
      const lastIdx = seq.indexOf(lastSpin);
      if (lastIdx !== -1) {
        const K = seq.length;
        wheelDistMap = {};
        seq.forEach((num, idx) => {
          const normN = normalizePocket(num);
          const cw = (idx - lastIdx + K) % K;
          const ccw = (lastIdx - idx + K) % K;
          wheelDistMap![normN] = Math.min(cw, ccw);
        });
      }
    }
  }

  return [...numbers].sort((a, b) => {
    const normA = normalizePocket(a);
    const normB = normalizePocket(b);
    const scoreA = scores[normA] ?? scores[a] ?? 0;
    const scoreB = scores[normB] ?? scores[b] ?? 0;

    const diff = ascending ? scoreA - scoreB : scoreB - scoreA;
    if (Math.abs(diff) > 1e-9) return diff;

    // 2nd tie-breaker: Recency (more recently seen pocket comes first)
    if (lastSeenMap) {
      const recA = lastSeenMap[normA] ?? -999999;
      const recB = lastSeenMap[normB] ?? -999999;
      if (recA !== recB) {
        return recB - recA; // descending recency index
      }
    }

    // 3rd tie-breaker: Physical wheel track distance to last spin (closer comes first)
    if (wheelDistMap) {
      const distA = wheelDistMap[normA] ?? 999;
      const distB = wheelDistMap[normB] ?? 999;
      if (distA !== distB) {
        return distA - distB; // ascending distance
      }
    }

    // 4th tie-breaker: Neutral string comparison
    return normA.localeCompare(normB, undefined, { numeric: true });
  });
}

// ─── 1. CORE: Frequency-Based 18-Number Selection ─────────────────────────────
export function selectByFrequency(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const allNumbers = getAllWheelNumbers(wheelType);
  const freq: Record<string, number> = {};
  allNumbers.forEach((n) => (freq[n] = 0));
  spins.forEach((n) => {
    const norm = normalizePocket(n);
    if (freq[norm] !== undefined) freq[norm]++;
    else if (freq[n] !== undefined) freq[n]++;
  });

  const sorted = sortNumbersDeterministically(allNumbers, freq, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 2. CORE: Recency-Based 18-Number Selection ──────────────────────────────
export function selectByRecency(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const allNumbers = getAllWheelNumbers(wheelType);
  const lastSeenMap: Record<string, number> = {};
  allNumbers.forEach((n) => (lastSeenMap[n] = -999999));

  spins.forEach((n, idx) => {
    const norm = normalizePocket(n);
    lastSeenMap[norm] = idx;
  });

  const sorted = sortNumbersDeterministically(allNumbers, lastSeenMap, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 3. CORE: Transition-Based Selection ──────────────────────────────────────
export function selectByTransition(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const allNumbers = getAllWheelNumbers(wheelType);
  const lastSpin = normalizePocket(spins[spins.length - 1]);

  const transitionCounts: Record<string, number> = {};
  allNumbers.forEach((n) => (transitionCounts[n] = 0));

  for (let i = 0; i < spins.length - 1; i++) {
    if (normalizePocket(spins[i]) === lastSpin) {
      const nextNum = normalizePocket(spins[i + 1]);
      transitionCounts[nextNum] = (transitionCounts[nextNum] || 0) + 1;
    }
  }

  const sorted = sortNumbersDeterministically(allNumbers, transitionCounts, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 4. CORE: Wheel-Neighbour Selection ───────────────────────────────────────
export function selectByWheelNeighbour(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10,
  radius: number = 8
): string[] {
  if (spins.length < minSpins) return [];
  const lastSpin = spins[spins.length - 1];
  const seq = getWheelSequence(wheelType);
  const idx = seq.indexOf(lastSpin);
  if (idx === -1) return seq.slice(0, 18);

  const len = seq.length;
  const selectedSet = new Set<string>();

  for (let offset = -radius; offset <= radius + 1; offset++) {
    if (selectedSet.size >= 18) break;
    const wrappedIdx = (idx + offset + len * 100) % len;
    selectedSet.add(seq[wrappedIdx]);
  }

  if (selectedSet.size < 18) {
    seq.forEach((n) => {
      if (selectedSet.size < 18) selectedSet.add(n);
    });
  }

  return Array.from(selectedSet).slice(0, 18);
}

// ─── 5. CORE: Opposite-Pocket Selection ───────────────────────────────────────
export function selectByOppositePocket(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const lastSpin = spins[spins.length - 1];
  const oppPockets = getExactOppositePockets(lastSpin, wheelType);
  const primaryOpposite = oppPockets[0];

  const seq = getWheelSequence(wheelType);
  const idx = seq.indexOf(primaryOpposite);
  if (idx === -1) return seq.slice(0, 18);

  const len = seq.length;
  const selectedSet = new Set<string>();

  for (let offset = -8; offset <= 9; offset++) {
    if (selectedSet.size >= 18) break;
    const wrappedIdx = (idx + offset + len * 100) % len;
    selectedSet.add(seq[wrappedIdx]);
  }

  if (selectedSet.size < 18) {
    seq.forEach((n) => {
      if (selectedSet.size < 18) selectedSet.add(n);
    });
  }

  return Array.from(selectedSet).slice(0, 18);
}

// ─── 6. CORE: Sector Selection ───────────────────────────────────────────────
export function selectBySector(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const seq = getWheelSequence(wheelType);
  const len = seq.length;
  const sectorScores: Record<string, number> = {};
  seq.forEach((n) => (sectorScores[n] = 0));

  spins.forEach((spinNum) => {
    const idx = seq.indexOf(normalizePocket(spinNum));
    if (idx !== -1) {
      for (let offset = -2; offset <= 2; offset++) {
        const wrappedIdx = (idx + offset + len * 100) % len;
        const nbr = seq[wrappedIdx];
        sectorScores[nbr] = (sectorScores[nbr] || 0) + (3 - Math.abs(offset));
      }
    }
  });

  const sorted = sortNumbersDeterministically(seq, sectorScores, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 7. CORE: Bayesian-Smoothed Selection ────────────────────────────────────
export function selectByBayesianSmoothing(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10,
  priorAlpha: number = 1.0
): string[] {
  if (spins.length < minSpins) return [];
  const allNumbers = getAllWheelNumbers(wheelType);
  const freq: Record<string, number> = {};
  allNumbers.forEach((n) => (freq[n] = 0));
  spins.forEach((n) => {
    const norm = normalizePocket(n);
    if (freq[norm] !== undefined) freq[norm]++;
    else if (freq[n] !== undefined) freq[n]++;
  });

  const bayesianRes = calculateBayesianSmoothedProbabilities(freq, wheelType, spins.length, priorAlpha);
  const scores: Record<string, number> = {};
  allNumbers.forEach((n) => {
    scores[n] = bayesianRes[n]?.posteriorProbability || 0;
  });

  const sorted = sortNumbersDeterministically(allNumbers, scores, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 8. TREND: Hot / Cold Trend Analysis ─────────────────────────────────────
export type TrendClassification = 'HOT' | 'WARMING' | 'NEUTRAL' | 'COOLING' | 'COLD';

export interface HotColdPocketStat {
  number: string;
  status: TrendClassification;
  count10: number;
  rate10: number;
  count20: number;
  rate20: number;
  count50: number;
  rate50: number;
  currentGap: number;
  acceleration: number;
  trendScore: number;
}

export function calculateHotColdTrendStats(
  spins: string[],
  wheelType: WheelType
): Record<string, HotColdPocketStat> {
  const allNumbers = getAllWheelNumbers(wheelType);
  const N = spins.length;

  const w10 = spins.slice(-10);
  const w20 = spins.slice(-20);
  const w50 = spins.slice(-50);

  const f10: Record<string, number> = {};
  const f20: Record<string, number> = {};
  const f50: Record<string, number> = {};
  const lastSeenMap: Record<string, number> = {};

  allNumbers.forEach((n) => {
    f10[n] = 0;
    f20[n] = 0;
    f50[n] = 0;
    lastSeenMap[n] = -1;
  });

  spins.forEach((n, idx) => {
    const norm = normalizePocket(n);
    lastSeenMap[norm] = idx;
  });

  w10.forEach((n) => { const norm = normalizePocket(n); if (f10[norm] !== undefined) f10[norm]++; });
  w20.forEach((n) => { const norm = normalizePocket(n); if (f20[norm] !== undefined) f20[norm]++; });
  w50.forEach((n) => { const norm = normalizePocket(n); if (f50[norm] !== undefined) f50[norm]++; });

  const len10 = Math.max(1, w10.length);
  const len20 = Math.max(1, w20.length);
  const len50 = Math.max(1, w50.length);

  const result: Record<string, HotColdPocketStat> = {};

  allNumbers.forEach((n) => {
    const rate10 = f10[n] / len10;
    const rate20 = f20[n] / len20;
    const rate50 = f50[n] / len50;
    const currentGap = lastSeenMap[n] === -1 ? N : N - 1 - lastSeenMap[n];
    const acceleration = rate10 - rate20;

    const trendScore = 0.5 * rate10 + 0.3 * rate20 + 0.2 * rate50 + 0.1 * acceleration;

    let status: TrendClassification = 'NEUTRAL';
    if (rate10 >= 0.15 || (f10[n] >= 2 && len10 <= 10)) {
      status = 'HOT';
    } else if (acceleration > 0.05) {
      status = 'WARMING';
    } else if (currentGap >= 20 || (N >= 20 && f50[n] === 0)) {
      status = 'COLD';
    } else if (acceleration < -0.05) {
      status = 'COOLING';
    }

    result[n] = {
      number: n,
      status,
      count10: f10[n],
      rate10,
      count20: f20[n],
      rate20,
      count50: f50[n],
      rate50,
      currentGap,
      acceleration,
      trendScore,
    };
  });

  return result;
}

export function selectByHotColdTrend(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const stats = calculateHotColdTrendStats(spins, wheelType);
  const allNumbers = getAllWheelNumbers(wheelType);
  const scores: Record<string, number> = {};
  allNumbers.forEach((n) => (scores[n] = stats[n].trendScore));

  const sorted = sortNumbersDeterministically(allNumbers, scores, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 9. TREND: Rolling Window Shift Analysis ─────────────────────────────────
export interface RollingWindowPocketStat {
  number: string;
  count10: number;
  rate10: number;
  prevRate10: number;
  count20: number;
  rate20: number;
  prevRate20: number;
  count50: number;
  rate50: number;
  prevRate50: number;
  rateChange: number;
  direction: 'Rising' | 'Stable' | 'Falling';
  normalizedScore: number;
}

export function calculateRollingWindowPocketStats(
  spins: string[],
  wheelType: WheelType
): Record<string, RollingWindowPocketStat> {
  const allNumbers = getAllWheelNumbers(wheelType);

  const w10Curr = spins.slice(-10);
  const w10Prev = spins.length >= 20 ? spins.slice(-20, -10) : spins.slice(0, Math.max(0, spins.length - 10));

  const w20Curr = spins.slice(-20);
  const w20Prev = spins.length >= 40 ? spins.slice(-40, -20) : spins.slice(0, Math.max(0, spins.length - 20));

  const w50Curr = spins.slice(-50);
  const w50Prev = spins.length >= 100 ? spins.slice(-100, -50) : spins.slice(0, Math.max(0, spins.length - 50));

  const f10c: Record<string, number> = {};
  const f10p: Record<string, number> = {};
  const f20c: Record<string, number> = {};
  const f20p: Record<string, number> = {};
  const f50c: Record<string, number> = {};
  const f50p: Record<string, number> = {};

  allNumbers.forEach((n) => {
    f10c[n] = 0; f10p[n] = 0;
    f20c[n] = 0; f20p[n] = 0;
    f50c[n] = 0; f50p[n] = 0;
  });

  w10Curr.forEach((n) => { const norm = normalizePocket(n); if (f10c[norm] !== undefined) f10c[norm]++; });
  w10Prev.forEach((n) => { const norm = normalizePocket(n); if (f10p[norm] !== undefined) f10p[norm]++; });

  w20Curr.forEach((n) => { const norm = normalizePocket(n); if (f20c[norm] !== undefined) f20c[norm]++; });
  w20Prev.forEach((n) => { const norm = normalizePocket(n); if (f20p[norm] !== undefined) f20p[norm]++; });

  w50Curr.forEach((n) => { const norm = normalizePocket(n); if (f50c[norm] !== undefined) f50c[norm]++; });
  w50Prev.forEach((n) => { const norm = normalizePocket(n); if (f50p[norm] !== undefined) f50p[norm]++; });

  const len10c = Math.max(1, w10Curr.length);
  const len10p = Math.max(1, w10Prev.length);
  const len20c = Math.max(1, w20Curr.length);
  const len20p = Math.max(1, w20Prev.length);
  const len50c = Math.max(1, w50Curr.length);
  const len50p = Math.max(1, w50Prev.length);

  const rawScores: Record<string, number> = {};
  const result: Record<string, RollingWindowPocketStat> = {};

  allNumbers.forEach((n) => {
    const rate10 = f10c[n] / len10c;
    const prevRate10 = f10p[n] / len10p;
    const rate20 = f20c[n] / len20c;
    const prevRate20 = f20p[n] / len20p;
    const rate50 = f50c[n] / len50c;
    const prevRate50 = f50p[n] / len50p;

    const rateChange = rate10 - prevRate10;
    let direction: 'Rising' | 'Stable' | 'Falling' = 'Stable';
    if (rateChange > 0.01) direction = 'Rising';
    else if (rateChange < -0.01) direction = 'Falling';

    const rawScore = rate10 + Math.max(0, rateChange) * 0.5;
    rawScores[n] = rawScore;

    result[n] = {
      number: n,
      count10: f10c[n],
      rate10,
      prevRate10,
      count20: f20c[n],
      rate20,
      prevRate20,
      count50: f50c[n],
      rate50,
      prevRate50,
      rateChange,
      direction,
      normalizedScore: 0,
    };
  });

  const maxScore = Math.max(...Object.values(rawScores), 1e-6);
  allNumbers.forEach((n) => {
    result[n].normalizedScore = rawScores[n] / maxScore;
  });

  return result;
}

export function selectByRollingWindow(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const stats = calculateRollingWindowPocketStats(spins, wheelType);
  const allNumbers = getAllWheelNumbers(wheelType);

  const scores: Record<string, number> = {};
  allNumbers.forEach((n) => {
    scores[n] = stats[n].normalizedScore;
  });

  const sorted = sortNumbersDeterministically(allNumbers, scores, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 10. TREND: EWMA / Time-Decay Selection ──────────────────────────────────
export interface EWMAPocketStat {
  number: string;
  rawScore: number;
  normalizedScore: number;
  effectiveDepth: number;
  modelVersion: string;
}

export function calculateEWMAPocketStats(
  spins: string[],
  wheelType: WheelType,
  decayAlpha: number = 0.1
): Record<string, EWMAPocketStat> {
  const allNumbers = getAllWheelNumbers(wheelType);
  const N = spins.length;
  const rawScores: Record<string, number> = {};
  allNumbers.forEach((n) => (rawScores[n] = 0));

  spins.forEach((n, idx) => {
    const norm = normalizePocket(n);
    if (rawScores[norm] !== undefined) {
      const age = N - 1 - idx;
      const weight = Math.exp(-decayAlpha * age);
      rawScores[norm] += weight;
    }
  });

  const maxScore = Math.max(...Object.values(rawScores), 1e-6);
  const result: Record<string, EWMAPocketStat> = {};

  allNumbers.forEach((n) => {
    result[n] = {
      number: n,
      rawScore: rawScores[n],
      normalizedScore: rawScores[n] / maxScore,
      effectiveDepth: N,
      modelVersion: LAB_MODEL_VERSION,
    };
  });

  return result;
}

export function selectByEWMA(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10,
  decayAlpha: number = 0.1
): string[] {
  if (spins.length < minSpins) return [];
  const stats = calculateEWMAPocketStats(spins, wheelType, decayAlpha);
  const allNumbers = getAllWheelNumbers(wheelType);
  const scores: Record<string, number> = {};
  allNumbers.forEach((n) => (scores[n] = stats[n].normalizedScore));

  const sorted = sortNumbersDeterministically(allNumbers, scores, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 11. PHYSICAL: Wheel-Distance Jump Selection ─────────────────────────────
export interface WheelDistanceJumpStats {
  clockwiseDistances: Record<number, number>;
  counterClockwiseDistances: Record<number, number>;
  minCircularDistances: Record<number, number>;
  sampleSize: number;
}

export function calculateWheelDistanceJumpStats(
  spins: string[],
  wheelType: WheelType
): WheelDistanceJumpStats {
  const seq = getWheelSequence(wheelType);
  const K = seq.length;
  const maxMinDist = Math.floor(K / 2);

  const clockwiseDistances: Record<number, number> = {};
  const counterClockwiseDistances: Record<number, number> = {};
  const minCircularDistances: Record<number, number> = {};

  for (let d = 0; d < K; d++) {
    clockwiseDistances[d] = 0;
    counterClockwiseDistances[d] = 0;
  }
  for (let d = 0; d <= maxMinDist; d++) {
    minCircularDistances[d] = 0;
  }

  let sampleSize = 0;
  for (let i = 0; i < spins.length - 1; i++) {
    const idx1 = seq.indexOf(normalizePocket(spins[i]));
    const idx2 = seq.indexOf(normalizePocket(spins[i + 1]));
    if (idx1 !== -1 && idx2 !== -1) {
      const cw = (idx2 - idx1 + K) % K;
      const ccw = (idx1 - idx2 + K) % K;
      const minD = Math.min(cw, ccw);

      clockwiseDistances[cw] = (clockwiseDistances[cw] || 0) + 1;
      counterClockwiseDistances[ccw] = (counterClockwiseDistances[ccw] || 0) + 1;
      minCircularDistances[minD] = (minCircularDistances[minD] || 0) + 1;
      sampleSize++;
    }
  }

  return {
    clockwiseDistances,
    counterClockwiseDistances,
    minCircularDistances,
    sampleSize,
  };
}

export function selectByWheelDistance(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const seq = getWheelSequence(wheelType);
  const distStats = calculateWheelDistanceJumpStats(spins, wheelType);

  const lastSpin = normalizePocket(spins[spins.length - 1]);
  const lastIdx = seq.indexOf(lastSpin);
  if (lastIdx === -1) return seq.slice(0, 18);

  const K = seq.length;
  const scores: Record<string, number> = {};
  seq.forEach((n, idx) => {
    const distFromLast = (idx - lastIdx + K) % K;
    scores[n] = distStats.clockwiseDistances[distFromLast] || 0;
  });

  const sorted = sortNumbersDeterministically(seq, scores, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 12. PHYSICAL: Sector Transition Selection ────────────────────────────────
export interface SectorTransitionStats {
  numSectors: number;
  transitionMatrix: Record<number, Record<number, number>>;
  smoothedMatrix: Record<number, Record<number, number>>;
  sampleSize: number;
}

export function calculateSectorTransitionStats(
  spins: string[],
  wheelType: WheelType
): SectorTransitionStats {
  const seq = getWheelSequence(wheelType);
  const K = seq.length;
  const numSectors = 6;
  const sectorSize = Math.ceil(K / numSectors);

  const getSectorIndex = (pocket: string): number => {
    const norm = normalizePocket(pocket);
    const idx = seq.indexOf(norm);
    if (idx === -1) return 0;
    return Math.floor(idx / sectorSize) % numSectors;
  };

  const transitionMatrix: Record<number, Record<number, number>> = {};
  for (let s = 0; s < numSectors; s++) {
    transitionMatrix[s] = {};
    for (let s2 = 0; s2 < numSectors; s2++) transitionMatrix[s][s2] = 0;
  }

  let sampleSize = 0;
  for (let i = 0; i < spins.length - 1; i++) {
    const sPrev = getSectorIndex(spins[i]);
    const sNext = getSectorIndex(spins[i + 1]);
    transitionMatrix[sPrev][sNext]++;
    sampleSize++;
  }

  // Laplace smoothed transition matrix
  const smoothedMatrix: Record<number, Record<number, number>> = {};
  for (let s = 0; s < numSectors; s++) {
    smoothedMatrix[s] = {};
    let totalFromSector = 0;
    for (let s2 = 0; s2 < numSectors; s2++) totalFromSector += transitionMatrix[s][s2];

    for (let s2 = 0; s2 < numSectors; s2++) {
      smoothedMatrix[s][s2] = (transitionMatrix[s][s2] + 1) / (totalFromSector + numSectors);
    }
  }

  return {
    numSectors,
    transitionMatrix,
    smoothedMatrix,
    sampleSize,
  };
}

export function selectBySectorTransition(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const seq = getWheelSequence(wheelType);
  const K = seq.length;
  const numSectors = 6;
  const sectorSize = Math.ceil(K / numSectors);

  const getSectorIndex = (pocket: string): number => {
    const norm = normalizePocket(pocket);
    const idx = seq.indexOf(norm);
    if (idx === -1) return 0;
    return Math.floor(idx / sectorSize) % numSectors;
  };

  const stats = calculateSectorTransitionStats(spins, wheelType);
  const lastSpin = normalizePocket(spins[spins.length - 1]);
  const lastSec = getSectorIndex(lastSpin);
  const nextSecScores = stats.smoothedMatrix[lastSec];

  const scores: Record<string, number> = {};
  seq.forEach((n) => {
    const sec = getSectorIndex(n);
    scores[n] = nextSecScores[sec] || 0;
  });

  const sorted = sortNumbersDeterministically(seq, scores, false, spins, wheelType);
  return sorted.slice(0, 18);
}

// ─── 13. CONDITIONAL: Markov Conditional Selection ────────────────────────────
export function selectByMarkovConditional(
  spins: string[],
  wheelType: WheelType,
  minSpins: number = 10
): string[] {
  if (spins.length < minSpins) return [];
  const lastSpin = spins[spins.length - 1];

  let lastSpinOccurrences = 0;
  for (let i = 0; i < spins.length - 1; i++) {
    if (spins[i] === lastSpin) lastSpinOccurrences++;
  }

  // Require at least 2 historical occurrences of lastSpin for conditional sample validity
  // If insufficient sample (< 2 occurrences), method ABSTAINS by returning []
  if (lastSpinOccurrences < 2) {
    return [];
  }

  return selectByTransition(spins, wheelType, minSpins);
}

// ─── Main candidate generator executor for a single method ───────────────────
export function generateExperimentalCandidates(
  spins: string[],
  config: CandidateEngineConfig,
  sessionId: string = 'active_session'
): CandidateSnapshotRecord {
  const { method, minSpinsRequired, historyCutoff, wheelType, priorAlpha, neighbourRadius, decayAlpha } =
    config;

  const activeSpins = spins.slice(-historyCutoff);
  const isSufficient = activeSpins.length >= minSpinsRequired;

  let selectedNumbers: string[] = [];

  if (isSufficient) {
    switch (method) {
      case 'frequency':
        selectedNumbers = selectByFrequency(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'recency':
        selectedNumbers = selectByRecency(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'transition':
        selectedNumbers = selectByTransition(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'wheel_neighbour':
        selectedNumbers = selectByWheelNeighbour(activeSpins, wheelType, minSpinsRequired, neighbourRadius || 8);
        break;
      case 'opposite_pocket':
        selectedNumbers = selectByOppositePocket(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'sector':
        selectedNumbers = selectBySector(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'bayesian':
        selectedNumbers = selectByBayesianSmoothing(activeSpins, wheelType, minSpinsRequired, priorAlpha || 1.0);
        break;
      case 'hot_cold':
        selectedNumbers = selectByHotColdTrend(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'rolling_window':
        selectedNumbers = selectByRollingWindow(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'ewma':
        selectedNumbers = selectByEWMA(activeSpins, wheelType, minSpinsRequired, decayAlpha || 0.1);
        break;
      case 'wheel_distance':
        selectedNumbers = selectByWheelDistance(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'sector_transition':
        selectedNumbers = selectBySectorTransition(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'markov':
        selectedNumbers = selectByMarkovConditional(activeSpins, wheelType, minSpinsRequired);
        break;
      case 'weighted_ensemble':
      default:
        selectedNumbers = selectByFrequency(activeSpins, wheelType, minSpinsRequired);
        break;
    }
  }

  const hasSufficientData = isSufficient && selectedNumbers.length > 0;

  // Ensure EXACTLY 18 numbers if sufficient data produced output
  if (hasSufficientData && selectedNumbers.length !== 18) {
    const allNums = getAllWheelNumbers(wheelType);
    const set = new Set(selectedNumbers);
    allNums.forEach((n) => {
      if (set.size < 18) set.add(n);
    });
    selectedNumbers = Array.from(set).slice(0, 18);
  }

  return {
    id: `snap_${Date.now()}_${method}`,
    timestamp: Date.now(),
    method,
    parameters: config,
    sourceSessionId: sessionId,
    historyCutoff: activeSpins.length,
    selectedNumbers,
    isSufficientData: hasSufficientData,
    modelVersion: LAB_MODEL_VERSION,
    disclaimer: CANDIDATE_ENGINE_DISCLAIMER,
  };
}

/**
 * Computes candidate snapshots for all 13 analytical methods.
 */
export function computeAllCandidateMethods(
  spins: { number: string }[],
  wheelType: WheelType,
  sessionId: string = 'active_session'
): Record<CandidateMethodId, CandidateSnapshotRecord> {
  const spinStrings = spins.map((s) => s.number);

  const methods: CandidateMethodId[] = [
    'frequency',
    'recency',
    'transition',
    'wheel_neighbour',
    'opposite_pocket',
    'sector',
    'bayesian',
    'hot_cold',
    'rolling_window',
    'ewma',
    'wheel_distance',
    'sector_transition',
    'markov',
  ];

  const result: Partial<Record<CandidateMethodId, CandidateSnapshotRecord>> = {};

  methods.forEach((method) => {
    result[method] = generateExperimentalCandidates(
      spinStrings,
      {
        method,
        minSpinsRequired: 10,
        historyCutoff: Math.max(spinStrings.length, 1),
        wheelType,
      },
      sessionId
    );
  });

  return result as Record<CandidateMethodId, CandidateSnapshotRecord>;
}
