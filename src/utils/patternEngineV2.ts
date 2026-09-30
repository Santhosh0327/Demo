import { WheelType } from '../types/roulette';
import { getAllWheelNumbers, getPocketColor, getDozen, getColumn, getParity, getRange } from './rouletteRules';
import { CandidateMethodId, CandidateSnapshotRecord, sortNumbersDeterministically } from './candidateEngineLab';
import { normalizePocket } from './candidateDiff';
import { getExactOppositePockets } from './wheelLab';

function isOdd(numStr: string): boolean {
  return getParity(numStr) === 'Odd';
}
function isEven(numStr: string): boolean {
  return getParity(numStr) === 'Even';
}
function isHigh(numStr: string): boolean {
  return getRange(numStr) === 'High';
}
function isLow(numStr: string): boolean {
  return getRange(numStr) === 'Low';
}

export type SignalFamilyId =
  | 'A_FREQUENCY'
  | 'B_RECENCY'
  | 'C_SEQUENCE'
  | 'D_WHEEL_TOPOLOGY'
  | 'E_TABLE_CATEGORY'
  | 'F_REGIME';

export type FrequencyMomentumState = 'RISING' | 'STABLE' | 'FALLING';

export type HotColdClassificationV2 =
  | 'HOT_SHORT_TERM'
  | 'HOT_PERSISTENT'
  | 'WARMING'
  | 'NEUTRAL'
  | 'COOLING'
  | 'COLD';

export type GapClassification = 'RECENT' | 'NORMAL_GAP' | 'LONG_GAP';

export type SessionRegime =
  | 'DISPERSED'
  | 'CLUSTERED'
  | 'STREAK_HEAVY'
  | 'ALTERNATING'
  | 'REPEAT_HEAVY'
  | 'SECTOR_CONCENTRATED'
  | 'NO_CLEAR_STRUCTURE';

export interface MultiWindowMetrics {
  freq5: number;
  freq10: number;
  freq20: number;
  freq30: number;
  freq50: number;
  freqFull: number;
  momentum: FrequencyMomentumState;
  hotColdClassification: HotColdClassificationV2;
}

export interface PocketGapAnalysis {
  pocket: string;
  currentGap: number;
  averageGap: number;
  medianGap: number;
  gapVariance: number;
  lastReappearanceInterval: number | null;
  classification: GapClassification;
  repeatedIntervals: number[];
}

export interface NGramPatternMatch {
  patternId: string;
  order: 1 | 2 | 3;
  sequenceStr: string;
  predictedPocket: string;
  occurrences: number;
  support: number;
  lastSeenSpinIndex: number;
  status: 'NEW' | 'REPEATED' | 'PERSISTENT' | 'WEAKENING' | 'EXPIRED';
}

export interface CategoryPatternMatch {
  type: 'COLOR' | 'DOZEN' | 'COLUMN' | 'ODD_EVEN' | 'HIGH_LOW';
  patternName: string;
  sequenceStr: string;
  occurrences: number;
  currentStreakLength: number;
  continuationHistorySupport: number;
  reversalHistorySupport: number;
  suggestedState: string;
}

export interface DynamicWheelArc {
  startPocket: string;
  endPocket: string;
  pockets: string[];
  observedHits: number;
  concentrationPct: number;
}

export interface CategorySignalResult {
  colorSignal: { choice: 'RED' | 'BLACK' | 'NEUTRAL'; score: number; reason: string };
  dozenSignal: { choice: 'D1' | 'D2' | 'D3' | 'TIE'; score: number; reason: string };
  columnSignal: { choice: 'C1' | 'C2' | 'C3' | 'TIE'; score: number; reason: string };
  oddEvenSignal: { choice: 'ODD' | 'EVEN' | 'NEUTRAL'; score: number; reason: string };
  highLowSignal: { choice: 'HIGH' | 'LOW' | 'NEUTRAL'; score: number; reason: string };
}

