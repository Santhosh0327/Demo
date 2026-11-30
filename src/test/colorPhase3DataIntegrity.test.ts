import { describe, it, expect, beforeEach } from 'vitest';
import { SpinItem } from '../types/roulette';
import {
  ColorP3ValidationRun,
  ColorP3PredictionCycle,
  ColorP3EvaluationRecord,
} from '../engine/colorPhase3/colorPhase3Types';
import {
  createNewColorPhase3ValidationRun,
  freezeColorPhase3PreSpinCycle,
  settleColorPhase3Spin,
  verifyColorPhase3Integrity,
} from '../engine/colorPhase3/colorPhase3Validation';
import {
  calculateCompetitorStats,
  calculatePhase3SignalBreakdown,
  calculateAntiInertiaDiagnostics,
  calculateBrierScore,
} from '../engine/colorPhase3/colorPhase3Utils';

function createMockSpin(num: number | string, index: number): SpinItem {
  return {
    id: `mock_spin_${index}`,
    sessionId: 'session_test',
    number: String(num),
    timestamp: 1700000000000 + index * 60000,
    source: 'manual',
  };
}

describe('Color Phase-3 Data Integrity & Reporting Suite', () => {
  let sampleWarmup: SpinItem[];

  beforeEach(() => {
    // 206 warmup spins (matching real-world session scenario)
    sampleWarmup = Array.from({ length: 206 }, (_, i) =>
      createMockSpin((i % 36) + 1, i + 1)
    );
  });

  it('1. Correctly detects warmup offset without false-positive future leakage warnings', () => {
    // Simulate historical run loaded from DB where startingHistoryLength was recorded as 0
    const run = createNewColorPhase3ValidationRun([]);
    run.id = 'run_warmup_offset_test';
    run.startingHistoryLength = 0;

    // Simulate 5 walk-forward spins where history strictly increments by +1 starting from warmup length (206)
    const activeSpins = [...sampleWarmup];
    for (let spinNum = 1; spinNum <= 5; spinNum++) {
      const cycle = freezeColorPhase3PreSpinCycle(run, activeSpins);
      expect(cycle.spinNumber).toBe(spinNum);
      expect(cycle.historyLength).toBe(206 + spinNum - 1);

      const nextSpin = createMockSpin(14, 206 + spinNum); // 14 is RED
      activeSpins.push(nextSpin);
      settleColorPhase3Spin(run, '14', spinNum);
    }

    // Set startingHistoryLength back to 0 as in historical DB records
    run.startingHistoryLength = 0;

    // Run verification with full active spins
    const integrityReport = verifyColorPhase3Integrity(run, activeSpins);

    expect(integrityReport.isCleanAndValid).toBe(true);
    expect(integrityReport.futureLeakageDetected).toBe(false);
    expect(integrityReport.monotonicSequenceVerified).toBe(true);
    expect(integrityReport.warmupOffsetDetected).toBe(206);
    expect(integrityReport.historyCutoffMismatches.length).toBe(5); // documented 5 cutoff mismatches due to warmup
    expect(integrityReport.summary).toContain('warmup offset: +206 spins');
  });

  it('2. Segregates duplicate un-settled cycles and prevents double-counting', () => {
    const run = createNewColorPhase3ValidationRun(sampleWarmup.slice(0, 50));
    
    // Create spin 1
    const cycle1 = freezeColorPhase3PreSpinCycle(run, sampleWarmup.slice(0, 50));
    settleColorPhase3Spin(run, '10', 1);

    // Freeze spin 2
    const cycle2a = freezeColorPhase3PreSpinCycle(run, sampleWarmup.slice(0, 51));
    expect(cycle2a.spinNumber).toBe(2);

    // Simulate Dexie state where cycle2a is in predictionCycles, and cycle2b is also in predictionCycles
    // (e.g. from clearSessionSpins or multiple refresh calls before settlement)
    const cycle2b: ColorP3PredictionCycle = {
      ...cycle2a,
      id: `cycle_duplicate_spin_2_${Date.now()}`,
      historyLength: 0,
      createdAt: Date.now() + 50,
    };
    run.predictionCycles.push(cycle2a);
    run.predictionCycles.push(cycle2b);

    expect(run.predictionCycles.length).toBe(3); // Cycle 1 (settled), Cycle 2a, Cycle 2b

    const report = verifyColorPhase3Integrity(run, sampleWarmup.slice(0, 51));
    expect(report.unsettledDuplicateCycles).toBeDefined();
    expect(report.unsettledDuplicateCycles!.length).toBe(1);
    expect(report.unsettledDuplicateCycles![0]).toBe(2);

    // Settle spin 2 with the canonical cycle
    settleColorPhase3Spin(run, '23', 2);
    expect(run.evaluations.length).toBe(2);
    expect(run.evaluations[1].spinNumber).toBe(2);
  });

  it('3. Deduplicates evaluation records in calculateCompetitorStats and prevent double-counting', () => {
    const mockEvaluations: ColorP3EvaluationRecord[] = [
      {
        id: 'eval_1',
        validationRunId: 'test_run',
        predictionCycleId: 'cycle_1',
        spinNumber: 1,
        settledAt: 1000,
        actualPocket: 14,
        actualColor: 'RED',
        phase1Prediction: 'RED',
        phase1Result: 'HIT',
        baseline50Prediction: 'RED',
        baseline50Result: 'HIT',
        phase2Prediction: 'RED',
        phase2Result: 'HIT',
        phase3Prediction: 'RED',
        phase3Signal: 'HIGH_EVIDENCE',
        phase3Probability: 0.65,
        phase3Uncertainty: 0.1,
        phase3Result: 'HIT',
      },
      // Duplicate of spin 1
      {
        id: 'eval_1_dup',
        validationRunId: 'test_run',
        predictionCycleId: 'cycle_1_dup',
        spinNumber: 1,
        settledAt: 1001,
        actualPocket: 14,
        actualColor: 'RED',
        phase1Prediction: 'RED',
        phase1Result: 'HIT',
        baseline50Prediction: 'RED',
        baseline50Result: 'HIT',
        phase2Prediction: 'RED',
        phase2Result: 'HIT',
        phase3Prediction: 'RED',
        phase3Signal: 'HIGH_EVIDENCE',
        phase3Probability: 0.65,
        phase3Uncertainty: 0.1,
        phase3Result: 'HIT',
      },
      {
        id: 'eval_2',
        validationRunId: 'test_run',
        predictionCycleId: 'cycle_2',
        spinNumber: 2,
        settledAt: 2000,
        actualPocket: 17,
        actualColor: 'BLACK',
        phase1Prediction: 'BLACK',
        phase1Result: 'HIT',
        baseline50Prediction: 'BLACK',
        baseline50Result: 'HIT',
        phase2Prediction: 'BLACK',
        phase2Result: 'HIT',
        phase3Prediction: 'BLACK',
        phase3Signal: 'HIGH_EVIDENCE',
        phase3Probability: 0.60,
        phase3Uncertainty: 0.1,
        phase3Result: 'HIT',
      },
    ];

    const stats = calculateCompetitorStats(mockEvaluations, 'phase3', 2);
    
    // Without deduplication, hits would be 3. With deduplication, hits=2, predictions=2, accuracy=1.0.
    expect(stats.hits).toBe(2);
    expect(stats.predictions).toBe(2);
    expect(stats.accuracy).toBe(1.0);

    const brier = calculateBrierScore(mockEvaluations);
    expect(brier).toBeGreaterThan(0);

    const breakdown = calculatePhase3SignalBreakdown(mockEvaluations);
    expect(breakdown.highEvidence.predictions).toBe(2);

    const antiInertia = calculateAntiInertiaDiagnostics(mockEvaluations as any);
    expect(antiInertia.redCount).toBe(1);
    expect(antiInertia.blackCount).toBe(1);
  });

  it('4. Automatically synchronizes startingHistoryLength on first cycle when warmup spins exist', () => {
    // Run created with empty spins
    const run = createNewColorPhase3ValidationRun([]);
    expect(run.startingHistoryLength).toBe(0);

    // Warmup spins loaded before spin 1 settlement
    const initialCycle = freezeColorPhase3PreSpinCycle(run, sampleWarmup);
    expect(run.startingHistoryLength).toBe(206);
    expect(initialCycle.historyLength).toBe(206);
    expect(initialCycle.targetHistoryIndex).toBe(207);
  });

  it('5. Replacing un-settled cycle ensures pendingCycle has latest history and old un-settled cycles are removed', () => {
    const run = createNewColorPhase3ValidationRun(sampleWarmup.slice(0, 50));
    
    // Freeze spin 1
    const cycle1 = freezeColorPhase3PreSpinCycle(run, sampleWarmup.slice(0, 50));
    expect(run.pendingCycle).not.toBeNull();
    expect(run.pendingCycle?.historyLength).toBe(50);

    // Simulate an un-settled cycle in run.predictionCycles
    run.predictionCycles.push(cycle1);

    // Re-freeze spin 1 with updated spins (55 spins)
    const cycle1b = freezeColorPhase3PreSpinCycle(run, sampleWarmup.slice(0, 55));
    expect(run.pendingCycle?.historyLength).toBe(55);
    // The previous un-settled cycle in run.predictionCycles was filtered out
    expect(run.predictionCycles.length).toBe(0);
  });
});
