import { CandidateMethodId, CandidateSnapshotRecord } from './candidateEngineLab';
import { METHOD_ORDER } from './theoryUnion';
import { getColumn, getDozen, getPocketColor } from './rouletteRules';
import { PocketColor, WheelType } from '../types/roulette';

export type DozenId = '1st' | '2nd' | '3rd';
export type ColumnId = '1st' | '2nd' | '3rd';
export type ColorChoice = 'RED' | 'BLACK' | 'TIE';

export interface DozenPredictionOutput {
  top2Dozens: DozenId[];
  notSelected: DozenId;
  scores: Record<DozenId, number>;
  supportCounts: Record<DozenId, number>;
  theoryVotes: Record<CandidateMethodId, DozenId | 'TIE'>;
}

export interface ColumnPredictionOutput {
  top2Columns: ColumnId[];
  notSelected: ColumnId;
  scores: Record<ColumnId, number>;
  supportCounts: Record<ColumnId, number>;
  theoryVotes: Record<CandidateMethodId, ColumnId | 'TIE'>;
}

export interface RedBlackPredictionOutput {
  primary: ColorChoice;
  isTie: boolean;
  scores: { RED: number; BLACK: number };
  supportCounts: { RED: number; BLACK: number };
  theoryVotes: Record<CandidateMethodId, ColorChoice>;
}

export interface CategorySnapshotData {
  applicableTheoryCount: number;
  applicableTheoryIds: CandidateMethodId[];
  historyCutoff: number;
  calculationVersion: string;
  dozens: DozenPredictionOutput;
  columns: ColumnPredictionOutput;
  redBlack: RedBlackPredictionOutput;
}

export interface CategoryEvaluationData {
  dozenResult: 'HIT' | 'MISS' | 'NOT_EVALUATED';
  columnResult: 'HIT' | 'MISS' | 'NOT_EVALUATED';
  redBlackResult: 'HIT' | 'MISS' | 'ZERO_OUTCOME' | 'NOT_EVALUATED';
  actualNumber: string;
  actualDozen: DozenId | null;
  actualColumn: ColumnId | null;
  actualColor: PocketColor;
}

export interface CategoryMetricStats {
  hits: number;
  misses: number;
  evaluatedSpins: number;
  currentStreak: number;
  longestStreak: number;
  hitRatePercentage: number;
}

export interface RedBlackMetricStats extends CategoryMetricStats {
  zeroOutcomes: number;
  evaluatedNonZeroSpins: number;
}

export interface CategoryPerformanceStats {
  dozens: CategoryMetricStats;
  columns: CategoryMetricStats;
  redBlack: RedBlackMetricStats;
}

export const CATEGORY_CALCULATION_VERSION = '1.0.0-CATEGORY-COMBINED';

/**
 * Derives normalized dozen, column, and Red/Black support from a single theory's candidate numbers.
 */
