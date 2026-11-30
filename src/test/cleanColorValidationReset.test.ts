import { describe, it, expect, beforeEach } from 'vitest';
import { SpinItem } from '../types/roulette';
import {
  COLOR_P2_CONFIG_HASH,
  COLOR_P2_VERSION,
  ColorP2ValidationRun,
  ColorP2PredictionCycle,
  getPocketColor,
} from '../engine/colorPhase2/colorPhase2Types';
import { FROZEN_COLOR_P2_EXPERIMENT_CONFIG } from '../engine/colorPhase2/colorPhase2Config';
import {
  createNewColorPhase2ValidationRun,
  freezeColorPhase2PreSpinCycle,
  settleColorPhase2Spin,
  undoColorPhase2Settlement,
  archiveColorP2RunAsDiagnostic,
  verifyColorPhase2Integrity,
  saveColorPhase2ValidationRun,
  loadColorPhase2ValidationRun,
} from '../engine/colorPhase2/colorPhase2Validation';
import {
  COLOR_PHASE1_CONFIG_HASH,
  COLOR_PHASE1_VERSION,
} from '../engine/colorPrediction/colorTypes';
import {
  TWO_DOZEN_PHASE3_CONFIG_HASH,
  TWO_DOZEN_PHASE3_VERSION,
} from '../engine/twoDozenPhase3/twoDozenPhase3Types';
import { DEFAULT_WEIGHTS, generateCandidatePrediction } from '../utils/candidateEngine';

function createMockSpin(num: number | string, index: number): SpinItem {
  return {
    id: `mock_spin_${index}`,
    sessionId: 'session_clean_test',
    number: String(num),
    timestamp: 1710000000000 + index * 60000,
    source: 'manual',
  };
}

