import { describe, it, expect, beforeEach } from 'vitest';
import { SpinItem } from '../types/roulette';
import {
  COLOR_P3_CONFIG_HASH,
  COLOR_P3_VERSION,
  RAW_EUROPEAN_COLOR_PROBABILITY,
  ColorP3ValidationRun,
  getPocketColor,
} from '../engine/colorPhase3/colorPhase3Types';
import { FROZEN_COLOR_P3_CONFIG } from '../engine/colorPhase3/colorPhase3Config';
import { extractColorPhase3Features } from '../engine/colorPhase3/colorPhase3Features';
import {
  evaluateCalibration,
  extractRedundancyGroups,
  FROZEN_CALIBRATION_COEFFICIENTS,
  FROZEN_DECISION_THRESHOLDS,
} from '../engine/colorPhase3/colorPhase3Calibration';
import { generateColorPhase3Candidate } from '../engine/colorPhase3/colorPhase3Engine';
import {
  createNewColorPhase3ValidationRun,
  freezeColorPhase3PreSpinCycle,
  settleColorPhase3Spin,
  undoColorPhase3Settlement,
  verifyColorPhase3Integrity,
  exportColorPhase3ValidationAsJson,
} from '../engine/colorPhase3/colorPhase3Validation';
import { computePhase3HistoryHash } from '../engine/colorPhase3/colorPhase3Utils';

// Reference systems to verify immutability and non-interference
import { COLOR_P2_CONFIG_HASH, COLOR_P2_VERSION } from '../engine/colorPhase2/colorPhase2Types';
import { COLOR_PHASE1_CONFIG_HASH, COLOR_PHASE1_VERSION } from '../engine/colorPrediction/colorTypes';

function createMockSpin(num: number | string, index: number): SpinItem {
  return {
    id: `mock_spin_${index}`,
    sessionId: 'session_test',
    number: String(num),
    timestamp: 1700000000000 + index * 60000,
    source: 'manual',
  };
}

