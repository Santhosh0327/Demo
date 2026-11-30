import { SpinItem } from '../../types/roulette';
import { computeColorPredictionCycle } from '../colorPrediction/colorPredictionEngine';
import { computeMajority50Baseline } from '../colorPhase2/colorPhase2Baseline50';
import { computeColorPhase2Candidate } from '../colorPhase2/colorPhase2CandidateEngine';
import { COLOR_P2_CONFIG_HASH, COLOR_P2_VERSION } from '../colorPhase2/colorPhase2Types';
import { generateColorPhase3Candidate } from './colorPhase3Engine';
import {
  COLOR_P3_CONFIG_HASH,
  COLOR_P3_STORAGE_KEY,
  COLOR_P3_VERSION,
  ColorP3Checkpoint,
  ColorP3EvaluationRecord,
  ColorP3IntegrityReport,
  ColorP3PredictionCycle,
  ColorP3ValidationRun,
  CompetitorEvaluationResult,
  getPocketColor,
  PredictedColor,
  RouletteColor,
} from './colorPhase3Types';
import {
  calculateAntiInertiaDiagnostics,
  calculateBrierScore,
  calculateCompetitorStats,
  calculatePhase3SignalBreakdown,
  computePhase3HistoryHash,
} from './colorPhase3Utils';

/**
 * Creates a brand-new, clean Color Phase-3 Blind Validation Run.
 * Invariant: All fresh validation counters start strictly at zero.
 * Pre-existing spins are used ONLY as pre-spin context and NEVER count as Phase-3 validation results.
 */
