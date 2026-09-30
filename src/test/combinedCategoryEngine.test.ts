import { describe, expect, it } from 'vitest';
import {
  computeTheoryCategorySupport,
  computeCombinedCategoryPrediction,
  evaluateCategoryPrediction,
  computeCategoryPerformanceStats,
  CategorySnapshotData,
} from '../utils/combinedCategoryEngine';
import { CandidateMethodId, CandidateSnapshotRecord } from '../utils/candidateEngineLab';
import { getColumn, getDozen, getPocketColor } from '../utils/rouletteRules';

describe('Combined Category Prediction Engine (combinedCategoryEngine.ts)', () => {
  it('1. Correct Dozen, Column, and Red/Black pocket mapping', () => {
    // Dozens
    expect(getDozen('1')).toBe('1st');
    expect(getDozen('12')).toBe('1st');
    expect(getDozen('13')).toBe('2nd');
    expect(getDozen('24')).toBe('2nd');
    expect(getDozen('25')).toBe('3rd');
    expect(getDozen('36')).toBe('3rd');
    expect(getDozen('0')).toBeNull();
    expect(getDozen('00')).toBeNull();

    // Columns
    expect(getColumn('1')).toBe('1st');
    expect(getColumn('4')).toBe('1st');
    expect(getColumn('2')).toBe('2nd');
    expect(getColumn('5')).toBe('2nd');
    expect(getColumn('3')).toBe('3rd');
    expect(getColumn('6')).toBe('3rd');
    expect(getColumn('0')).toBeNull();
    expect(getColumn('00')).toBeNull();

    // Red / Black / Green
    expect(getPocketColor('1')).toBe('red');
    expect(getPocketColor('2')).toBe('black');
    expect(getPocketColor('0')).toBe('green');
    expect(getPocketColor('00')).toBe('green');
  });

  it('2. Normalizes theory contributions so candidate count variations do not dominate', () => {
    // candidate set with 7 in 1st dozen, 6 in 2nd dozen, 5 in 3rd dozen
    const set1 = ['1', '2', '3', '4', '5', '6', '7', '13', '14', '15', '16', '17', '18', '25', '26', '27', '28', '29'];
    const sup1 = computeTheoryCategorySupport(set1);

    expect(sup1.dozens.d1).toBe(7);
    expect(sup1.dozens.d2).toBe(6);
    expect(sup1.dozens.d3).toBe(5);
    expect(sup1.dozens.normD1).toBeCloseTo(7 / 18);
    expect(sup1.dozens.normD2).toBeCloseTo(6 / 18);
    expect(sup1.dozens.normD3).toBeCloseTo(5 / 18);
    expect(sup1.dozens.dozenVote).toBe('1st');
  });

  it('3. Dynamic applicable-theory denominator & Top 2 Selection', () => {
    const mockSnap = (selectedNumbers: string[], isSufficient: boolean = true): CandidateSnapshotRecord => ({
      id: 'mock_snap',
      timestamp: Date.now(),
      method: 'frequency',
      parameters: { method: 'frequency', minSpinsRequired: 10, historyCutoff: 100, wheelType: 'European' },
      sourceSessionId: 's1',
      historyCutoff: 50,
      selectedNumbers,
      isSufficientData: isSufficient,
      modelVersion: '1.0.0',
      disclaimer: '',
    });

    // 5 applicable theories supporting 2nd dozen heavily
    const setSecondDozen = ['13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '1', '2', '3', '4', '25', '26'];
    const setFirstDozen = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '25', '26'];

    const allMethods: Partial<Record<CandidateMethodId, CandidateSnapshotRecord>> = {
      frequency: mockSnap(setSecondDozen, true),
      recency: mockSnap(setSecondDozen, true),
      transition: mockSnap(setFirstDozen, true),
      wheel_neighbour: mockSnap(setSecondDozen, true),
      opposite_pocket: mockSnap(setFirstDozen, true),
      sector: mockSnap([], false), // Insufficient
      bayesian: mockSnap([], false), // Insufficient
      weighted_ensemble: mockSnap([], false), // Insufficient
    };

    const combined = computeCombinedCategoryPrediction(allMethods as any, 'European');

    expect(combined).not.toBeNull();
    expect(combined?.applicableTheoryCount).toBe(5);
    expect(combined?.dozens.top2Dozens.length).toBe(2);
    expect(combined?.dozens.top2Dozens[0]).toBe('2nd');
    expect(combined?.dozens.notSelected).toBe('3rd');
  });

  it('4. Tied Red / Black Output without forced prediction', () => {
    const mockSnap = (selectedNumbers: string[]): CandidateSnapshotRecord => ({
      id: 'mock_snap',
      timestamp: Date.now(),
      method: 'frequency',
      parameters: { method: 'frequency', minSpinsRequired: 10, historyCutoff: 100, wheelType: 'European' },
      sourceSessionId: 's1',
      historyCutoff: 50,
      selectedNumbers,
      isSufficientData: true,
      modelVersion: '1.0.0',
      disclaimer: '',
    });

    // 9 Red and 9 Black candidate numbers
    const equalSet = ['1', '3', '5', '7', '9', '12', '14', '16', '18', '2', '4', '6', '8', '10', '11', '13', '15', '17'];

    const allMethods = {
      frequency: mockSnap(equalSet),
      recency: mockSnap(equalSet),
      transition: mockSnap(equalSet),
      wheel_neighbour: mockSnap(equalSet),
      opposite_pocket: mockSnap(equalSet),
      sector: mockSnap(equalSet),
      bayesian: mockSnap(equalSet),
      hot_cold: mockSnap(equalSet),
      rolling_window: mockSnap(equalSet),
      ewma: mockSnap(equalSet),
      wheel_distance: mockSnap(equalSet),
      sector_transition: mockSnap(equalSet),
      markov: mockSnap(equalSet),
      weighted_ensemble: mockSnap(equalSet),
    } as Record<CandidateMethodId, CandidateSnapshotRecord>;

    const combined = computeCombinedCategoryPrediction(allMethods, 'European');

    expect(combined?.redBlack.isTie).toBe(true);
    expect(combined?.redBlack.primary).toBe('TIE');
  });

  it('5. Category HIT/MISS and Green Zero outcome rules', () => {
    const makeVotes = <T>(val: T): Record<CandidateMethodId, T> => ({
      frequency: val, recency: val, transition: val, wheel_neighbour: val,
      opposite_pocket: val, sector: val, bayesian: val, hot_cold: val,
      rolling_window: val, ewma: val, wheel_distance: val, sector_transition: val,
      markov: val, weighted_ensemble: val,
    });

    const sampleCategorySnap: CategorySnapshotData = {
      applicableTheoryCount: 13,
      applicableTheoryIds: ['frequency'],
      historyCutoff: 50,
      calculationVersion: '1.0.0-CATEGORY-COMBINED',
      dozens: {
        top2Dozens: ['2nd', '1st'],
        notSelected: '3rd',
        scores: { '1st': 2.0, '2nd': 3.0, '3rd': 1.0 },
        supportCounts: { '1st': 3, '2nd': 4, '3rd': 1 },
        theoryVotes: makeVotes('2nd'),
      },
      columns: {
        top2Columns: ['2nd', '3rd'],
        notSelected: '1st',
        scores: { '1st': 1.0, '2nd': 3.5, '3rd': 2.5 },
        supportCounts: { '1st': 1, '2nd': 5, '3rd': 2 },
        theoryVotes: makeVotes('2nd'),
      },
      redBlack: {
        primary: 'RED',
        isTie: false,
        scores: { RED: 4.5, BLACK: 3.5 },
        supportCounts: { RED: 5, BLACK: 3 },
        theoryVotes: makeVotes('RED'),
      },
    };

    // Spin in 2nd Dozen, 2nd Column, Red (e.g. 14) -> HIT for Dozens, Columns, and Red/Black
    const evalHit = evaluateCategoryPrediction('14', sampleCategorySnap);
    expect(evalHit.dozenResult).toBe('HIT');
    expect(evalHit.columnResult).toBe('HIT');
    expect(evalHit.redBlackResult).toBe('HIT');

    // Spin in 3rd Dozen (not in top 2 dozens), Column 1 (not in top 2 cols), Black (e.g. 28) -> MISS for all
    const evalMiss = evaluateCategoryPrediction('28', sampleCategorySnap);
    expect(evalMiss.dozenResult).toBe('MISS');
    expect(evalMiss.columnResult).toBe('MISS');
    expect(evalMiss.redBlackResult).toBe('MISS');

    // Green Zero ('0') -> MISS for Dozens/Columns, ZERO_OUTCOME for Red/Black
    const evalZero = evaluateCategoryPrediction('0', sampleCategorySnap);
    expect(evalZero.dozenResult).toBe('MISS');
    expect(evalZero.columnResult).toBe('MISS');
    expect(evalZero.redBlackResult).toBe('ZERO_OUTCOME');

    // Green Double Zero ('00') for American -> MISS for Dozens/Columns, ZERO_OUTCOME for Red/Black
    const evalDoubleZero = evaluateCategoryPrediction('00', sampleCategorySnap);
    expect(evalDoubleZero.dozenResult).toBe('MISS');
    expect(evalDoubleZero.columnResult).toBe('MISS');
    expect(evalDoubleZero.redBlackResult).toBe('ZERO_OUTCOME');
  });

  it('6. Category Performance streak & hit rate computation', () => {
    const evals = [
      { dozenResult: 'HIT' as const, columnResult: 'HIT' as const, redBlackResult: 'HIT' as const, actualNumber: '14', actualDozen: '2nd' as const, actualColumn: '2nd' as const, actualColor: 'red' as const },
      { dozenResult: 'HIT' as const, columnResult: 'MISS' as const, redBlackResult: 'MISS' as const, actualNumber: '2', actualDozen: '1st' as const, actualColumn: '2nd' as const, actualColor: 'black' as const },
      { dozenResult: 'MISS' as const, columnResult: 'HIT' as const, redBlackResult: 'ZERO_OUTCOME' as const, actualNumber: '0', actualDozen: null, actualColumn: null, actualColor: 'green' as const },
      { dozenResult: 'HIT' as const, columnResult: 'HIT' as const, redBlackResult: 'HIT' as const, actualNumber: '14', actualDozen: '2nd' as const, actualColumn: '2nd' as const, actualColor: 'red' as const },
    ];

    const stats = computeCategoryPerformanceStats(evals);

    // Dozens: 3 Hits, 1 Miss -> Evaluated 4, Hit Rate 75%
    expect(stats.dozens.hits).toBe(3);
    expect(stats.dozens.misses).toBe(1);
    expect(stats.dozens.evaluatedSpins).toBe(4);
    expect(stats.dozens.hitRatePercentage).toBe(75);

    // Columns: 3 Hits, 1 Miss -> Evaluated 4, Hit Rate 75%
    expect(stats.columns.hits).toBe(3);
    expect(stats.columns.misses).toBe(1);

    // Red/Black: 2 Hits, 1 Miss, 1 Zero Outcome -> Evaluated Non-Zero 3, Zero Outcomes 1, Hit Rate 66.67%
    expect(stats.redBlack.hits).toBe(2);
    expect(stats.redBlack.misses).toBe(1);
    expect(stats.redBlack.zeroOutcomes).toBe(1);
    expect(stats.redBlack.evaluatedNonZeroSpins).toBe(3);
    expect(stats.redBlack.hitRatePercentage).toBeCloseTo((2 / 3) * 100);
  });
});