describe('Clean Color Validation Reset — Comprehensive Suite', () => {
  let historicalContext: SpinItem[];

  beforeEach(() => {
    // 302 historical context spins (simulating the existing pre-spin history)
    const pockets = [32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 0];
    historicalContext = Array.from({ length: 302 }, (_, i) =>
      createMockSpin(pockets[i % pockets.length], i + 1)
    );
  });

  it('1. New clean run begins at 0 and first target is Spin #1', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    expect(run.totalOpportunities).toBe(0);
    expect(run.evaluations).toHaveLength(0);
    expect(run.predictionCycles).toHaveLength(0);
    expect(run.startingHistoryLength).toBe(302);
    expect(run.status).toBe('ACTIVE');

    expect(run.phase1Stats.predictions).toBe(0);
    expect(run.phase1Stats.hits).toBe(0);
    expect(run.phase1Stats.misses).toBe(0);
    expect(run.phase1Stats.noSignalCount).toBe(0);

    expect(run.baseline50Stats.predictions).toBe(0);
    expect(run.baseline50Stats.hits).toBe(0);
    expect(run.baseline50Stats.misses).toBe(0);
    expect(run.baseline50Stats.noSignalCount).toBe(0);

    expect(run.phase2Stats.predictions).toBe(0);
    expect(run.phase2Stats.hits).toBe(0);
    expect(run.phase2Stats.misses).toBe(0);
    expect(run.phase2Stats.noSignalCount).toBe(0);
  });

  it('2. Cycle #1 exists and is frozen before actual #1 outcome enters', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    const cycle1 = freezeColorPhase2PreSpinCycle(run, historicalContext);

    expect(cycle1.spinNumber).toBe(1);
    expect(cycle1.validationRunId).toBe(run.id);
    expect(cycle1.isFrozen).toBe(true);
    expect(cycle1.historyLength).toBe(302);
    expect(cycle1.targetHistoryIndex).toBe(303);
    expect(run.pendingCycle).toBe(cycle1);
    expect(run.pendingCycle?.spinNumber).toBe(1);

    // Verify competitors populated
    expect(['RED', 'BLACK', 'NO_SIGNAL']).toContain(cycle1.phase1Prediction);
    expect(['RED', 'BLACK', 'NO_SIGNAL']).toContain(cycle1.baseline50Prediction);
    expect(['RED', 'BLACK', 'NO_SIGNAL']).toContain(cycle1.phase2Prediction);
  });

  it('3. Actual #1 settles only Cycle #1, persists Evaluation #1, and enables Cycle #2', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    const cycle1 = freezeColorPhase2PreSpinCycle(run, historicalContext);

    // Actual spin #1 enters (e.g. pocket 7 - RED)
    const eval1 = settleColorPhase2Spin(run, 7, 1);
    expect(eval1.spinNumber).toBe(1);
    expect(eval1.actualPocket).toBe(7);
    expect(eval1.actualColor).toBe('RED');
    expect(eval1.predictionCycleId).toBe(cycle1.id);
    expect(run.evaluations).toHaveLength(1);
    expect(run.totalOpportunities).toBe(1);

    // Append actual #1 to history
    const spin1 = createMockSpin(7, 303);
    const historyAfter1 = [...historicalContext, spin1];

    // Pre-freeze Cycle #2
    const cycle2 = freezeColorPhase2PreSpinCycle(run, historyAfter1);
    expect(cycle2.spinNumber).toBe(2);
    expect(cycle2.historyLength).toBe(303);
    expect(cycle2.targetHistoryIndex).toBe(304);
    expect(run.pendingCycle?.spinNumber).toBe(2);
  });

  it('4. Five results progression: exactly 5 evaluations and pending Cycle #6 exists', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    let currentHistory = [...historicalContext];

    // Initial cycle #1
    freezeColorPhase2PreSpinCycle(run, currentHistory);

    const outcomes = [32, 15, 19, 4, 21]; // 5 new validation spins
    for (let i = 0; i < outcomes.length; i++) {
      const spinNum = i + 1;
      const pocket = outcomes[i];

      // Verify pending cycle for spinNum exists before settlement
      expect(run.pendingCycle?.spinNumber).toBe(spinNum);

      // Settle
      const ev = settleColorPhase2Spin(run, pocket, spinNum);
      expect(ev.spinNumber).toBe(spinNum);

      // Append to history
      const newSpin = createMockSpin(pocket, 302 + spinNum);
      currentHistory = [...currentHistory, newSpin];

      // Pre-freeze next cycle
      freezeColorPhase2PreSpinCycle(run, currentHistory);
    }

    expect(run.evaluations).toHaveLength(5);
    expect(run.totalOpportunities).toBe(5);
    expect(run.evaluations.map((e) => e.spinNumber)).toEqual([1, 2, 3, 4, 5]);

    // Pending cycle for Spin #6 must exist
    expect(run.pendingCycle).not.toBeNull();
    expect(run.pendingCycle?.spinNumber).toBe(6);
    expect(run.pendingCycle?.historyLength).toBe(307);
    expect(run.pendingCycle?.isFrozen).toBe(true);

    // Run integrity audit
    const report = verifyColorPhase2Integrity(run, run.predictionCycles, run.evaluations, currentHistory);
    expect(report.isCleanAndValid).toBe(true);
    expect(report.freshSpinsCount).toBe(5);
    expect(report.pendingTargetSpin).toBe(6);
    expect(report.missingCycles).toHaveLength(0);
    expect(report.missingEvaluations).toHaveLength(0);
    expect(report.duplicateSpinNumbers).toHaveLength(0);
    expect(report.duplicateSettlements).toHaveLength(0);
    expect(report.futureLeakageDetected).toBe(false);
  });

  it('5. Historical context is excluded from counters and validation numbering is independent of global index', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    expect(run.startingHistoryLength).toBe(302);
    expect(run.totalOpportunities).toBe(0);

    const cycle1 = freezeColorPhase2PreSpinCycle(run, historicalContext);
    // Validation spin is #1 even though global history index is 302
    expect(cycle1.spinNumber).toBe(1);
    expect(cycle1.targetHistoryIndex).toBe(303);

    settleColorPhase2Spin(run, 14, 1);
    expect(run.totalOpportunities).toBe(1);
    // Counters reflect only fresh validation rounds (1), NOT 303
    expect(run.phase1Stats.predictions + run.phase1Stats.noSignalCount).toBe(1);
    expect(run.baseline50Stats.predictions + run.baseline50Stats.noSignalCount).toBe(1);
    expect(run.phase2Stats.predictions + run.phase2Stats.noSignalCount).toBe(1);
  });

  it('6. Duplicate settlement is strictly rejected', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    freezeColorPhase2PreSpinCycle(run, historicalContext);

    settleColorPhase2Spin(run, 10, 1);
    expect(run.evaluations).toHaveLength(1);

    // Attempting to settle spin #1 again must throw
    expect(() => {
      settleColorPhase2Spin(run, 20, 1);
    }).toThrow(/DUPLICATE SETTLEMENT REJECTED/);
  });

  it('7. Undo and replacement works correctly without corrupting evidence', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    freezeColorPhase2PreSpinCycle(run, historicalContext);

    // Enter Spin #1 (actual = 17 - BLACK)
    settleColorPhase2Spin(run, 17, 1);
    const spin1 = createMockSpin(17, 303);
    const history1 = [...historicalContext, spin1];
    freezeColorPhase2PreSpinCycle(run, history1);

    // Enter Spin #2 (actual = 25 - RED)
    settleColorPhase2Spin(run, 25, 2);
    expect(run.evaluations).toHaveLength(2);

    // Undo Spin #2
    const restoredCycle = undoColorPhase2Settlement(run, 2);
    expect(restoredCycle).not.toBeNull();
    expect(restoredCycle?.spinNumber).toBe(2);
    expect(run.evaluations).toHaveLength(1);
    expect(run.evaluations[0].spinNumber).toBe(1);
    expect(run.pendingCycle?.spinNumber).toBe(2);

    // Replace Spin #2 with actual = 2 (BLACK)
    const replacedEval = settleColorPhase2Spin(run, 2, 2);
    expect(replacedEval.spinNumber).toBe(2);
    expect(replacedEval.actualPocket).toBe(2);
    expect(replacedEval.actualColor).toBe('BLACK');
    expect(run.evaluations).toHaveLength(2);
    expect(run.evaluations[1].spinNumber).toBe(2);
  });

  it('8. European zero pocket handling (Pocket 0 -> MISS for predicted colors, NOT_EVALUATED for NO_SIGNAL)', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    const cycle = freezeColorPhase2PreSpinCycle(run, historicalContext);

    // Settle against pocket 0
    const ev = settleColorPhase2Spin(run, 0, 1);
    expect(ev.actualPocket).toBe(0);
    expect(ev.actualColor).toBe('ZERO');

    if (cycle.phase1Prediction !== 'NO_SIGNAL') {
      expect(ev.phase1Result).toBe('MISS');
    } else {
      expect(ev.phase1Result).toBe('NOT_EVALUATED');
    }

    if (cycle.phase2Prediction !== 'NO_SIGNAL') {
      expect(ev.phase2Result).toBe('MISS');
    } else {
      expect(ev.phase2Result).toBe('NOT_EVALUATED');
    }
  });

  it('9. All three competitors aligned against the exact same actual outcome', () => {
    const run = createNewColorPhase2ValidationRun('session_1', historicalContext.length, historicalContext);
    freezeColorPhase2PreSpinCycle(run, historicalContext);

    const ev = settleColorPhase2Spin(run, 26, 1); // 26 is BLACK
    expect(ev.actualPocket).toBe(26);
    expect(ev.actualColor).toBe('BLACK');

    // Each competitor was settled against 26 BLACK
    if (ev.phase1Prediction === 'BLACK') expect(ev.phase1Result).toBe('HIT');
    else if (ev.phase1Prediction === 'RED') expect(ev.phase1Result).toBe('MISS');

    if (ev.baseline50Prediction === 'BLACK') expect(ev.baseline50Result).toBe('HIT');
    else if (ev.baseline50Prediction === 'RED') expect(ev.baseline50Result).toBe('MISS');

    if (ev.phase2Prediction === 'BLACK') expect(ev.phase2Result).toBe('HIT');
    else if (ev.phase2Prediction === 'RED') expect(ev.phase2Result).toBe('MISS');
  });

  it('10. Old diagnostic run is preserved and labelled PRE_FIX_DIAGNOSTIC', () => {
    const oldRun = createNewColorPhase2ValidationRun('session_old', 255, historicalContext.slice(0, 255));
    oldRun.id = 'val_color_p2_1792244716501_po16ek';
    oldRun.totalOpportunities = 47;

    const archived = archiveColorP2RunAsDiagnostic(oldRun);
    expect(archived.id).toBe('val_color_p2_1792244716501_po16ek');
    expect(archived.status).toBe('PRE_FIX_DIAGNOSTIC');
    expect(archived.notes).toContain('PRE_FIX_DIAGNOSTIC');
    expect(archived.totalOpportunities).toBe(47);

    // Creating a clean new run does NOT affect the archived run
    const cleanRun = createNewColorPhase2ValidationRun('session_new', historicalContext.length, historicalContext);
    expect(cleanRun.id).not.toBe(archived.id);
    expect(cleanRun.status).toBe('ACTIVE');
    expect(cleanRun.totalOpportunities).toBe(0);
  });

  it('11. Top18, TwoDozen, Color Phase-1, and Phase-2 frozen configurations remain strictly unchanged', () => {
    // Assert Phase-1 constants
    expect(COLOR_PHASE1_VERSION).toBe('1.0.0-research');
    expect(COLOR_PHASE1_CONFIG_HASH).toBe('color_p1_frozen_2026_10_16');

    // Assert Phase-2 constants
    expect(COLOR_P2_VERSION).toBe('2.0.0-candidate');
    expect(COLOR_P2_CONFIG_HASH).toBe('color_p2_candidate_frozen_2026_10_17');
    expect(FROZEN_COLOR_P2_EXPERIMENT_CONFIG.isLocked).toBe(true);

    // Assert TwoDozen Phase 3 constants
    expect(TWO_DOZEN_PHASE3_VERSION).toBe('3.0.0-research');
    expect(TWO_DOZEN_PHASE3_CONFIG_HASH).toBe('twodozen_p3_frozen_2026_10_16');

    // Assert Top18 candidate engine defaults
    const top18Pred = generateCandidatePrediction(historicalContext, 'European', DEFAULT_WEIGHTS, 100);
    expect(top18Pred).not.toBeNull();
    expect(top18Pred?.candidateNumbers).toHaveLength(18);
  });
});