export function createNewColorPhase3ValidationRun(
  startingSpins: SpinItem[]
): ColorP3ValidationRun {
  const id = `val_color_p3_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const startingHistoryLength = startingSpins.length;
  const startingHistoryHash = computePhase3HistoryHash(startingSpins);

  const initialStats = {
    predictions: 0,
    hits: 0,
    misses: 0,
    noSignalCount: 0,
    accuracy: 0,
    coverage: 0,
    diffVsReferencePp: 0,
    wilsonCi95: [0, 0] as [number, number],
  };

  const initialBreakdown = {
    highEvidence: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    moderateEvidence: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    lowEvidence: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    noSignal: { count: 0 },
  };

  const initialAntiInertia = {
    redCount: 0,
    blackCount: 0,
    noSignalCount: 0,
    repeatRate: 0,
    switchRate: 0,
    longestRedStreak: 0,
    longestBlackStreak: 0,
    predictionEntropy: 1.0,
  };

  return {
    id,
    startedAt: Date.now(),
    status: 'ACTIVE',
    engineVersion: COLOR_P3_VERSION,
    configHash: COLOR_P3_CONFIG_HASH,
    isConfigLocked: true,
    startingHistoryLength,
    startingHistoryHash,
    totalOpportunities: 0,
    notes: 'Color Phase-3 clean blind validation experiment starting at Spin #1',
    predictionCycles: [],
    evaluations: [],
    pendingCycle: null,
    checkpoints: [],
    phase1Stats: { ...initialStats },
    baseline50Stats: { ...initialStats },
    phase2Stats: { ...initialStats },
    phase3Stats: { ...initialStats },
    phase3SignalBreakdown: initialBreakdown,
    antiInertiaDiagnostics: initialAntiInertia,
    brierScore: 0,
  };
}

/**
 * Generates and freezes an immutable Pre-Spin Prediction Cycle for target spin #(N+1).
 * Strictly evaluates all 4 competitors on pre-spin history ending at T-1.
 */
export function freezeColorPhase3PreSpinCycle(
  run: ColorP3ValidationRun,
  spins: SpinItem[]
): ColorP3PredictionCycle {
  if (run.status !== 'ACTIVE') {
    throw new Error('Cannot freeze pre-spin cycle on an inactive Color Phase-3 validation run');
  }

  const spinNumber = run.evaluations.length + 1;
  const historyLength = spins.length;
  const targetHistoryIndex = historyLength + 1;
  const historyHash = computePhase3HistoryHash(spins);
  const createdAt = Date.now();
  const cycleId = `p3_cycle_${run.id}_spin_${spinNumber}_${createdAt}`;

  // 1. Competitor A: Phase-1 Multi-Family Bayesian Engine
  const p1Snapshot = computeColorPredictionCycle(
    spins,
    run.id,
    spinNumber,
    []
  );

  // 2. Competitor B: 50-Spin Majority Baseline
  const baselineOutput = computeMajority50Baseline(spins, `b50_${run.id}`);

  // 3. Competitor C: Frozen Phase-2 Cross-Table Candidate Engine
  const phase2Output = computeColorPhase2Candidate(spins, `p2_${run.id}`);

  // 4. Competitor D: Phase-3 Research Engine
  const phase3Output = generateColorPhase3Candidate(spins, createdAt);

  const cycle: ColorP3PredictionCycle = {
    id: cycleId,
    validationRunId: run.id,
    spinNumber,
    targetHistoryIndex,
    createdAt,
    historyLength,
    historyHash,
    isFrozen: true,

    // Predictions
    phase1Prediction: p1Snapshot.predictedColor,
    phase1Signal: p1Snapshot.signalQuality.label,
    baseline50Prediction: baselineOutput.prediction,
    phase2Prediction: phase2Output.prediction,
    phase2Signal: phase2Output.signal,
    phase3Prediction: phase3Output.predictedColor,
    phase3Signal: phase3Output.signalLevel,
    phase3Probability: phase3Output.estimatedProbability,
    phase3Uncertainty: phase3Output.uncertainty,
    phase3EvidenceCount: phase3Output.effectiveIndependentEvidenceCount,

    // Diagnostics
    phase1Diagnostics: {
      predictionId: p1Snapshot.predictionId,
      redScore: p1Snapshot.redScore,
      blackScore: p1Snapshot.blackScore,
      scoreMargin: p1Snapshot.scoreMargin,
      qualityScore: p1Snapshot.signalQuality.score,
      familyAgreementCount: p1Snapshot.signalQuality.familyAgreement,
    },
    baselineDiagnostics: baselineOutput,
    phase2Diagnostics: phase2Output.diagnostics,
    phase3Output,

    engineVersions: {
      phase1: p1Snapshot.engineVersion,
      baseline50: '1.0.0-majority50',
      phase2: COLOR_P2_VERSION,
      phase3: COLOR_P3_VERSION,
    },
    configHashes: {
      phase1: p1Snapshot.configHash,
      baseline50: 'baseline50_majority_simple',
      phase2: COLOR_P2_CONFIG_HASH,
      phase3: COLOR_P3_CONFIG_HASH,
    },
  };

  // If run started with 0 history but warmup spins are provided before Spin #1 settlement, synchronize startingHistoryLength
  if (run.evaluations.length === 0 && run.startingHistoryLength === 0 && spins.length > 0) {
    run.startingHistoryLength = spins.length;
    run.startingHistoryHash = computePhase3HistoryHash(spins);
  }

  // Ensure any previous un-settled cycle for this target spinNumber is replaced in run.predictionCycles
  if (run.predictionCycles && run.predictionCycles.length > 0) {
    const settledIds = new Set(run.evaluations.map((e) => e.predictionCycleId));
    run.predictionCycles = run.predictionCycles.filter(
      (c) => c.spinNumber !== spinNumber || settledIds.has(c.id)
    );
  }

  run.pendingCycle = cycle;
  return cycle;
}

/**
 * Evaluates an individual competitor's prediction against actual roulette outcome.
 */
function evaluatePrediction(
  predicted: PredictedColor,
  actualColor: RouletteColor
): CompetitorEvaluationResult {
  if (predicted === 'NO_SIGNAL') {
    return 'NOT_EVALUATED';
  }
  if (actualColor === 'ZERO') {
    return 'MISS';
  }
  return predicted === actualColor ? 'HIT' : 'MISS';
}

/**
 * Settles a frozen pre-spin cycle against the actual incoming roulette result.
 * Implements strict atomic settlement and immutability.
 */
export function settleColorPhase3Spin(
  run: ColorP3ValidationRun,
  actualNumberStr: string,
  validationSpinNumber: number
): ColorP3EvaluationRecord {
  if (run.status !== 'ACTIVE') {
    throw new Error('Cannot settle spin on an inactive Color Phase-3 validation run');
  }

  const cycle = run.pendingCycle;
  if (!cycle) {
    throw new Error(
      `Cannot settle validation spin #${validationSpinNumber}: no frozen pre-spin cycle exists.`
    );
  }

  if (cycle.spinNumber !== validationSpinNumber) {
    throw new Error(
      `Cycle spinNumber mismatch: cycle is for spin #${cycle.spinNumber}, settlement requested for #${validationSpinNumber}`
    );
  }

  const existingEval = run.evaluations.find((e) => e.spinNumber === validationSpinNumber);
  if (existingEval) {
    throw new Error(
      `Validation spin #${validationSpinNumber} is already settled. Duplicate settlement rejected.`
    );
  }

  const actualPocket = actualNumberStr === '00' ? '00' : (isNaN(parseInt(actualNumberStr, 10)) ? actualNumberStr : parseInt(actualNumberStr, 10));
  const actualColor = getPocketColor(actualNumberStr);
  const settledAt = Date.now();
  const evaluationId = `p3_eval_${run.id}_spin_${validationSpinNumber}_${settledAt}`;

  const phase1Result = evaluatePrediction(cycle.phase1Prediction, actualColor);
  const baseline50Result = evaluatePrediction(cycle.baseline50Prediction, actualColor);
  const phase2Result = evaluatePrediction(cycle.phase2Prediction, actualColor);
  const phase3Result = evaluatePrediction(cycle.phase3Prediction, actualColor);

  const evalRecord: ColorP3EvaluationRecord = {
    id: evaluationId,
    validationRunId: run.id,
    predictionCycleId: cycle.id,
    spinNumber: validationSpinNumber,
    actualPocket,
    actualColor,
    phase1Prediction: cycle.phase1Prediction,
    phase1Result,
    baseline50Prediction: cycle.baseline50Prediction,
    baseline50Result,
    phase2Prediction: cycle.phase2Prediction,
    phase2Result,
    phase3Prediction: cycle.phase3Prediction,
    phase3Result,
    phase3Signal: cycle.phase3Signal,
    phase3Probability: cycle.phase3Probability,
    phase3Uncertainty: cycle.phase3Uncertainty,
    settledAt,
  };

  run.evaluations.push(evalRecord);
  run.predictionCycles.push(cycle);
  run.totalOpportunities = run.evaluations.length;
  run.pendingCycle = null;

  // Recalculate comprehensive metrics
  run.phase1Stats = calculateCompetitorStats(run.evaluations, 'phase1', run.totalOpportunities);
  run.baseline50Stats = calculateCompetitorStats(run.evaluations, 'baseline50', run.totalOpportunities);
  run.phase2Stats = calculateCompetitorStats(run.evaluations, 'phase2', run.totalOpportunities);
  run.phase3Stats = calculateCompetitorStats(run.evaluations, 'phase3', run.totalOpportunities);

  run.phase3SignalBreakdown = calculatePhase3SignalBreakdown(run.evaluations);
  run.antiInertiaDiagnostics = calculateAntiInertiaDiagnostics(run.predictionCycles);
  run.brierScore = calculateBrierScore(run.evaluations);

  // Milestone Checkpoints: 25, 50, 100, 150, 200
  const milestones: Array<25 | 50 | 100 | 150 | 200> = [25, 50, 100, 150, 200];
  if (milestones.includes(validationSpinNumber as any)) {
    const existingCp = run.checkpoints.find((c) => c.milestone === validationSpinNumber);
    if (!existingCp) {
      const cp: ColorP3Checkpoint = {
        milestone: validationSpinNumber as 25 | 50 | 100 | 150 | 200,
        spinNumber: validationSpinNumber,
        timestamp: settledAt,
        totalOpportunities: run.totalOpportunities,
        phase1: { ...run.phase1Stats },
        baseline50: { ...run.baseline50Stats },
        phase2: { ...run.phase2Stats },
        phase3: { ...run.phase3Stats },
        phase3SignalBreakdown: JSON.parse(JSON.stringify(run.phase3SignalBreakdown)),
        antiInertiaDiagnostics: { ...run.antiInertiaDiagnostics },
        brierScore: run.brierScore,
        isImmutable: true,
      };
      run.checkpoints.push(cp);
    }
  }

  return evalRecord;
}

