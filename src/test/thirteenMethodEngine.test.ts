import { describe, expect, it } from 'vitest';
import {
  CandidateSnapshotRecord,
  calculateHotColdTrendStats,
  computeAllCandidateMethods,
  selectByBayesianSmoothing,
  selectByEWMA,
  selectByFrequency,
  selectByHotColdTrend,
  selectByMarkovConditional,
  selectByOppositePocket,
  selectByRecency,
  selectByRollingWindow,
  selectBySector,
  selectBySectorTransition,
  selectByTransition,
  selectByWheelDistance,
  selectByWheelNeighbour,
} from '../utils/candidateEngineLab';
import {
  ANALYTICAL_METHOD_ORDER,
  METHOD_FAMILIES,
  applyUnionFilter,
  buildTheoryUnion,
  extractFilterNumbers,
  getTopNByAgreement,
} from '../utils/theoryUnion';
import { computeCandidateSnapshot, recomputeSessionHistory } from '../utils/candidateTracker';
import { SpinItem } from '../types/roulette';

describe('13-Method Analytical Prediction Engine (thirteenMethodEngine.test.ts)', () => {

  const sampleSpins: SpinItem[] = Array.from({ length: 30 }, (_, i) => ({
    id: `spin_${i + 1}`,
    sessionId: 'test_session',
    number: ( (i * 7 + 1) % 37 ).toString(),
    timestamp: Date.now() + i * 1000,
    source: 'manual',
  }));

  const spinStrings = sampleSpins.map((s) => s.number);

  it('1. All 13 analytical methods are defined and present in ANALYTICAL_METHOD_ORDER', () => {
    expect(ANALYTICAL_METHOD_ORDER.length).toBe(13);
    expect(ANALYTICAL_METHOD_ORDER).toContain('frequency');
    expect(ANALYTICAL_METHOD_ORDER).toContain('recency');
    expect(ANALYTICAL_METHOD_ORDER).toContain('transition');
    expect(ANALYTICAL_METHOD_ORDER).toContain('wheel_neighbour');
    expect(ANALYTICAL_METHOD_ORDER).toContain('opposite_pocket');
    expect(ANALYTICAL_METHOD_ORDER).toContain('sector');
    expect(ANALYTICAL_METHOD_ORDER).toContain('bayesian');
    expect(ANALYTICAL_METHOD_ORDER).toContain('hot_cold');
    expect(ANALYTICAL_METHOD_ORDER).toContain('rolling_window');
    expect(ANALYTICAL_METHOD_ORDER).toContain('ewma');
    expect(ANALYTICAL_METHOD_ORDER).toContain('wheel_distance');
    expect(ANALYTICAL_METHOD_ORDER).toContain('sector_transition');
    expect(ANALYTICAL_METHOD_ORDER).toContain('markov');
  });

  it('2. Tests minimum history requirements (<10 spins -> insufficient data)', () => {
    const shortSpins = spinStrings.slice(0, 5);
    const allMethods = computeAllCandidateMethods(shortSpins.map((n) => ({ number: n })), 'European');

    ANALYTICAL_METHOD_ORDER.forEach((mId) => {
      expect(allMethods[mId].isSufficientData).toBe(false);
      expect(allMethods[mId].selectedNumbers.length).toBe(0);
    });
  });

  it('3. CORE Family: Frequency, Recency, Transition, Neighbour, Opposite, Sector, Bayesian', () => {
    expect(selectByFrequency(spinStrings, 'European', 10).length).toBe(18);
    expect(selectByRecency(spinStrings, 'European', 10).length).toBe(18);
    expect(selectByTransition(spinStrings, 'European', 10).length).toBe(18);
    expect(selectByWheelNeighbour(spinStrings, 'European', 10, 8).length).toBe(18);
    expect(selectByOppositePocket(spinStrings, 'European', 10).length).toBe(18);
    expect(selectBySector(spinStrings, 'European', 10).length).toBe(18);
    expect(selectByBayesianSmoothing(spinStrings, 'European', 10).length).toBe(18);
  });

  it('4. TREND Family: Hot/Cold, Rolling Window, EWMA', () => {
    expect(selectByHotColdTrend(spinStrings, 'European', 10).length).toBe(18);
    expect(selectByRollingWindow(spinStrings, 'European', 10).length).toBe(18);
    expect(selectByEWMA(spinStrings, 'European', 10, 0.1).length).toBe(18);

    const trendStats = calculateHotColdTrendStats(spinStrings, 'European');
    expect(Object.keys(trendStats).length).toBe(37);
    const pocket0 = trendStats['0'];
    expect(['HOT', 'WARMING', 'NEUTRAL', 'COOLING', 'COLD']).toContain(pocket0.status);
  });

  it('5. PHYSICAL Family: Wheel Distance, Sector Transition', () => {
    expect(selectByWheelDistance(spinStrings, 'European', 10).length).toBe(18);
    expect(selectBySectorTransition(spinStrings, 'European', 10).length).toBe(18);
  });

  it('6. CONDITIONAL Family: Markov Conditional abstains if conditional transitions insufficient', () => {
    // Spins where last spin has < 2 historical occurrences
    const rareSpins = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
    const markovRes = selectByMarkovConditional(rareSpins, 'European', 10);
    expect(markovRes.length).toBe(0); // Abstains without manufacturing fake candidates
  });

  it('7. Family-Normalized Aggregation and Deterministic Ranking', () => {
    const allMethods = computeAllCandidateMethods(sampleSpins, 'European');
    const union = buildTheoryUnion(allMethods, 'European');

    expect(union.applicableTheoryCount).toBeGreaterThan(0);
    expect(union.allUnionPockets.length).toBeGreaterThan(0);

    const firstEntry = union.allUnionPockets[0];
    expect(firstEntry).toHaveProperty('familyAdjustedScore');
    expect(firstEntry).toHaveProperty('familyScores');
    expect(firstEntry.familyScores).toHaveProperty('core');
    expect(firstEntry.familyScores).toHaveProperty('trend');
    expect(firstEntry.familyScores).toHaveProperty('physical');
  });

  it('8. Fixed Top 18 Shortlist is exactly 18 distinct pockets', () => {
    const allMethods = computeAllCandidateMethods(sampleSpins, 'European');
    const union = buildTheoryUnion(allMethods, 'European');
    const top18 = getTopNByAgreement(union.allUnionPockets, 18);

    expect(top18.length).toBe(18);
    const uniqueSet = new Set(top18.map((p) => p.number));
    expect(uniqueSet.size).toBe(18);
  });

  it('9. Dynamic Agreement Filters (all, min2, min4, all_applicable, top18)', () => {
    const allMethods = computeAllCandidateMethods(sampleSpins, 'European');
    const union = buildTheoryUnion(allMethods, 'European');

    const filters = extractFilterNumbers(union.allUnionPockets, union.applicableTheoryCount);
    expect(filters.top18.length).toBe(18);
    expect(filters.all.length).toBeGreaterThanOrEqual(filters.min2.length);
    expect(filters.min2.length).toBeGreaterThanOrEqual(filters.min4.length);
  });

  it('10. Pre-spin snapshot includes categorySnapshot and filterNumbers for 13 methods', () => {
    const snapshot = computeCandidateSnapshot('test_session', sampleSpins, 'European', 'top18');

    expect(snapshot.targetNumbers.length).toBe(18);
    expect(snapshot.categorySnapshot).not.toBeNull();
    expect(snapshot.categorySnapshot?.dozens.top2Dozens.length).toBe(2);
    expect(snapshot.categorySnapshot?.columns.top2Columns.length).toBe(2);
  });

  it('11. Every new spin triggers automatic recalculation in Auto Mode', () => {
    const recomputed = recomputeSessionHistory(
      'test_session',
      sampleSpins,
      'European',
      'top18',
      true,
      10
    );

    // Initial snapshot at activation (1) + 20 evaluated spins = 21 snapshots
    expect(recomputed.snapshots.length).toBe(21);
    expect(recomputed.evaluations.length).toBe(20);
    expect(recomputed.performanceStats.totalEvaluatedSpins).toBe(20);
  });
});