export function computeTheoryCategorySupport(candidateNumbers: string[]) {
  // Dozens
  let d1 = 0, d2 = 0, d3 = 0;
  // Columns
  let c1 = 0, c2 = 0, c3 = 0;
  // Red / Black
  let r = 0, b = 0;

  candidateNumbers.forEach((numStr) => {
    const dozen = getDozen(numStr);
    if (dozen === '1st') d1++;
    else if (dozen === '2nd') d2++;
    else if (dozen === '3rd') d3++;

    const col = getColumn(numStr);
    if (col === '1st') c1++;
    else if (col === '2nd') c2++;
    else if (col === '3rd') c3++;

    const color = getPocketColor(numStr);
    if (color === 'red') r++;
    else if (color === 'black') b++;
  });

  const totalD = d1 + d2 + d3;
  const normD1 = totalD > 0 ? d1 / totalD : 0;
  const normD2 = totalD > 0 ? d2 / totalD : 0;
  const normD3 = totalD > 0 ? d3 / totalD : 0;

  const maxD = Math.max(d1, d2, d3);
  const topDozens: DozenId[] = [];
  if (totalD > 0) {
    if (d1 === maxD) topDozens.push('1st');
    if (d2 === maxD) topDozens.push('2nd');
    if (d3 === maxD) topDozens.push('3rd');
  }

  const dozenVote: DozenId | 'TIE' = topDozens.length === 1 ? topDozens[0] : 'TIE';

  const totalC = c1 + c2 + c3;
  const normC1 = totalC > 0 ? c1 / totalC : 0;
  const normC2 = totalC > 0 ? c2 / totalC : 0;
  const normC3 = totalC > 0 ? c3 / totalC : 0;

  const maxC = Math.max(c1, c2, c3);
  const topColumns: ColumnId[] = [];
  if (totalC > 0) {
    if (c1 === maxC) topColumns.push('1st');
    if (c2 === maxC) topColumns.push('2nd');
    if (c3 === maxC) topColumns.push('3rd');
  }

  const columnVote: ColumnId | 'TIE' = topColumns.length === 1 ? topColumns[0] : 'TIE';

  const totalRB = r + b;
  const normR = totalRB > 0 ? r / totalRB : 0;
  const normB = totalRB > 0 ? b / totalRB : 0;

  let redBlackVote: ColorChoice = 'TIE';
  if (r > b) redBlackVote = 'RED';
  else if (b > r) redBlackVote = 'BLACK';

  return {
    dozens: { d1, d2, d3, totalD, normD1, normD2, normD3, topDozens, dozenVote },
    columns: { c1, c2, c3, totalC, normC1, normC2, normC3, topColumns, columnVote },
    redBlack: { r, b, totalRB, normR, normB, redBlackVote },
  };
}

/**
 * Combines all applicable theory contributions into ONE combined category prediction output.
 */