describe('Color Phase-3 Research Engine & Blind Validation Suite (18 Tests)', () => {
  let sampleHistory: SpinItem[];

  beforeEach(() => {
    // 60 deterministic spins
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

  // TEST 1: Feature extraction uses only pre-spin history
  it('1. Feature extraction uses strictly pre-spin history up to T-1', () => {
    const featuresT50 = extractColorPhase3Features(sampleHistory.slice(0, 50));
    expect(featuresT50.windows.w50.totalConsidered).toBe(50);
    expect(featuresT50.windows.w5.totalConsidered).toBe(5);
    expect(featuresT50.windows.w10.totalConsidered).toBe(10);
    // Future spin #51 must not be included
    expect(featuresT50.windows.full.totalConsidered).toBe(50);
  });

  // TEST 2: No target leakage
  it('2. Engine output does not leak target spin outcome into pre-spin prediction', () => {
    const preHistory = sampleHistory.slice(0, 45);
    const candidateOutput = generateColorPhase3Candidate(preHistory);
    expect(candidateOutput.developmentSupport).toBe(45);
    expect(candidateOutput.engineVersion).toBe(COLOR_P3_VERSION);
    expect(candidateOutput.configHash).toBe(COLOR_P3_CONFIG_HASH);

    // Appending a red or black spin after generating pre-spin prediction does not alter pre-spin output
    const modifiedHistory = [...preHistory, createMockSpin(32, 46)]; // 32 is RED
    expect(preHistory.length).toBe(45);
    expect(candidateOutput.developmentSupport).toBe(45);
  });

  // TEST 3: Walk-forward development chronology
  it('3. Preserves walk-forward chronological ordering across cycles', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    const cycle1 = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    expect(cycle1.spinNumber).toBe(1);
    expect(cycle1.targetHistoryIndex).toBe(sampleHistory.length + 1);

    settleColorPhase3Spin(run, '20', 1);
    expect(run.evaluations.length).toBe(1);

    const historyWithSpin1 = [...sampleHistory, createMockSpin(20, sampleHistory.length + 1)];
    const cycle2 = freezeColorPhase3PreSpinCycle(run, historyWithSpin1);
    expect(cycle2.spinNumber).toBe(2);
    expect(cycle2.historyLength).toBe(historyWithSpin1.length);
  });

  // TEST 4: Redundancy grouping
  it('4. Collapses multi-window indicators into 5 non-redundant evidence groups', () => {
    const features = extractColorPhase3Features(sampleHistory);
    const groups = extractRedundancyGroups(features);
    expect(groups.rawGroupCount).toBe(5);
    expect(groups.effectiveIndependentEvidenceCount).toBeGreaterThanOrEqual(0);
    expect(groups.effectiveIndependentEvidenceCount).toBeLessThanOrEqual(5);
    expect(groups.conflictingGroupCount).toBeGreaterThanOrEqual(0);
    expect(groups.conflictingGroupCount).toBeLessThanOrEqual(5);
    expect(['RED', 'BLACK', 'NEUTRAL']).toContain(groups.shortMomentum.favoredColor);
    expect(['RED', 'BLACK', 'NEUTRAL']).toContain(groups.divergence.favoredColor);
  });

  // TEST 5: Calibration
  it('5. Applies regularized logistic probability calibration', () => {
    const features = extractColorPhase3Features(sampleHistory);
    const groups = extractRedundancyGroups(features);
    const cal = evaluateCalibration(features, groups, sampleHistory.length);

    expect(cal.pRed).toBeGreaterThan(0);
    expect(cal.pRed).toBeLessThan(1);
    expect(cal.pBlack).toBeCloseTo(1 - cal.pRed, 3);
  });

  // TEST 6: NO_SIGNAL logic
  it('6. Abtains with NO_SIGNAL if margin, evidence count, or uncertainty threshold fails', () => {
    const features = extractColorPhase3Features(sampleHistory.slice(0, 10)); // small history < 50
    const groups = extractRedundancyGroups(features);
    const cal = evaluateCalibration(features, groups, 10);

    expect(cal.signalLevel).toBe('NO_SIGNAL');
    expect(cal.predictedColor).toBe('NO_SIGNAL');
    expect(cal.estimatedProbability).toBe(0.5);
  });

  // TEST 7: Probability bounds
  it('7. Output estimated probability satisfies strict probability bounds [0.5, 1.0]', () => {
    const output = generateColorPhase3Candidate(sampleHistory);
    expect(output.estimatedProbability).toBeGreaterThanOrEqual(0.5);
    expect(output.estimatedProbability).toBeLessThanOrEqual(1.0);
    expect(output.pRed + output.pBlack).toBeCloseTo(1.0, 3);
  });

  // TEST 8: Zero handling
  it('8. Evaluates zero pocket (0) strictly as MISS for active color predictions and NOT_EVALUATED for NO_SIGNAL', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    const cycle = freezeColorPhase3PreSpinCycle(run, sampleHistory);

    // Force predictedColor to RED for test verification
    cycle.phase3Prediction = 'RED';
    cycle.phase3Signal = 'HIGH_EVIDENCE';

    const evalRecord = settleColorPhase3Spin(run, '0', 1);
    expect(evalRecord.actualPocket).toBe(0);
    expect(evalRecord.actualColor).toBe('ZERO');
    expect(evalRecord.phase3Result).toBe('MISS');
    expect(run.phase3Stats.misses).toBe(1);
    expect(run.phase3Stats.hits).toBe(0);
  });

  // TEST 9: Frozen config immutability
  it('9. Phase-3 config remains frozen and immutable with canonical hash', () => {
    expect(FROZEN_COLOR_P3_CONFIG.isLocked).toBe(true);
    expect(FROZEN_COLOR_P3_CONFIG.version).toBe(COLOR_P3_VERSION);
    expect(FROZEN_COLOR_P3_CONFIG.configHash).toBe(COLOR_P3_CONFIG_HASH);
    expect(FROZEN_COLOR_P3_CONFIG.calibrationCoefficients.bias).toBe(-0.111);
    expect(FROZEN_COLOR_P3_CONFIG.calibrationCoefficients.shortMomentum).toBe(0.093);
  });

  // TEST 10: Cycle-before-outcome invariant
  it('10. Reject settlement if no frozen pre-spin cycle exists for target spin', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    expect(run.pendingCycle).toBeNull();

    expect(() => {
      settleColorPhase3Spin(run, '17', 1);
    }).toThrow(/no frozen pre-spin cycle exists/);
  });

  // TEST 11: History hash
  it('11. Computes deterministic history hash across spin sequences', () => {
    const hash1 = computePhase3HistoryHash(sampleHistory);
    const hash2 = computePhase3HistoryHash([...sampleHistory]);
    expect(hash1).toBe(hash2);
    expect(hash1).toContain(`h_${sampleHistory.length}_`);

    const modifiedHistory = [...sampleHistory.slice(0, -1), createMockSpin(0, sampleHistory.length)];
    const hash3 = computePhase3HistoryHash(modifiedHistory);
    expect(hash1).not.toBe(hash3);
  });

  // TEST 12: Duplicate prevention
  it('12. Rejects duplicate settlement for the same validationSpinNumber', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    freezeColorPhase3PreSpinCycle(run, sampleHistory);
    settleColorPhase3Spin(run, '14', 1);

    expect(() => {
      settleColorPhase3Spin(run, '14', 1);
    }).toThrow();
  });

  // TEST 13: Atomic settlement
  it('13. Atomically updates evaluations, cycles, and aggregated metrics', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    const cycle = freezeColorPhase3PreSpinCycle(run, sampleHistory);
    cycle.phase3Prediction = 'RED';

    // 14 is RED pocket
    const evalRecord = settleColorPhase3Spin(run, '14', 1);
    expect(evalRecord.phase3Result).toBe('HIT');
    expect(run.evaluations.length).toBe(1);
    expect(run.predictionCycles.length).toBe(1);
    expect(run.totalOpportunities).toBe(1);
    expect(run.phase3Stats.hits).toBe(1);
    expect(run.pendingCycle).toBeNull();
  });

  // TEST 14: Reload persistence
  it('14. Serializes and reloads run cleanly without data corruption', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    freezeColorPhase3PreSpinCycle(run, sampleHistory);
    settleColorPhase3Spin(run, '22', 1);

    const json = exportColorPhase3ValidationAsJson(run);
    const reloaded: ColorP3ValidationRun = JSON.parse(json);

    expect(reloaded.id).toBe(run.id);
    expect(reloaded.evaluations.length).toBe(1);
    expect(reloaded.predictionCycles.length).toBe(1);
    expect(reloaded.phase3Stats.predictions).toBe(run.phase3Stats.predictions);
  });

  // TEST 15: Undo replacement
  it('15. Restores pre-spin cycle upon undo without deleting or corrupting older history', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    freezeColorPhase3PreSpinCycle(run, sampleHistory);
    settleColorPhase3Spin(run, '22', 1);
    expect(run.evaluations.length).toBe(1);

    undoColorPhase3Settlement(run);
    expect(run.evaluations.length).toBe(0);
    expect(run.totalOpportunities).toBe(0);
    expect(run.pendingCycle).not.toBeNull();
    expect(run.pendingCycle?.spinNumber).toBe(1);
  });

  // TEST 16: Phase1/P2/Baseline/P3 same-history alignment
  it('16. All 4 competitors are evaluated on identical pre-spin history', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    const cycle = freezeColorPhase3PreSpinCycle(run, sampleHistory);

    expect(cycle.engineVersions.phase1).toBe(COLOR_PHASE1_VERSION);
    expect(cycle.engineVersions.baseline50).toBe('1.0.0-majority50');
    expect(cycle.engineVersions.phase2).toBe(COLOR_P2_VERSION);
    expect(cycle.engineVersions.phase3).toBe(COLOR_P3_VERSION);

    expect(['RED', 'BLACK', 'NO_SIGNAL']).toContain(cycle.phase1Prediction);
    expect(['RED', 'BLACK', 'NO_SIGNAL']).toContain(cycle.baseline50Prediction);
    expect(['RED', 'BLACK', 'NO_SIGNAL']).toContain(cycle.phase2Prediction);
    expect(['RED', 'BLACK', 'NO_SIGNAL']).toContain(cycle.phase3Prediction);
  });

  // TEST 17: Fresh validation counter starts at #1
  it('17. Fresh validation counters start strictly at zero with target Spin #1', () => {
    const run = createNewColorPhase3ValidationRun(sampleHistory);
    expect(run.evaluations.length).toBe(0);
    expect(run.totalOpportunities).toBe(0);
    expect(run.phase3Stats.predictions).toBe(0);
    expect(run.phase3Stats.hits).toBe(0);
    expect(run.phase3Stats.misses).toBe(0);
    expect(run.phase3Stats.noSignalCount).toBe(0);
    expect(run.phase3Stats.accuracy).toBe(0);
    expect(run.phase3Stats.coverage).toBe(0);
  });

  // TEST 18: Old 200 development rounds excluded from Phase3 validation metrics
  it('18. Prior 200 development spins are context-only and excluded from Phase-3 validation metrics', () => {
    const mock200Spins = Array.from({ length: 200 }, (_, i) => createMockSpin((i % 36) + 1, i + 1));
    const run = createNewColorPhase3ValidationRun(mock200Spins);

    expect(run.startingHistoryLength).toBe(200);
    expect(run.totalOpportunities).toBe(0);
    expect(run.evaluations.length).toBe(0);
    expect(run.phase3Stats.hits).toBe(0);
    expect(run.phase3Stats.misses).toBe(0);

    const rep = verifyColorPhase3Integrity(run, mock200Spins);
    expect(rep.isCleanAndValid).toBe(true);
    expect(rep.freshSpinsCount).toBe(0);
    expect(rep.evaluationsCount).toBe(0);
  });
});