export interface PocketAnalysisV2 {
  pocket: string;
  ensembleScore: number;
  methodAgreementCount: number; // 0..13
  independentFamilyAgreementCount: number; // 0..6
  familyScores: Record<SignalFamilyId, number>; // 0..1
  supportingMethods: CandidateMethodId[];
  conflictingMethods: CandidateMethodId[];
  multiWindow: MultiWindowMetrics;
  gapAnalysis: PocketGapAnalysis;
  sequenceMatches: NGramPatternMatch[];
  isSetA: boolean; // Consensus across independent families
  isSetB: boolean; // Trend / Sequence supported
  isSetC: boolean; // Wheel / Structure supported
  consensus2of3: boolean; // Present in >= 2 of Set A, B, C
  consensus3of3: boolean; // Present in all 3 of Set A, B, C
}

export interface V2PatternEngineOutput {
  timestamp: number;
  historyLength: number;
  wheelType: WheelType;
  regime: SessionRegime;
  regimeConfidence: number; // 0..1
  hasStrongSignal: boolean; // Anti-overfitting / Randomness check
  signalStatusText: string;

  pockets: Record<string, PocketAnalysisV2>;
  allPocketsSorted: PocketAnalysisV2[];

  setA: string[]; // CONSENSUS SET
  setB: string[]; // TREND / SEQUENCE SET
  setC: string[]; // WHEEL / STRUCTURE SET
  consensus2of3: string[]; // 2/3 CONSENSUS SET
  consensus3of3: string[]; // 3/3 CONSENSUS SET

  ge2FamiliesSet: string[];
  ge3FamiliesSet: string[];
  ge4FamiliesSet: string[];

  categorySignals: CategorySignalResult;
  dynamicWheelArc: DynamicWheelArc | null;
  activeNGramPatterns: NGramPatternMatch[];
  activeCategoryPatterns: CategoryPatternMatch[];

  lookAheadCheckPass: boolean; // Mandatory invariant verification
}

/**
 * Calculates Median of a numeric array
 */