export function computeCombinedCategoryPrediction(
  allMethods: Record<CandidateMethodId, CandidateSnapshotRecord>,
  wheelType: WheelType = 'European'
): CategorySnapshotData | null {
  const applicableTheoryIds: CandidateMethodId[] = [];

  for (const methodId of METHOD_ORDER) {
    const snap = allMethods[methodId];
    if (snap && snap.isSufficientData && snap.selectedNumbers.length > 0) {
      applicableTheoryIds.push(methodId);
    }
  }

  if (applicableTheoryIds.length === 0) {
    return null;
  }

  const firstSnap = allMethods[applicableTheoryIds[0]];
  const historyCutoff = firstSnap?.historyCutoff ?? 0;

  const dozenScores: Record<DozenId, number> = { '1st': 0, '2nd': 0, '3rd': 0 };
  const dozenSupport: Record<DozenId, number> = { '1st': 0, '2nd': 0, '3rd': 0 };
  const dozenVotes = {} as Record<CandidateMethodId, DozenId | 'TIE'>;

  const columnScores: Record<ColumnId, number> = { '1st': 0, '2nd': 0, '3rd': 0 };
  const columnSupport: Record<ColumnId, number> = { '1st': 0, '2nd': 0, '3rd': 0 };
  const columnVotes = {} as Record<CandidateMethodId, ColumnId | 'TIE'>;

  let redScore = 0;
  let blackScore = 0;
  let redSupport = 0;
  let blackSupport = 0;
  const redBlackVotes = {} as Record<CandidateMethodId, ColorChoice>;

  METHOD_ORDER.forEach((mId) => {
    dozenVotes[mId] = 'TIE';
    columnVotes[mId] = 'TIE';
    redBlackVotes[mId] = 'TIE';
  });

  applicableTheoryIds.forEach((methodId) => {
    const snap = allMethods[methodId];
    const sup = computeTheoryCategorySupport(snap.selectedNumbers);

    // Accumulate Dozen scores & support counts
    dozenScores['1st'] += sup.dozens.normD1;
    dozenScores['2nd'] += sup.dozens.normD2;
    dozenScores['3rd'] += sup.dozens.normD3;

    sup.dozens.topDozens.forEach((d) => {
      dozenSupport[d] += 1;
    });
    dozenVotes[methodId] = sup.dozens.dozenVote;

    // Accumulate Column scores & support counts
    columnScores['1st'] += sup.columns.normC1;
    columnScores['2nd'] += sup.columns.normC2;
    columnScores['3rd'] += sup.columns.normC3;

    sup.columns.topColumns.forEach((c) => {
      columnSupport[c] += 1;
    });
    columnVotes[methodId] = sup.columns.columnVote;

    // Accumulate Red/Black scores & support counts
    redScore += sup.redBlack.normR;
    blackScore += sup.redBlack.normB;

    if (sup.redBlack.redBlackVote === 'RED') redSupport++;
    else if (sup.redBlack.redBlackVote === 'BLACK') blackSupport++;
    redBlackVotes[methodId] = sup.redBlack.redBlackVote;
  });

  // Rank Dozens
  const dozenOrder: DozenId[] = ['1st', '2nd', '3rd'];
  const rankedDozens = [...dozenOrder].sort((a, b) => {
    const diffScore = dozenScores[b] - dozenScores[a];
    if (Math.abs(diffScore) > 1e-6) return diffScore;
    const diffSupport = dozenSupport[b] - dozenSupport[a];
    if (diffSupport !== 0) return diffSupport;
    return dozenOrder.indexOf(a) - dozenOrder.indexOf(b);
  });

  const top2Dozens = [rankedDozens[0], rankedDozens[1]];
  const notSelectedDozen = rankedDozens[2];

  // Rank Columns
  const columnOrder: ColumnId[] = ['1st', '2nd', '3rd'];
  const rankedColumns = [...columnOrder].sort((a, b) => {
    const diffScore = columnScores[b] - columnScores[a];
    if (Math.abs(diffScore) > 1e-6) return diffScore;
    const diffSupport = columnSupport[b] - columnSupport[a];
    if (diffSupport !== 0) return diffSupport;
    return columnOrder.indexOf(a) - columnOrder.indexOf(b);
  });

  const top2Columns = [rankedColumns[0], rankedColumns[1]];
  const notSelectedColumn = rankedColumns[2];

  // Evaluate Red / Black Primary & Tie
  const rbDiff = redScore - blackScore;
  const isTie = Math.abs(rbDiff) < 1e-6;
  let primaryColor: ColorChoice = 'TIE';
  if (!isTie) {
    primaryColor = redScore > blackScore ? 'RED' : 'BLACK';
  }

  return {
    applicableTheoryCount: applicableTheoryIds.length,
    applicableTheoryIds,
    historyCutoff,
    calculationVersion: CATEGORY_CALCULATION_VERSION,
    dozens: {
      top2Dozens,
      notSelected: notSelectedDozen,
      scores: dozenScores,
      supportCounts: dozenSupport,
      theoryVotes: dozenVotes,
    },
    columns: {
      top2Columns,
      notSelected: notSelectedColumn,
      scores: columnScores,
      supportCounts: columnSupport,
      theoryVotes: columnVotes,
    },
    redBlack: {
      primary: primaryColor,
      isTie,
      scores: { RED: redScore, BLACK: blackScore },
      supportCounts: { RED: redSupport, BLACK: blackSupport },
      theoryVotes: redBlackVotes,
    },
  };
}

/**
 * Evaluates a confirmed winning spin number against a pre-spin category prediction snapshot.
 */
export function evaluateCategoryPrediction(
  spinNumber: string,
  categorySnapshot: CategorySnapshotData | null
): CategoryEvaluationData {
  const actualColor = getPocketColor(spinNumber);
  const actualDozen = getDozen(spinNumber);
  const actualColumn = getColumn(spinNumber);

  if (!categorySnapshot) {
    return {
      dozenResult: 'NOT_EVALUATED',
      columnResult: 'NOT_EVALUATED',
      redBlackResult: 'NOT_EVALUATED',
      actualNumber: spinNumber,
      actualDozen,
      actualColumn,
      actualColor,
    };
  }

  // 1. Dozens Evaluation
  let dozenResult: 'HIT' | 'MISS' | 'NOT_EVALUATED' = 'MISS';
  if (spinNumber === '0' || spinNumber === '00') {
    dozenResult = 'MISS';
  } else if (actualDozen && categorySnapshot.dozens.top2Dozens.includes(actualDozen)) {
    dozenResult = 'HIT';
  } else {
    dozenResult = 'MISS';
  }

  // 2. Columns Evaluation
  let columnResult: 'HIT' | 'MISS' | 'NOT_EVALUATED' = 'MISS';
  if (spinNumber === '0' || spinNumber === '00') {
    columnResult = 'MISS';
  } else if (actualColumn && categorySnapshot.columns.top2Columns.includes(actualColumn)) {
    columnResult = 'HIT';
  } else {
    columnResult = 'MISS';
  }

  // 3. Red / Black Evaluation
  let redBlackResult: 'HIT' | 'MISS' | 'ZERO_OUTCOME' | 'NOT_EVALUATED' = 'MISS';
  if (spinNumber === '0' || spinNumber === '00') {
    redBlackResult = 'ZERO_OUTCOME';
  } else if (categorySnapshot.redBlack.isTie) {
    redBlackResult = 'NOT_EVALUATED';
  } else {
    const winningColor = actualColor.toUpperCase() as ColorChoice;
    if (winningColor === categorySnapshot.redBlack.primary) {
      redBlackResult = 'HIT';
    } else {
      redBlackResult = 'MISS';
    }
  }

  return {
    dozenResult,
    columnResult,
    redBlackResult,
    actualNumber: spinNumber,
    actualDozen,
    actualColumn,
    actualColor,
  };
}

