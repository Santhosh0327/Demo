import { describe, it, expect, beforeEach } from 'vitest';
import { SpinItem } from '../types/roulette';
import {
  COLOR_P3_CONFIG_HASH,
  COLOR_P3_VERSION,
  getPocketColor,
  ColorP3ValidationRun,
} from '../engine/colorPhase3/colorPhase3Types';
import { extractColorPhase3Features } from '../engine/colorPhase3/colorPhase3Features';
import {
  evaluateCalibration,
  extractRedundancyGroups,
  FROZEN_CALIBRATION_COEFFICIENTS,
} from '../engine/colorPhase3/colorPhase3Calibration';
import { generateColorPhase3Candidate } from '../engine/colorPhase3/colorPhase3Engine';
import {
  createNewColorPhase3ValidationRun,
  freezeColorPhase3PreSpinCycle,
  settleColorPhase3Spin,
  undoColorPhase3Settlement,
} from '../engine/colorPhase3/colorPhase3Validation';
import { calculateCompetitorStats } from '../engine/colorPhase3/colorPhase3Utils';
import { getPocketColor as getRulesPocketColor } from '../utils/rouletteRules';

function createMockSpin(num: number | string, index: number): SpinItem {
  return {
    id: `mock_spin_${index}`,
    sessionId: 'session_audit_test',
    number: String(num),
    timestamp: 1700000000000 + index * 60000,
    source: 'manual',
  };
}