function calculateMedian(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Method to Signal Family Mapping
 */
export const METHOD_FAMILY_MAP: Record<CandidateMethodId, SignalFamilyId> = {
  frequency: 'A_FREQUENCY',
  hot_cold: 'A_FREQUENCY',
  rolling_window: 'A_FREQUENCY',
  ewma: 'A_FREQUENCY',

  recency: 'B_RECENCY',

  transition: 'C_SEQUENCE',
  markov: 'C_SEQUENCE',

  wheel_neighbour: 'D_WHEEL_TOPOLOGY',
  opposite_pocket: 'D_WHEEL_TOPOLOGY',
  sector: 'D_WHEEL_TOPOLOGY',
  wheel_distance: 'D_WHEEL_TOPOLOGY',
  sector_transition: 'D_WHEEL_TOPOLOGY',

  bayesian: 'A_FREQUENCY',
  weighted_ensemble: 'A_FREQUENCY',
};

/**
 * Multi-window frequency & momentum calculation
 */
export function computeMultiWindowMetrics(
  pocket: string,
  spinHistory: string[]
): MultiWindowMetrics {
  const normPocket = normalizePocket(pocket);
  const total = spinHistory.length;

  const countInLastN = (n: number) => {
    if (total === 0) return 0;
    const window = spinHistory.slice(-Math.min(n, total));
    return window.filter((s) => normalizePocket(s) === normPocket).length;
  };

  const freq5 = countInLastN(5);
  const freq10 = countInLastN(10);
  const freq20 = countInLastN(20);
  const freq30 = countInLastN(30);
  const freq50 = countInLastN(50);
  const freqFull = spinHistory.filter((s) => normalizePocket(s) === normPocket).length;

  // Calculate Frequency Momentum (compare last 10 vs previous 10)
  let momentum: FrequencyMomentumState = 'STABLE';
  if (total >= 10) {
    const prev10Window = spinHistory.slice(-Math.min(20, total), -10);
    const prev10Count = prev10Window.filter((s) => normalizePocket(s) === normPocket).length;
    if (freq10 > prev10Count) momentum = 'RISING';
    else if (freq10 < prev10Count) momentum = 'FALLING';
  }

  // Hot/Cold 2.0 Classification
  let hotColdClassification: HotColdClassificationV2 = 'NEUTRAL';
  if (freq10 >= 3) {
    hotColdClassification = freq50 >= 6 ? 'HOT_PERSISTENT' : 'HOT_SHORT_TERM';
  } else if (momentum === 'RISING' && freq10 >= 1) {
    hotColdClassification = 'WARMING';
  } else if (momentum === 'FALLING' && freq10 === 0 && freq20 >= 2) {
    hotColdClassification = 'COOLING';
  } else if (freq30 === 0) {
    hotColdClassification = 'COLD';
  }

  return {
    freq5,
    freq10,
    freq20,
    freq30,
    freq50,
    freqFull,
    momentum,
    hotColdClassification,
  };
}

/**
 * Gap and Reappearance analysis per pocket
 */
export function computePocketGapAnalysis(
  pocket: string,
  spinHistory: string[]
): PocketGapAnalysis {
  const normPocket = normalizePocket(pocket);
  const appearanceIndices: number[] = [];

  spinHistory.forEach((num, idx) => {
    if (normalizePocket(num) === normPocket) {
      appearanceIndices.push(idx);
    }
  });

  const totalSpins = spinHistory.length;
  const currentGap = appearanceIndices.length > 0
    ? totalSpins - 1 - appearanceIndices[appearanceIndices.length - 1]
    : totalSpins;

  const gaps: number[] = [];
  for (let i = 1; i < appearanceIndices.length; i++) {
    gaps.push(appearanceIndices[i] - appearanceIndices[i - 1]);
  }

  const averageGap = gaps.length > 0 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : totalSpins;
  const medianGap = calculateMedian(gaps);

  const variance = gaps.length > 0
    ? gaps.reduce((sum, g) => sum + Math.pow(g - averageGap, 2), 0) / gaps.length
    : 0;

  const lastReappearanceInterval = gaps.length > 0 ? gaps[gaps.length - 1] : null;

  // Gap classification without gambler's fallacy wording
  let classification: GapClassification = 'NORMAL_GAP';
  if (currentGap <= 3) {
    classification = 'RECENT';
  } else if (averageGap > 0 && currentGap > averageGap * 1.5) {
    classification = 'LONG_GAP';
  }

  // Detect repeated gap interval patterns
  const intervalCounts: Record<number, number> = {};
  gaps.forEach((g) => {
    intervalCounts[g] = (intervalCounts[g] || 0) + 1;
  });
  const repeatedIntervals = Object.entries(intervalCounts)
    .filter(([_, count]) => count >= 2)
    .map(([gapVal]) => Number(gapVal));

  return {
    pocket: normPocket,
    currentGap,
    averageGap,
    medianGap,
    gapVariance: variance,
    lastReappearanceInterval,
    classification,
    repeatedIntervals,
  };
}

/**
 * Detect N-Gram Sequence Matches (1-step, 2-step, 3-step)
 */
export function detectNGramPatterns(spinHistory: string[]): NGramPatternMatch[] {
  const matches: NGramPatternMatch[] = [];
  const total = spinHistory.length;
  if (total < 10) return matches;

  const lastPocket = spinHistory[total - 1];
  const secondLastPocket = total >= 2 ? spinHistory[total - 2] : null;
  const thirdLastPocket = total >= 3 ? spinHistory[total - 3] : null;

  // 1. Order-2 N-Gram: (A, B) -> C
  if (secondLastPocket) {
    const pair = `${secondLastPocket}->${lastPocket}`;
    const targetCounts: Record<string, number> = {};
    let totalOccurrences = 0;
    let lastSeen = 0;

    for (let i = 0; i < total - 2; i++) {
      if (spinHistory[i] === secondLastPocket && spinHistory[i + 1] === lastPocket) {
        const next = spinHistory[i + 2];
        targetCounts[next] = (targetCounts[next] || 0) + 1;
        totalOccurrences++;
        lastSeen = i + 2;
      }
    }

    if (totalOccurrences >= 2) {
      Object.entries(targetCounts).forEach(([pred, count]) => {
        if (count >= 2) {
          matches.push({
            patternId: `ngram2_${pair}_to_${pred}`,
            order: 2,
            sequenceStr: `${secondLastPocket} → ${lastPocket} → ${pred}`,
            predictedPocket: pred,
            occurrences: count,
            support: totalOccurrences,
            lastSeenSpinIndex: lastSeen,
            status: count >= 3 ? 'PERSISTENT' : 'REPEATED',
          });
        }
      });
    }
  }

  // 2. Order-3 N-Gram: (A, B, C) -> D
  if (secondLastPocket && thirdLastPocket && total >= 25) {
    const triple = `${thirdLastPocket}->${secondLastPocket}->${lastPocket}`;
    const targetCounts: Record<string, number> = {};
    let totalOccurrences = 0;
    let lastSeen = 0;

    for (let i = 0; i < total - 3; i++) {
      if (
        spinHistory[i] === thirdLastPocket &&
        spinHistory[i + 1] === secondLastPocket &&
        spinHistory[i + 2] === lastPocket
      ) {
        const next = spinHistory[i + 3];
        targetCounts[next] = (targetCounts[next] || 0) + 1;
        totalOccurrences++;
        lastSeen = i + 3;
      }
    }

    if (totalOccurrences >= 2) {
      Object.entries(targetCounts).forEach(([pred, count]) => {
        if (count >= 2) {
          matches.push({
            patternId: `ngram3_${triple}_to_${pred}`,
            order: 3,
            sequenceStr: `${thirdLastPocket} → ${secondLastPocket} → ${lastPocket} → ${pred}`,
            predictedPocket: pred,
            occurrences: count,
            support: totalOccurrences,
            lastSeenSpinIndex: lastSeen,
            status: 'PERSISTENT',
          });
        }
      });
    }
  }

  return matches;
}

/**
 * Category Sequence & Run-Length Transition Engine
 */
export function computeCategoryConsensus(spinHistory: string[]): CategorySignalResult {
  const total = spinHistory.length;
  if (total < 5) {
    return {
      colorSignal: { choice: 'NEUTRAL', score: 0, reason: 'Insufficient history (< 5 spins)' },
      dozenSignal: { choice: 'TIE', score: 0, reason: 'Insufficient history (< 5 spins)' },
      columnSignal: { choice: 'TIE', score: 0, reason: 'Insufficient history (< 5 spins)' },
      oddEvenSignal: { choice: 'NEUTRAL', score: 0, reason: 'Insufficient history (< 5 spins)' },
      highLowSignal: { choice: 'NEUTRAL', score: 0, reason: 'Insufficient history (< 5 spins)' },
    };
  }

  // 1. Color Signal Analysis
  const recentSpins = spinHistory.slice(-20);
  let redCount = 0;
  let blackCount = 0;
  recentSpins.forEach((num) => {
    const c = getPocketColor(num);
    if (c === 'red') redCount++;
    else if (c === 'black') blackCount++;
  });

  let colorChoice: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  let colorReason = 'Equal or balanced color distribution';
  let colorScore = 0;

  if (redCount > blackCount + 2) {
    colorChoice = 'RED';
    colorScore = (redCount - blackCount) / 10;
    colorReason = `Red dominant in last ${recentSpins.length} spins (${redCount} Red vs ${blackCount} Black)`;
  } else if (blackCount > redCount + 2) {
    colorChoice = 'BLACK';
    colorScore = (blackCount - redCount) / 10;
    colorReason = `Black dominant in last ${recentSpins.length} spins (${blackCount} Black vs ${redCount} Red)`;
  }

  // 2. Dozen Signal Analysis
  const dozCounts = { D1: 0, D2: 0, D3: 0 };
  recentSpins.forEach((num) => {
    const d = getDozen(num);
    if (d === '1st') dozCounts.D1++;
    else if (d === '2nd') dozCounts.D2++;
    else if (d === '3rd') dozCounts.D3++;
  });

  let dozenChoice: 'D1' | 'D2' | 'D3' | 'TIE' = 'TIE';
  let dozenReason = 'Balanced dozen frequency';
  let dozenScore = 0;

  const sortedDoz = Object.entries(dozCounts).sort((a, b) => b[1] - a[1]);
  if (sortedDoz[0][1] > sortedDoz[1][1] + 1) {
    dozenChoice = sortedDoz[0][0] as any;
    dozenScore = sortedDoz[0][1] / recentSpins.length;
    dozenReason = `Highest frequency in recent window: ${dozenChoice} (${sortedDoz[0][1]} hits)`;
  }

  // 3. Column Signal Analysis
  const colCounts = { C1: 0, C2: 0, C3: 0 };
  recentSpins.forEach((num) => {
    const c = getColumn(num);
    if (c === '1st') colCounts.C1++;
    else if (c === '2nd') colCounts.C2++;
    else if (c === '3rd') colCounts.C3++;
  });

  let columnChoice: 'C1' | 'C2' | 'C3' | 'TIE' = 'TIE';
  let columnReason = 'Balanced column frequency';
  let columnScore = 0;

  const sortedCol = Object.entries(colCounts).sort((a, b) => b[1] - a[1]);
  if (sortedCol[0][1] > sortedCol[1][1] + 1) {
    columnChoice = sortedCol[0][0] as any;
    columnScore = sortedCol[0][1] / recentSpins.length;
    columnReason = `Highest frequency in recent window: ${columnChoice} (${sortedCol[0][1]} hits)`;
  }

  // 4. Odd/Even Signal Analysis
  let oddCount = 0;
  let evenCount = 0;
  recentSpins.forEach((num) => {
    if (isOdd(num)) oddCount++;
    else if (isEven(num)) evenCount++;
  });

  let oeChoice: 'ODD' | 'EVEN' | 'NEUTRAL' = 'NEUTRAL';
  let oeReason = 'Balanced Odd/Even distribution';
  let oeScore = 0;

  if (oddCount > evenCount + 2) {
    oeChoice = 'ODD';
    oeScore = (oddCount - evenCount) / 10;
    oeReason = `Odd dominant in recent window (${oddCount} Odd vs ${evenCount} Even)`;
  } else if (evenCount > oddCount + 2) {
    oeChoice = 'EVEN';
    oeScore = (evenCount - oddCount) / 10;
    oeReason = `Even dominant in recent window (${evenCount} Even vs ${oddCount} Odd)`;
  }

  // 5. High/Low Signal Analysis
  let highCount = 0;
  let lowCount = 0;
  recentSpins.forEach((num) => {
    if (isHigh(num)) highCount++;
    else if (isLow(num)) lowCount++;
  });

  let hlChoice: 'HIGH' | 'LOW' | 'NEUTRAL' = 'NEUTRAL';
  let hlReason = 'Balanced High/Low distribution';
  let hlScore = 0;

  if (highCount > lowCount + 2) {
    hlChoice = 'HIGH';
    hlScore = (highCount - lowCount) / 10;
    hlReason = `High dominant in recent window (${highCount} High vs ${lowCount} Low)`;
  } else if (lowCount > highCount + 2) {
    hlChoice = 'LOW';
    hlScore = (lowCount - highCount) / 10;
    hlReason = `Low dominant in recent window (${lowCount} Low vs ${highCount} High)`;
  }

  return {
    colorSignal: { choice: colorChoice, score: colorScore, reason: colorReason },
    dozenSignal: { choice: dozenChoice, score: dozenScore, reason: dozenReason },
    columnSignal: { choice: columnChoice, score: columnScore, reason: columnReason },
    oddEvenSignal: { choice: oeChoice, score: oeScore, reason: oeReason },
    highLowSignal: { choice: hlChoice, score: hlScore, reason: hlReason },
  };
}

/**
 * Dynamic Wheel Sector Arc Concentration Detection
 */
export function computeDynamicWheelArc(
  spinHistory: string[],
  wheelType: WheelType
): DynamicWheelArc | null {
  if (spinHistory.length < 10) return null;
  const recent10 = spinHistory.slice(-10);
  const wheelSequence = getAllWheelNumbers(wheelType);
  const arcLength = 7;

  let bestArcStart = 0;
  let maxHits = 0;

  for (let i = 0; i < wheelSequence.length; i++) {
    const arcPockets = new Set<string>();
    for (let j = 0; j < arcLength; j++) {
      arcPockets.add(normalizePocket(wheelSequence[(i + j) % wheelSequence.length]));
    }

    let hits = 0;
    recent10.forEach((num) => {
      if (arcPockets.has(normalizePocket(num))) hits++;
    });

    if (hits > maxHits) {
      maxHits = hits;
      bestArcStart = i;
    }
  }

  if (maxHits < 3) return null; // Insufficient concentration support

  const selectedArcPockets: string[] = [];
  for (let j = 0; j < arcLength; j++) {
    selectedArcPockets.push(wheelSequence[(bestArcStart + j) % wheelSequence.length]);
  }

  return {
    startPocket: selectedArcPockets[0],
    endPocket: selectedArcPockets[selectedArcPockets.length - 1],
    pockets: selectedArcPockets,
    observedHits: maxHits,
    concentrationPct: (maxHits / 10) * 100,
  };
}

/**
 * Session Regime Classification
 */
export function computeSessionRegime(spinHistory: string[], wheelType: WheelType): {
  regime: SessionRegime;
  confidence: number;
  reason: string;
} {
  const total = spinHistory.length;
  if (total < 10) {
    return { regime: 'NO_CLEAR_STRUCTURE', confidence: 0, reason: 'Insufficient history (< 10 spins)' };
  }

  const recent20 = spinHistory.slice(-20);

  // Check Category Alternation
  let alternations = 0;
  for (let i = 1; i < recent20.length; i++) {
    const c1 = getPocketColor(recent20[i - 1]);
    const c2 = getPocketColor(recent20[i]);
    if ((c1 === 'red' && c2 === 'black') || (c1 === 'black' && c2 === 'red')) {
      alternations++;
    }
  }
  if (alternations >= 12) {
    return {
      regime: 'ALTERNATING',
      confidence: alternations / 20,
      reason: `High color alternation observed (${alternations} transitions in last 20 spins)`,
    };
  }

  // Check Category Streaks
  let currentStreak = 1;
  let maxStreak = 1;
  for (let i = 1; i < recent20.length; i++) {
    const c1 = getPocketColor(recent20[i - 1]);
    const c2 = getPocketColor(recent20[i]);
    if (c1 === c2 && c1 !== 'green') {
      currentStreak++;
      maxStreak = Math.max(maxStreak, currentStreak);
    } else {
      currentStreak = 1;
    }
  }
  if (maxStreak >= 5) {
    return {
      regime: 'STREAK_HEAVY',
      confidence: maxStreak / 10,
      reason: `Long color streak detected (Streak length ${maxStreak})`,
    };
  }

  // Check Sector Concentration
  const dynamicArc = computeDynamicWheelArc(recent20, wheelType);
  if (dynamicArc && dynamicArc.observedHits >= 5) {
    return {
      regime: 'SECTOR_CONCENTRATED',
      confidence: dynamicArc.concentrationPct / 100,
      reason: `High physical wheel concentration (${dynamicArc.observedHits}/10 hits in arc ${dynamicArc.startPocket}–${dynamicArc.endPocket})`,
    };
  }

  return {
    regime: 'DISPERSED',
    confidence: 0.5,
    reason: 'Standard historical dispersion observed',
  };
}

/**
 * MAIN ENTRY POINT: Run V2 Advanced Pattern Engine
 */
export function runV2PatternEngine(
  spins: { number: string }[],
  wheelType: WheelType,
  allMethodSnapshots: Record<CandidateMethodId, CandidateSnapshotRecord>,
  targetSpinIndex?: number
): V2PatternEngineOutput {
  const spinHistory = spins.map((s) => s.number);
  const totalSpins = spinHistory.length;
  const allWheelNumbers = getAllWheelNumbers(wheelType);

  // Mandatory Look-Ahead Test Invariant
  const lookAheadCheckPass = targetSpinIndex !== undefined ? totalSpins < targetSpinIndex : true;
  if (!lookAheadCheckPass) {
    console.error(`[LOOK-AHEAD VIOLATION] Target spin #${targetSpinIndex} evaluated with spin history length ${totalSpins}!`);
  }

  // 1. Compute Regime & Dynamic Arc
  const regimeResult = computeSessionRegime(spinHistory, wheelType);
  const dynamicWheelArc = computeDynamicWheelArc(spinHistory, wheelType);
  const categorySignals = computeCategoryConsensus(spinHistory);
  const activeNGramPatterns = detectNGramPatterns(spinHistory);

  // Anti-Overfitting & Randomness Check
  const hasStrongSignal = totalSpins >= 10 && (regimeResult.confidence >= 0.4 || activeNGramPatterns.length > 0);
  const signalStatusText = hasStrongSignal
    ? `HISTORICAL PATTERN SIGNAL ACTIVE (${regimeResult.regime})`
    : 'NO STRONG HISTORICAL SIGNAL / RANDOM DISPERSION';

  // 2. Process Pocket-Wise Analysis & Family Scores
  const pocketMap: Record<string, PocketAnalysisV2> = {};

  allWheelNumbers.forEach((pocket) => {
    const normPocket = normalizePocket(pocket);
    const multiWindow = computeMultiWindowMetrics(normPocket, spinHistory);
    const gapAnalysis = computePocketGapAnalysis(normPocket, spinHistory);

    // Collect method recommendations
    const supportingMethods: CandidateMethodId[] = [];
    const conflictingMethods: CandidateMethodId[] = [];

    const methodEntries = Object.entries(allMethodSnapshots) as [CandidateMethodId, CandidateSnapshotRecord][];
    methodEntries.forEach(([mId, snap]) => {
      const selectedSet = new Set((snap.selectedNumbers || []).map(normalizePocket));
      if (selectedSet.has(normPocket)) {
        supportingMethods.push(mId);
      } else {
        conflictingMethods.push(mId);
      }
    });

    const methodAgreementCount = supportingMethods.length;

    // Calculate Family Scores (0..1 normalized per family)
    const familyScores: Record<SignalFamilyId, number> = {
      A_FREQUENCY: 0,
      B_RECENCY: 0,
      C_SEQUENCE: 0,
      D_WHEEL_TOPOLOGY: 0,
      E_TABLE_CATEGORY: 0,
      F_REGIME: 0,
    };

    // Family A: Frequency
    const freqScore = Math.min(1.0, multiWindow.freq20 / 4);
    familyScores.A_FREQUENCY = freqScore;

    // Family B: Recency (Continuous EWMA exponential decay based on current gap)
    const recencyScore = Math.exp(-gapAnalysis.currentGap / 12);
    familyScores.B_RECENCY = Math.min(1.0, Math.max(0.05, recencyScore));

    // Family C: Sequence
    const pocketNgrams = activeNGramPatterns.filter((ng) => normalizePocket(ng.predictedPocket) === normPocket);
    const sequenceScore = Math.min(1.0, pocketNgrams.reduce((s, ng) => s + ng.support * 0.3, 0));
    familyScores.C_SEQUENCE = sequenceScore;

    // Family D: Wheel Topology (Arc hit & proximity weight)
    let wheelScore = 0;
    if (dynamicWheelArc && dynamicWheelArc.pockets.map(normalizePocket).includes(normPocket)) {
      wheelScore += 0.6;
    }
    const lastSpinStr = spinHistory.length > 0 ? spinHistory[spinHistory.length - 1] : null;
    if (lastSpinStr) {
      const seq = getAllWheelNumbers(wheelType);
      const lastIdx = seq.indexOf(normalizePocket(lastSpinStr));
      const pIdx = seq.indexOf(normPocket);
      if (lastIdx !== -1 && pIdx !== -1) {
        const dist = Math.min(Math.abs(pIdx - lastIdx), seq.length - Math.abs(pIdx - lastIdx));
        wheelScore += Math.max(0, 0.4 * (1 - dist / 18));
      }
    }
    familyScores.D_WHEEL_TOPOLOGY = Math.min(1.0, wheelScore);

    // Family E: Category Alignment
    let catScore = 0.5;
    const color = getPocketColor(normPocket);
    if (categorySignals.colorSignal.choice === 'RED' && color === 'red') catScore += 0.3;
    if (categorySignals.colorSignal.choice === 'BLACK' && color === 'black') catScore += 0.3;
    familyScores.E_TABLE_CATEGORY = Math.min(1.0, catScore);

    // Family F: Regime Alignment
    familyScores.F_REGIME = regimeResult.confidence;

    // Count Independent Family Agreement (Families with score >= 0.5)
    const independentFamilyAgreementCount = Object.values(familyScores).filter((s) => s >= 0.5).length;

    // Ensemble Score calculation
    const ensembleScore = (
      familyScores.A_FREQUENCY * 0.25 +
      familyScores.B_RECENCY * 0.20 +
      familyScores.C_SEQUENCE * 0.20 +
      familyScores.D_WHEEL_TOPOLOGY * 0.15 +
      familyScores.E_TABLE_CATEGORY * 0.10 +
      familyScores.F_REGIME * 0.10
    );

    const isSetA = independentFamilyAgreementCount >= 2;
    const isSetB = multiWindow.momentum === 'RISING' || sequenceScore > 0.4 || gapAnalysis.classification === 'RECENT';
    const isSetC = wheelScore > 0.4;

    const consensus2of3 = [isSetA, isSetB, isSetC].filter(Boolean).length >= 2;
    const consensus3of3 = isSetA && isSetB && isSetC;

    pocketMap[normPocket] = {
      pocket: normPocket,
      ensembleScore,
      methodAgreementCount,
      independentFamilyAgreementCount,
      familyScores,
      supportingMethods,
      conflictingMethods,
      multiWindow,
      gapAnalysis,
      sequenceMatches: pocketNgrams,
      isSetA,
      isSetB,
      isSetC,
      consensus2of3,
      consensus3of3,
    };
  });

  const ensembleScoreMap: Record<string, number> = {};
  Object.values(pocketMap).forEach((p) => (ensembleScoreMap[p.pocket] = p.ensembleScore));
  const sortedPocketIds = sortNumbersDeterministically(allWheelNumbers, ensembleScoreMap, false, spinHistory, wheelType);
  const allPocketsSorted = sortedPocketIds.map((id) => pocketMap[id]).filter(Boolean);

  // Build Three Experimental Sets & Consensus Sets
  const setA = allPocketsSorted.filter((p) => p.isSetA).map((p) => p.pocket);
  const setB = allPocketsSorted.filter((p) => p.isSetB).map((p) => p.pocket);
  const setC = allPocketsSorted.filter((p) => p.isSetC).map((p) => p.pocket);
  const consensus2of3 = allPocketsSorted.filter((p) => p.consensus2of3).map((p) => p.pocket);
  const consensus3of3 = allPocketsSorted.filter((p) => p.consensus3of3).map((p) => p.pocket);

  const ge2FamiliesSet = allPocketsSorted.filter((p) => p.independentFamilyAgreementCount >= 2).map((p) => p.pocket);
  const ge3FamiliesSet = allPocketsSorted.filter((p) => p.independentFamilyAgreementCount >= 3).map((p) => p.pocket);
  const ge4FamiliesSet = allPocketsSorted.filter((p) => p.independentFamilyAgreementCount >= 4).map((p) => p.pocket);

  return {
    timestamp: Date.now(),
    historyLength: totalSpins,
    wheelType,
    regime: regimeResult.regime,
    regimeConfidence: regimeResult.confidence,
    hasStrongSignal,
    signalStatusText,
    pockets: pocketMap,
    allPocketsSorted,
    setA,
    setB,
    setC,
    consensus2of3,
    consensus3of3,
    ge2FamiliesSet,
    ge3FamiliesSet,
    ge4FamiliesSet,
    categorySignals,
    dynamicWheelArc,
    activeNGramPatterns,
    activeCategoryPatterns: [],
    lookAheadCheckPass,
  };
}
