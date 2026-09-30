import { describe, expect, it } from 'vitest';
import { SpinItem } from '../types/roulette';
import {
  calculateEWMAPocketStats,
  calculateRollingWindowPocketStats,
  calculateSectorTransitionStats,
  calculateWheelDistanceJumpStats,
  computeAllCandidateMethods,
  selectByMarkovConditional,
} from '../utils/candidateEngineLab';
import { computeCandidateSnapshot, evaluateSpinAgainstSnapshot, recomputeSessionHistory } from '../utils/candidateTracker';
import { buildTheoryUnion, getTopNByAgreement } from '../utils/theoryUnion';
import { recomputeTheorySessionHistory } from '../utils/theoryTracker';
import { computeRollingForwardPerformance } from '../utils/tracking';

describe('Miss-Streak Diagnostics & Out-Of-Sample Analytics Tests', () => {
  // Generate 20 spins history for initial activation cutoff
  const baseSpins: SpinItem[] = Array.from({ length: 20 }, (_, i) => ({
    id: `spin_base_${i + 1}`,
    sessionId: 'test_miss_streak',
    number: (i % 37).toString(),
    timestamp: Date.now() + i * 1000,
    source: 'manual',
  }));

  it('AI Test Case — 5 Consecutive Top 18 Misses', () => {
    // 1. Initial snapshot generated at spin 20
    const snapshotCutoff20 = computeCandidateSnapshot(
      'test_miss_streak',
      baseSpins,
      'European',
      'top18'
    );
    expect(snapshotCutoff20.targetNumbers.length).toBe(18);

    const allPockets = Array.from({ length: 37 }, (_, i) => i.toString());

    let currentSpins = [...baseSpins];
    let currentSnapshot = snapshotCutoff20;
    let currentStreak = 0;
    let longestStreak = 0;
    let currentMissStreak = 0;
    let longestMissStreak = 0;

    // Simulate 5 consecutive miss spins
    for (let m = 0; m < 5; m++) {
      const nextIndex = currentSpins.length + 1;
      // Dynamically select a pocket that is NOT in currentSnapshot.targetNumbers
      const missNumber = allPockets.find((p) => !currentSnapshot.targetNumbers.includes(p))!;
      expect(currentSnapshot.targetNumbers).not.toContain(missNumber);

      const missSpin: SpinItem = {
        id: `miss_spin_${m + 1}`,
        sessionId: 'test_miss_streak',
        number: missNumber,
        timestamp: Date.now() + nextIndex * 1000,
        source: 'manual',
      };

      // Evaluate against pre-spin snapshot
      const evalRes = evaluateSpinAgainstSnapshot(
        missSpin,
        nextIndex,
        currentSnapshot,
        currentStreak,
        longestStreak,
        0,
        currentMissStreak,
        longestMissStreak
      );

      expect(evalRes.result).toBe('MISS');
      currentStreak = evalRes.currentStreak;
      longestStreak = evalRes.longestStreak;
      currentMissStreak = evalRes.currentMissStreak!;
      longestMissStreak = evalRes.longestMissStreak!;

      expect(currentStreak).toBe(0);
      expect(currentMissStreak).toBe(m + 1);
      expect(longestMissStreak).toBe(m + 1);

      // Append spin and compute NEW post-spin snapshot for next spin
      currentSpins.push(missSpin);
      currentSnapshot = computeCandidateSnapshot(
        'test_miss_streak',
        currentSpins,
        'European',
        'top18',
        currentSnapshot
      );

      // Verify Top 18 count remains strictly 18 distinct numbers
      expect(currentSnapshot.targetNumbers.length).toBe(18);
      expect(new Set(currentSnapshot.targetNumbers).size).toBe(18);
    }

    expect(currentMissStreak).toBe(5);
    expect(longestMissStreak).toBe(5);
  });

  it('AJ Test Case — HIT After Miss Streak (Current Miss Streak 5 -> 0, Longest Remains 5)', () => {
    // 1. Initial snapshot generated at spin 20
    const snapshotCutoff20 = computeCandidateSnapshot(
      'test_miss_streak_hit',
      baseSpins,
      'European',
      'top18'
    );
    const allPockets = Array.from({ length: 37 }, (_, i) => i.toString());

    let currentSpins = [...baseSpins];
    let currentSnapshot = snapshotCutoff20;
    let currentStreak = 0;
    let longestStreak = 0;
    let currentMissStreak = 0;
    let longestMissStreak = 0;

    // Simulate 5 misses
    for (let m = 0; m < 5; m++) {
      const nextIndex = currentSpins.length + 1;
      const missNumber = allPockets.find((p) => !currentSnapshot.targetNumbers.includes(p))!;

      const missSpin: SpinItem = {
        id: `miss_spin_${m + 1}`,
        sessionId: 'test_miss_streak_hit',
        number: missNumber,
        timestamp: Date.now() + nextIndex * 1000,
        source: 'manual',
      };

      const evalRes = evaluateSpinAgainstSnapshot(
        missSpin,
        nextIndex,
        currentSnapshot,
        currentStreak,
        longestStreak,
        0,
        currentMissStreak,
        longestMissStreak
      );

      currentStreak = evalRes.currentStreak;
      longestStreak = evalRes.longestStreak;
      currentMissStreak = evalRes.currentMissStreak!;
      longestMissStreak = evalRes.longestMissStreak!;

      currentSpins.push(missSpin);
      currentSnapshot = computeCandidateSnapshot(
        'test_miss_streak_hit',
        currentSpins,
        'European',
        'top18',
        currentSnapshot
      );
    }

    expect(currentMissStreak).toBe(5);
    expect(longestMissStreak).toBe(5);

    // 2. Spin 6: actual number IS in currentSnapshot.targetNumbers (HIT)
    const hitNumber = currentSnapshot.targetNumbers[0];
    const hitSpinIndex = currentSpins.length + 1;
    const hitSpin: SpinItem = {
      id: `hit_spin_6`,
      sessionId: 'test_miss_streak_hit',
      number: hitNumber,
      timestamp: Date.now() + hitSpinIndex * 1000,
      source: 'manual',
    };

    const evalHitRes = evaluateSpinAgainstSnapshot(
      hitSpin,
      hitSpinIndex,
      currentSnapshot,
      currentStreak,
      longestStreak,
      0,
      currentMissStreak,
      longestMissStreak
    );

    expect(evalHitRes.result).toBe('HIT');
    expect(evalHitRes.currentStreak).toBe(1);
    expect(evalHitRes.currentMissStreak).toBe(0);
    expect(evalHitRes.longestMissStreak).toBe(5); // Longest miss streak preserved at 5!
  });

  it('AK Test Case — Advanced Analytical Methods Verification', () => {
    const spins = Array.from({ length: 40 }, (_, i) => ((i * 3 + 1) % 37).toString());

    // 1. Rolling window stats
    const rollingStats = calculateRollingWindowPocketStats(spins, 'European');
    expect(Object.keys(rollingStats).length).toBe(37);
    const p0 = rollingStats['0'];
    expect(p0).toHaveProperty('count10');
    expect(p0).toHaveProperty('rate10');
    expect(p0).toHaveProperty('rateChange');
    expect(['Rising', 'Stable', 'Falling']).toContain(p0.direction);

    // 2. EWMA decay stats
    const ewmaStats = calculateEWMAPocketStats(spins, 'European', 0.1);
    expect(Object.keys(ewmaStats).length).toBe(37);
    expect(ewmaStats['0']).toHaveProperty('rawScore');
    expect(ewmaStats['0']).toHaveProperty('normalizedScore');

    // 3. Wheel distance jump stats
    const wheelDistStats = calculateWheelDistanceJumpStats(spins, 'European');
    expect(wheelDistStats.sampleSize).toBe(39);
    expect(Object.keys(wheelDistStats.clockwiseDistances).length).toBe(37);

    // 4. Sector transition stats
    const secTransStats = calculateSectorTransitionStats(spins, 'European');
    expect(secTransStats.sampleSize).toBe(39);
    expect(secTransStats.smoothedMatrix[0][1]).toBeGreaterThan(0);

    // 5. Markov conditional abstain on rare number
    const rareSpins = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
    const markovRes = selectByMarkovConditional(rareSpins, 'European', 10);
    expect(markovRes.length).toBe(0); // Abstains
  });

  it('AL Test Case — Forward Performance Rolling Windows & Small Sample Handling', () => {
    // Recompute session history for 25 spins (15 evaluated spins after 10 cutoff)
    const spins: SpinItem[] = Array.from({ length: 25 }, (_, i) => ({
      id: `spin_${i + 1}`,
      sessionId: 'test_forward_window',
      number: (i % 37).toString(),
      timestamp: Date.now() + i * 1000,
      source: 'manual',
    }));

    const recomputed = recomputeSessionHistory(
      'test_forward_window',
      spins,
      'European',
      'top18',
      true,
      10
    );

    expect(recomputed.evaluations.length).toBe(15);

    // Request Last 20 rolling forward performance
    const perfLast20 = computeRollingForwardPerformance(recomputed.evaluations, 'European', 20, 18);
    expect(perfLast20.evaluatedCount).toBe(15); // Actual 15 evaluated, no fake 20-spin backfill
    expect(perfLast20.sampleSizeLabel).toBe('VERY SMALL SAMPLE');
    expect(perfLast20.coverageBaseline).toBeCloseTo(48.65, 1);
  });
});