/**
 * Handles explicit undo of the latest validation settlement.
 * Restores pre-spin cycle as pending cycle.
 */
export function undoColorPhase3Settlement(run: ColorP3ValidationRun): ColorP3ValidationRun {
  if (run.evaluations.length === 0) return run;

  const lastEval = run.evaluations.pop()!;
  run.totalOpportunities = run.evaluations.length;

  const cycleIndex = run.predictionCycles.findIndex((c) => c.id === lastEval.predictionCycleId);
  if (cycleIndex !== -1) {
    const [restoredCycle] = run.predictionCycles.splice(cycleIndex, 1);
    run.pendingCycle = restoredCycle;
  }

  // Remove checkpoint if undone past milestone
  run.checkpoints = run.checkpoints.filter((c) => c.spinNumber <= run.evaluations.length);

  // Recalculate stats
  run.phase1Stats = calculateCompetitorStats(run.evaluations, 'phase1', run.totalOpportunities);
  run.baseline50Stats = calculateCompetitorStats(run.evaluations, 'baseline50', run.totalOpportunities);
  run.phase2Stats = calculateCompetitorStats(run.evaluations, 'phase2', run.totalOpportunities);
  run.phase3Stats = calculateCompetitorStats(run.evaluations, 'phase3', run.totalOpportunities);

  run.phase3SignalBreakdown = calculatePhase3SignalBreakdown(run.evaluations);
  run.antiInertiaDiagnostics = calculateAntiInertiaDiagnostics(run.predictionCycles);
  run.brierScore = calculateBrierScore(run.evaluations);

  return run;
}