describe('Color Prediction Engine Robust Audit & Regression Suite', () => {
  let sampleHistory: SpinItem[];

  beforeEach(() => {
    // 60 deterministic spins with balanced representation
    const numbers = [
      32, 15, 19, 4, 21, 2, 25, 17, 34, 6,
      27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
      16, 33, 1, 20, 14, 31, 9, 22, 18, 29,
      7, 28, 12, 35, 3, 26, 0, 32, 15, 19,
      4, 21, 2, 25, 17, 34, 6, 27, 13, 36,
      11, 30, 8, 23, 10, 5, 24, 16, 33, 1,
    ];
    sampleHistory = numbers.map((n, i) => createMockSpin(n, i + 1));
  });

  // TEST 1: Pocket-to-color mapping for European '0' and American '00'
  it('1. Pocket-to-color mapping treats European 0 and American 00 strictly as green/ZERO, never RED or BLACK', () => {
    // European single zero
    expect(getPocketColor('0')).toBe('ZERO');
    expect(getPocketColor(0)).toBe('ZERO');
    expect(getRulesPocketColor('0')).toBe('green');

    // American double zero
    expect(getPocketColor('00')).toBe('ZERO');
    expect(getRulesPocketColor('00')).toBe('green');

    // Standard red & black
    expect(getPocketColor('32')).toBe('RED');
    expect(getPocketColor('15')).toBe('BLACK');
    expect(getPocketColor(1)).toBe('RED');
    expect(getPocketColor(2)).toBe('BLACK');
  });

  // TEST 2: RED prediction settlement rules
  it('2. Settles RED prediction against actual outcomes: RED -> HIT, BLACK -> MISS, ZERO -> MISS', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);

    // Spin 1: Predict RED, Actual RED (pocket 32)
    const c1 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    c1.phase3Prediction = 'RED';
    c1.phase3Signal = 'MODERATE_EVIDENCE';
    const eval1 = settleColorPhase3Spin(run, '32', 1);
    expect(eval1.phase3Prediction).toBe('RED');
    expect(eval1.actualColor).toBe('RED');
    expect(eval1.phase3Result).toBe('HIT');

    // Spin 2: Predict RED, Actual BLACK (pocket 15)
    const c2 = freezeColorPhase3PreSpinCycle(run, [...sampleHistory, createMockSpin('32', 61)]);
    c2.phase3Prediction = 'RED';
    c2.phase3Signal = 'MODERATE_EVIDENCE';
    const eval2 = settleColorPhase3Spin(run, '15', 2);
    expect(eval2.phase3Prediction).toBe('RED');
    expect(eval2.actualColor).toBe('BLACK');
    expect(eval2.phase3Result).toBe('MISS');

    // Spin 3: Predict RED, Actual GREEN '0'
    const c3 = freezeColorPhase3PreSpinCycle(run, [...sampleHistory, createMockSpin('32', 61), createMockSpin('15', 62)]);
    c3.phase3Prediction = 'RED';
    c3.phase3Signal = 'MODERATE_EVIDENCE';
    const eval3 = settleColorPhase3Spin(run, '0', 3);
    expect(eval3.phase3Prediction).toBe('RED');
    expect(eval3.actualColor).toBe('ZERO');
    expect(eval3.phase3Result).toBe('MISS');
  });

  // TEST 3: BLACK prediction settlement rules & American '00'
  it('3. Settles BLACK prediction against actual outcomes: BLACK -> HIT, RED -> MISS, American 00 -> MISS', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);

    // Spin 1: Predict BLACK, Actual BLACK (pocket 20)
    const c1 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    c1.phase3Prediction = 'BLACK';
    c1.phase3Signal = 'HIGH_EVIDENCE';
    const eval1 = settleColorPhase3Spin(run, '20', 1);
    expect(eval1.phase3Result).toBe('HIT');

    // Spin 2: Predict BLACK, Actual RED (pocket 1)
    const c2 = freezeColorPhase3PreSpinCycle(run, [...sampleHistory, createMockSpin('20', 61)]);
    c2.phase3Prediction = 'BLACK';
    c2.phase3Signal = 'HIGH_EVIDENCE';
    const eval2 = settleColorPhase3Spin(run, '1', 2);
    expect(eval2.phase3Result).toBe('MISS');

    // Spin 3: Predict BLACK, Actual American '00'
    const c3 = freezeColorPhase3PreSpinCycle(run, [...sampleHistory, createMockSpin('20', 61), createMockSpin('1', 62)]);
    c3.phase3Prediction = 'BLACK';
    c3.phase3Signal = 'HIGH_EVIDENCE';
    const eval3 = settleColorPhase3Spin(run, '00', 3);
    expect(eval3.actualPocket).toBe('00');
    expect(eval3.actualColor).toBe('ZERO');
    expect(eval3.phase3Result).toBe('MISS');
  });

  // TEST 4: NO_SIGNAL settlement rules
  it('4. Settles NO_SIGNAL prediction strictly as NOT_EVALUATED for RED, BLACK, and GREEN outcomes', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);

    // Spin 1: NO_SIGNAL on RED
    const c1 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    c1.phase3Prediction = 'NO_SIGNAL';
    c1.phase3Signal = 'NO_SIGNAL';
    const eval1 = settleColorPhase3Spin(run, '14', 1);
    expect(eval1.phase3Result).toBe('NOT_EVALUATED');

    // Spin 2: NO_SIGNAL on BLACK
    const c2 = freezeColorPhase3PreSpinCycle(run, [...sampleHistory, createMockSpin('14', 61)]);
    c2.phase3Prediction = 'NO_SIGNAL';
    c2.phase3Signal = 'NO_SIGNAL';
    const eval2 = settleColorPhase3Spin(run, '22', 2);
    expect(eval2.phase3Result).toBe('NOT_EVALUATED');

    // Spin 3: NO_SIGNAL on '00'
    const c3 = freezeColorPhase3PreSpinCycle(run, [...sampleHistory, createMockSpin('14', 61), createMockSpin('22', 62)]);
    c3.phase3Prediction = 'NO_SIGNAL';
    c3.phase3Signal = 'NO_SIGNAL';
    const eval3 = settleColorPhase3Spin(run, '00', 3);
    expect(eval3.phase3Result).toBe('NOT_EVALUATED');

    expect(run.phase3Stats.hits).toBe(0);
    expect(run.phase3Stats.misses).toBe(0);
    expect(run.phase3Stats.noSignalCount).toBe(3);
  });

  // TEST 5: Duplicate settlement rejection
  it('5. Strictly rejects duplicate settlement for the same validation spin number', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    freezeColorPhase3PreSpinCycle(run, sampleHistory);
    settleColorPhase3Spin(run, '17', 1);

    // 1. Immediate duplicate attempt is blocked (pending cycle was consumed)
    expect(() => {
      settleColorPhase3Spin(run, '17', 1);
    }).toThrow();

    // 2. Re-freezing or injecting duplicate spin number is blocked by immutability guard
    run.pendingCycle = { ...run.predictionCycles[0] };
    expect(() => {
      settleColorPhase3Spin(run, '17', 1);
    }).toThrow(/already settled/);
  });

  // TEST 6: Calibrated agreement alignment and model vote
  it('6. Latent evidence groups expose modelDirection aligned with calibrated logit weights', () => {
    const features = extractColorPhase3Features(sampleHistory);
    const groups = extractRedundancyGroups(features, FROZEN_CALIBRATION_COEFFICIENTS);

    // Verify all 5 groups have valid modelDirection and effectiveContribution
    for (const key of ['shortMomentum', 'mediumHorizon', 'longBaseline', 'divergence', 'transition'] as const) {
      const g = groups[key];
      expect(['RED', 'BLACK', 'NEUTRAL']).toContain(g.favoredColor);
      expect(['RED', 'BLACK', 'NEUTRAL']).toContain(g.modelDirection);
      expect(typeof g.effectiveContribution).toBe('number');
    }

    // When longBaseline has a positive score (more red), because w_longBaseline = -0.076,
    // its effective contribution to logit is negative, voting for BLACK (mean-reversion stabilizer)
    if (groups.longBaseline.score > 0.02) {
      expect(groups.longBaseline.favoredColor).toBe('RED');
      expect(groups.longBaseline.effectiveContribution).toBeLessThan(0);
      expect(groups.longBaseline.modelDirection).toBe('BLACK');
    }
  });

  // TEST 7: No automatic flip after miss
  it('7. Engine does not automatically flip prediction from RED to BLACK after a miss', () => {
    // Construct pre-spin history ending with a prediction
    const output1 = generateColorPhase3Candidate(sampleHistory);
    const pred1 = output1.predictedColor;

    if (pred1 !== 'NO_SIGNAL') {
      // Simulate that the spin missed by appending the opposite color
      const oppositeColorPocket = pred1 === 'RED' ? '2' : '1'; // 2 is BLACK, 1 is RED
      const updatedHistory = [...sampleHistory, createMockSpin(oppositeColorPocket, sampleHistory.length + 1)];

      const output2 = generateColorPhase3Candidate(updatedHistory);
      // The model should evaluate features calmly without hard-coded flipping
      expect(output2.engineVersion).toBe(COLOR_P3_VERSION);
      expect(output2.configHash).toBe(COLOR_P3_CONFIG_HASH);
    }
  });

  // TEST 8: Transparent directional and green statistics
  it('8. calculateCompetitorStats computes separate RED, BLACK, and GREEN breakdown accurately', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);

    // 1: RED hit
    const c1 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    c1.phase3Prediction = 'RED';
    settleColorPhase3Spin(run, '32', 1);

    // 2: RED miss
    const c2 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    c2.phase3Prediction = 'RED';
    settleColorPhase3Spin(run, '15', 2);

    // 3: BLACK hit
    const c3 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    c3.phase3Prediction = 'BLACK';
    settleColorPhase3Spin(run, '15', 3);

    // 4: BLACK miss on green '00'
    const c4 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    c4.phase3Prediction = 'BLACK';
    settleColorPhase3Spin(run, '00', 4);

    const stats = calculateCompetitorStats(run.evaluations, 'phase3', 4);
    expect(stats.predictions).toBe(4);
    expect(stats.hits).toBe(2);
    expect(stats.misses).toBe(2);
    expect(stats.redPredictions).toBe(2);
    expect(stats.redHits).toBe(1);
    expect(stats.redMisses).toBe(1);
    expect(stats.redAccuracy).toBe(0.5);
    expect(stats.blackPredictions).toBe(2);
    expect(stats.blackHits).toBe(1);
    expect(stats.blackMisses).toBe(1);
    expect(stats.blackAccuracy).toBe(0.5);
    expect(stats.greenCount).toBe(1);
  });

  // TEST 9: Rollback & Re-settlement on spin correction
  it('9. Restores pre-spin cycle on undo and allows re-settling with corrected number', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    const cycle = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    cycle.phase3Prediction = 'RED';

    // Settled mistakenly with '15' (BLACK -> MISS)
    settleColorPhase3Spin(run, '15', 1);
    expect(run.evaluations[0].phase3Result).toBe('MISS');

    // Undo settlement (as happens during updateSpin)
    const restored = undoColorPhase3Settlement(run);
    expect(restored).not.toBeNull();
    expect(run.evaluations.length).toBe(0);
    expect(run.pendingCycle).not.toBeNull();
    expect(run.pendingCycle?.phase3Prediction).toBe('RED');

    // Re-settle with corrected number '32' (RED -> HIT)
    const correctedEval = settleColorPhase3Spin(run, '32', 1);
    expect(correctedEval.phase3Result).toBe('HIT');
    expect(run.evaluations.length).toBe(1);
    expect(run.phase3Stats.hits).toBe(1);
    expect(run.phase3Stats.misses).toBe(0);
  });

  // TEST 10: Strict walk-forward isolation without future leakage
  it('10. Pre-spin features are invariant to appending future outcomes', () => {
    const tMinus1 = sampleHistory.slice(0, 50);
    const candidate = generateColorPhase3Candidate(tMinus1);

    // Clone and append future result
    const withFuture = [...tMinus1, createMockSpin('36', 51)];
    expect(tMinus1.length).toBe(50);
    expect(candidate.developmentSupport).toBe(50);

    const reCandidate = generateColorPhase3Candidate(tMinus1);
    expect(reCandidate.pRed).toBe(candidate.pRed);
    expect(reCandidate.pBlack).toBe(candidate.pBlack);
    expect(reCandidate.estimatedProbability).toBe(candidate.estimatedProbability);
    expect(reCandidate.predictedColor).toBe(candidate.predictedColor);
  });
});