/**
 * Computes category performance summary stats from evaluation records.
 */
export function computeCategoryPerformanceStats(
  categoryEvaluations: CategoryEvaluationData[]
): CategoryPerformanceStats {
  let dozenHits = 0;
  let dozenMisses = 0;
  let dozenCurrentStreak = 0;
  let dozenLongestStreak = 0;

  let colHits = 0;
  let colMisses = 0;
  let colCurrentStreak = 0;
  let colLongestStreak = 0;

  let rbHits = 0;
  let rbMisses = 0;
  let rbZeroOutcomes = 0;
  let rbCurrentStreak = 0;
  let rbLongestStreak = 0;

  categoryEvaluations.forEach((evalData) => {
    // Dozen
    if (evalData.dozenResult === 'HIT') {
      dozenHits++;
      dozenCurrentStreak++;
      dozenLongestStreak = Math.max(dozenLongestStreak, dozenCurrentStreak);
    } else if (evalData.dozenResult === 'MISS') {
      dozenMisses++;
      dozenCurrentStreak = 0;
    }

    // Column
    if (evalData.columnResult === 'HIT') {
      colHits++;
      colCurrentStreak++;
      colLongestStreak = Math.max(colLongestStreak, colCurrentStreak);
    } else if (evalData.columnResult === 'MISS') {
      colMisses++;
      colCurrentStreak = 0;
    }

    // Red / Black
    if (evalData.redBlackResult === 'HIT') {
      rbHits++;
      rbCurrentStreak++;
      rbLongestStreak = Math.max(rbLongestStreak, rbCurrentStreak);
    } else if (evalData.redBlackResult === 'MISS') {
      rbMisses++;
      rbCurrentStreak = 0;
    } else if (evalData.redBlackResult === 'ZERO_OUTCOME') {
      rbZeroOutcomes++;
      // Zero outcome does not increment or reset Red/Black streak
    }
  });

  const dozenEvaluated = dozenHits + dozenMisses;
  const colEvaluated = colHits + colMisses;
  const rbEvaluatedNonZero = rbHits + rbMisses;

  return {
    dozens: {
      hits: dozenHits,
      misses: dozenMisses,
      evaluatedSpins: dozenEvaluated,
      currentStreak: dozenCurrentStreak,
      longestStreak: dozenLongestStreak,
      hitRatePercentage: dozenEvaluated > 0 ? (dozenHits / dozenEvaluated) * 100 : 0,
    },
    columns: {
      hits: colHits,
      misses: colMisses,
      evaluatedSpins: colEvaluated,
      currentStreak: colCurrentStreak,
      longestStreak: colLongestStreak,
      hitRatePercentage: colEvaluated > 0 ? (colHits / colEvaluated) * 100 : 0,
    },
    redBlack: {
      hits: rbHits,
      misses: rbMisses,
      zeroOutcomes: rbZeroOutcomes,
      evaluatedNonZeroSpins: rbEvaluatedNonZero,
      evaluatedSpins: rbEvaluatedNonZero,
      currentStreak: rbCurrentStreak,
      longestStreak: rbLongestStreak,
      hitRatePercentage: rbEvaluatedNonZero > 0 ? (rbHits / rbEvaluatedNonZero) * 100 : 0,
    },
  };
}