/**
 * Strict read-only audit to verify zero leakage, exact chronology, and perfect competitor alignment.
 */
export function verifyColorPhase3Integrity(
  run: ColorP3ValidationRun,
  currentSpins: SpinItem[]
): ColorP3IntegrityReport {
  const missingCycles: number[] = [];
  const missingEvaluations: number[] = [];
  const duplicateSpinNumbers: number[] = [];
  const unsettledDuplicateCycles: number[] = [];
  const duplicateSettlements: number[] = [];
  const historyCutoffMismatches: Array<{
    spinNumber: number;
    expectedHistoryLength: number;
    actualHistoryLength: number;
  }> = [];
  const configMismatches: Array<{
    spinNumber: number;
    expectedConfigHash: string;
    actualConfigHash: string;
  }> = [];
  const futureLeakageDetails: string[] = [];
  const unalignedSpins: number[] = [];

  // 1. Identify settled cycles vs. pending cycles
  const settledCycleIds = new Set(run.evaluations.map((e) => e.predictionCycleId));
  const seenCycleSpins = new Set<number>();
  const canonicalCyclesMap = new Map<number, ColorP3PredictionCycle>();

  for (const c of run.predictionCycles) {
    if (seenCycleSpins.has(c.spinNumber)) {
      if (settledCycleIds.has(c.id)) {
        duplicateSpinNumbers.push(c.spinNumber);
      } else {
        unsettledDuplicateCycles.push(c.spinNumber);
      }
    }
    seenCycleSpins.add(c.spinNumber);

    // Resolve canonical cycle per spinNumber (prefer settled cycle if evaluation exists)
    if (!canonicalCyclesMap.has(c.spinNumber)) {
      canonicalCyclesMap.set(c.spinNumber, c);
    } else if (settledCycleIds.has(c.id)) {
      canonicalCyclesMap.set(c.spinNumber, c);
    } else {
      const existing = canonicalCyclesMap.get(c.spinNumber)!;
      if (!settledCycleIds.has(existing.id) && c.historyLength > existing.historyLength) {
        canonicalCyclesMap.set(c.spinNumber, c);
      }
    }

    const expectedCutoff = run.startingHistoryLength + c.spinNumber - 1;
    if (c.historyLength !== expectedCutoff) {
      historyCutoffMismatches.push({
        spinNumber: c.spinNumber,
        expectedHistoryLength: expectedCutoff,
        actualHistoryLength: c.historyLength,
      });
    }

    if (c.configHashes.phase3 !== COLOR_P3_CONFIG_HASH) {
      configMismatches.push({
        spinNumber: c.spinNumber,
        expectedConfigHash: COLOR_P3_CONFIG_HASH,
        actualConfigHash: c.configHashes.phase3,
      });
    }
  }

  // 2. Audit Evaluations
  const seenEvalSpins = new Set<number>();
  for (const e of run.evaluations) {
    if (seenEvalSpins.has(e.spinNumber)) duplicateSettlements.push(e.spinNumber);
    seenEvalSpins.add(e.spinNumber);

    const matchingCycle = run.predictionCycles.find((c) => c.id === e.predictionCycleId);
    if (!matchingCycle) {
      missingCycles.push(e.spinNumber);
    } else {
      if (
        matchingCycle.phase1Prediction !== e.phase1Prediction ||
        matchingCycle.baseline50Prediction !== e.baseline50Prediction ||
        matchingCycle.phase2Prediction !== e.phase2Prediction ||
        matchingCycle.phase3Prediction !== e.phase3Prediction
      ) {
        unalignedSpins.push(e.spinNumber);
      }
    }
  }

  const expectedEvaluationsCount = run.evaluations.length;
  for (let s = 1; s <= expectedEvaluationsCount; s++) {
    if (!seenEvalSpins.has(s)) missingEvaluations.push(s);
  }

  // 3. Monotonic Pre-Spin Progression & Warmup Offset Analysis
  const sortedSettledCycles = Array.from(canonicalCyclesMap.values())
    .filter((c) => settledCycleIds.has(c.id))
    .sort((a, b) => a.spinNumber - b.spinNumber);

  let monotonicSequenceVerified = sortedSettledCycles.length > 0;
  let warmupOffsetDetected = 0;

  if (sortedSettledCycles.length > 0) {
    const firstCycle = sortedSettledCycles[0];
    const nominalFirstExpected = run.startingHistoryLength + firstCycle.spinNumber - 1;
    warmupOffsetDetected = firstCycle.historyLength - nominalFirstExpected;

    for (let i = 1; i < sortedSettledCycles.length; i++) {
      const prev = sortedSettledCycles[i - 1];
      const curr = sortedSettledCycles[i];
      const deltaSpin = curr.spinNumber - prev.spinNumber;
      const deltaHist = curr.historyLength - prev.historyLength;

      if (deltaHist !== deltaSpin) {
        monotonicSequenceVerified = false;
        futureLeakageDetails.push(
          `Non-monotonic history progression at spin #${curr.spinNumber}: expected delta ${deltaSpin}, actual delta ${deltaHist}`
        );
      }
      if (curr.historyLength < prev.historyLength) {
        futureLeakageDetails.push(
          `Backward history shrinkage at spin #${curr.spinNumber}: prev ${prev.historyLength}, curr ${curr.historyLength}`
        );
      }
    }
  }

  // Future leakage is detected only if genuine chronological violation exists
  const futureLeakageDetected =
    futureLeakageDetails.length > 0 ||
    sortedSettledCycles.some(
      (c) => currentSpins.length > 0 && c.historyLength > currentSpins.length
    );

  // A run is clean and valid if no missing evaluations/cycles, no duplicate settlements, no unaligned spins,
  // no future leakage, and monotonic progression is preserved (with documented warmup offset if present)
  const isCleanAndValid =
    missingCycles.length === 0 &&
    missingEvaluations.length === 0 &&
    duplicateSpinNumbers.length === 0 &&
    duplicateSettlements.length === 0 &&
    configMismatches.length === 0 &&
    !futureLeakageDetected &&
    unalignedSpins.length === 0 &&
    (historyCutoffMismatches.length === 0 || monotonicSequenceVerified);

  let summary = isCleanAndValid
    ? `Color Phase-3 validation run is 100% clean and valid (${run.evaluations.length} settled evaluations).`
    : `Color Phase-3 integrity violations detected.`;

  if (isCleanAndValid && warmupOffsetDetected > 0) {
    summary = `Color Phase-3 validation run is verified clean and valid (${run.evaluations.length} settled evaluations). Monotonic pre-spin sequence verified (warmup offset: +${warmupOffsetDetected} spins). Zero future leakage.`;
  }

  return {
    runId: run.id,
    status: run.status,
    engineVersion: run.engineVersion,
    configHash: run.configHash,
    isConfigLocked: run.isConfigLocked,
    startingHistoryLength: run.startingHistoryLength,
    currentHistoryLength: currentSpins.length,
    freshSpinsCount: currentSpins.length - run.startingHistoryLength,
    cyclesCount: canonicalCyclesMap.size,
    evaluationsCount: run.evaluations.length,
    pendingTargetSpin: run.pendingCycle?.spinNumber ?? run.evaluations.length + 1,
    pendingCycleFrozen: !!run.pendingCycle?.isFrozen,
    missingCycles,
    missingEvaluations,
    duplicateSpinNumbers,
    unsettledDuplicateCycles,
    duplicateSettlements,
    historyCutoffMismatches,
    configMismatches,
    futureLeakageDetected,
    futureLeakageDetails,
    monotonicSequenceVerified,
    warmupOffsetDetected,
    competitorAlignment: {
      allEvaluationsAligned: unalignedSpins.length === 0,
      unalignedSpins,
    },
    isCleanAndValid,
    summary,
  };
}

/**
 * Storage helpers.
 */
export function loadColorPhase3ValidationRun(): ColorP3ValidationRun | null {
  try {
    const raw = localStorage.getItem(COLOR_P3_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ColorP3ValidationRun;
  } catch (e) {
    console.error('Failed to load Color Phase-3 validation run from localStorage:', e);
    return null;
  }
}

export function saveColorPhase3ValidationRun(run: ColorP3ValidationRun): void {
  try {
    localStorage.setItem(COLOR_P3_STORAGE_KEY, JSON.stringify(run));
  } catch (e) {
    console.error('Failed to save Color Phase-3 validation run to localStorage:', e);
  }
}

export function exportColorPhase3ValidationAsJson(run: ColorP3ValidationRun): string {
  return JSON.stringify(run, null, 2);
}

export function exportColorPhase3ValidationAsCsv(run: ColorP3ValidationRun): string {
  const headers = [
    'spinNumber',
    'actualPocket',
    'actualColor',
    'phase1Prediction',
    'phase1Result',
    'baseline50Prediction',
    'baseline50Result',
    'phase2Prediction',
    'phase2Result',
    'phase3Prediction',
    'phase3Signal',
    'phase3Probability',
    'phase3Uncertainty',
    'phase3Result',
    'settledAt',
  ];

  const rows = run.evaluations.map((e) => [
    e.spinNumber,
    e.actualPocket,
    e.actualColor,
    e.phase1Prediction,
    e.phase1Result,
    e.baseline50Prediction,
    e.baseline50Result,
    e.phase2Prediction,
    e.phase2Result,
    e.phase3Prediction,
    e.phase3Signal,
    e.phase3Probability,
    e.phase3Uncertainty,
    e.phase3Result,
    e.settledAt,
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function exportColorPhase3SummaryMarkdown(run: ColorP3ValidationRun): string {
  return `# Color Phase-3 Blind Validation Summary
**Run ID:** \`${run.id}\`
**Engine Version:** \`${run.engineVersion}\`
**Config Hash:** \`${run.configHash}\`
**Evaluations:** ${run.evaluations.length} / ${run.totalOpportunities}
**Brier Score:** ${run.brierScore}

## Competitor Performance
| Engine | Predictions | Hits | Misses | No Signal | Accuracy | Coverage | Diff vs Ref (pp) | Wilson 95% CI |
|---|---|---|---|---|---|---|---|---|
| Phase-1 | ${run.phase1Stats.predictions} | ${run.phase1Stats.hits} | ${run.phase1Stats.misses} | ${run.phase1Stats.noSignalCount} | ${(run.phase1Stats.accuracy * 100).toFixed(2)}% | ${(run.phase1Stats.coverage * 100).toFixed(2)}% | ${run.phase1Stats.diffVsReferencePp > 0 ? '+' : ''}${run.phase1Stats.diffVsReferencePp}% | [${(run.phase1Stats.wilsonCi95[0] * 100).toFixed(2)}%, ${(run.phase1Stats.wilsonCi95[1] * 100).toFixed(2)}%] |
| Baseline50 | ${run.baseline50Stats.predictions} | ${run.baseline50Stats.hits} | ${run.baseline50Stats.misses} | ${run.baseline50Stats.noSignalCount} | ${(run.baseline50Stats.accuracy * 100).toFixed(2)}% | ${(run.baseline50Stats.coverage * 100).toFixed(2)}% | ${run.baseline50Stats.diffVsReferencePp > 0 ? '+' : ''}${run.baseline50Stats.diffVsReferencePp}% | [${(run.baseline50Stats.wilsonCi95[0] * 100).toFixed(2)}%, ${(run.baseline50Stats.wilsonCi95[1] * 100).toFixed(2)}%] |
| Phase-2 | ${run.phase2Stats.predictions} | ${run.phase2Stats.hits} | ${run.phase2Stats.misses} | ${run.phase2Stats.noSignalCount} | ${(run.phase2Stats.accuracy * 100).toFixed(2)}% | ${(run.phase2Stats.coverage * 100).toFixed(2)}% | ${run.phase2Stats.diffVsReferencePp > 0 ? '+' : ''}${run.phase2Stats.diffVsReferencePp}% | [${(run.phase2Stats.wilsonCi95[0] * 100).toFixed(2)}%, ${(run.phase2Stats.wilsonCi95[1] * 100).toFixed(2)}%] |
| Phase-3 | ${run.phase3Stats.predictions} | ${run.phase3Stats.hits} | ${run.phase3Stats.misses} | ${run.phase3Stats.noSignalCount} | ${(run.phase3Stats.accuracy * 100).toFixed(2)}% | ${(run.phase3Stats.coverage * 100).toFixed(2)}% | ${run.phase3Stats.diffVsReferencePp > 0 ? '+' : ''}${run.phase3Stats.diffVsReferencePp}% | [${(run.phase3Stats.wilsonCi95[0] * 100).toFixed(2)}%, ${(run.phase3Stats.wilsonCi95[1] * 100).toFixed(2)}%] |

## Phase-3 Signal Level Breakdown
- **High Evidence:** ${run.phase3SignalBreakdown.highEvidence.predictions} predictions, ${run.phase3SignalBreakdown.highEvidence.hits} hits (${(run.phase3SignalBreakdown.highEvidence.accuracy * 100).toFixed(2)}%)
- **Moderate Evidence:** ${run.phase3SignalBreakdown.moderateEvidence.predictions} predictions, ${run.phase3SignalBreakdown.moderateEvidence.hits} hits (${(run.phase3SignalBreakdown.moderateEvidence.accuracy * 100).toFixed(2)}%)
- **Low Evidence:** ${run.phase3SignalBreakdown.lowEvidence.predictions} predictions, ${run.phase3SignalBreakdown.lowEvidence.hits} hits (${(run.phase3SignalBreakdown.lowEvidence.accuracy * 100).toFixed(2)}%)
- **No Signal:** ${run.phase3SignalBreakdown.noSignal.count} times
`;
}
