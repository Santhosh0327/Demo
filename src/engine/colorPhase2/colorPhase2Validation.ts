import { SpinItem } from '../../types/roulette';
import { computeColorPredictionCycle } from '../colorPrediction/colorPredictionEngine';
import {
  COLOR_P2_CONFIG_HASH,
  COLOR_P2_DIAGNOSTIC_STORAGE_KEY,
  COLOR_P2_STORAGE_KEY,
  COLOR_P2_VERSION,
  ColorP2Checkpoint,
  ColorP2EvaluationRecord,
  ColorP2IntegrityReport,
  ColorP2PredictionCycle,
  ColorP2ValidationRun,
  CompetitorEvaluationResult,
  CompetitorStats,
  getPocketColor,
  Phase2SignalBreakdown,
  PredictedColor,
  RAW_EUROPEAN_COLOR_PROBABILITY,
  RouletteColor,
} from './colorPhase2Types';
import { computeMajority50Baseline } from './colorPhase2Baseline50';
import { computeColorPhase2Candidate } from './colorPhase2CandidateEngine';
import {
  calculateWilsonConfidenceInterval,
  computeColorP2HistoryHash,
  createInitialCompetitorStats,
  createInitialSignalBreakdown,
} from './colorPhase2Utils';

const CHECKPOINT_MILESTONES: (25 | 50 | 100 | 200)[] = [25, 50, 100, 200];

/**
 * Creates a brand new, completely isolated Color Phase-2 Blind Validation Run.
 * STRICT REQUIREMENT: Starts fresh at 0 predictions, 0 HIT, 0 MISS, 0 NO_SIGNAL.
 * Historical dataset (~1,212 spins across 5 tables) is research/context only.
 */
export function createNewColorPhase2ValidationRun(
  sessionId: string = 'default',
  historyCountBeforeStart: number = 0,
  spinsAtStart: SpinItem[] = []
): ColorP2ValidationRun {
  const timestamp = Date.now();
  const runId = `val_color_p2_${timestamp}_${Math.random().toString(36).substring(2, 8)}`;
  const startingHistoryHash = computeColorP2HistoryHash(spinsAtStart);

  return {
    id: runId,
    startedAt: timestamp,
    status: 'ACTIVE',

    engineVersion: COLOR_P2_VERSION,
    configHash: COLOR_P2_CONFIG_HASH,
    isConfigLocked: true,

    startingHistoryLength: historyCountBeforeStart,
    startingHistoryHash,
    totalOpportunities: 0,
    notes:
      'Color Phase-2 Blind Validation experiment comparing Phase-1, 50-Spin Baseline, and Phase-2 Cross-Table Candidate in parallel.',

    predictionCycles: [],
    evaluations: [],
    pendingCycle: null,
    checkpoints: [],

    phase1Stats: createInitialCompetitorStats(),
    baseline50Stats: createInitialCompetitorStats(),
    phase2Stats: createInitialCompetitorStats(),
    phase2SignalBreakdown: createInitialSignalBreakdown(),
  };
}

/**
 * Generates and freezes the Pre-Spin Prediction Cycle for target spin N+1.
 * Must be executed and persisted strictly BEFORE the actual outcome of spin N+1 is known.
 * Uses exact pre-spin history cutoff ending at spin N.
 */
export function freezeColorPhase2PreSpinCycle(
  run: ColorP2ValidationRun,
  spins: SpinItem[]
): ColorP2PredictionCycle {
  if (run.status !== 'ACTIVE') {
    throw new Error('Cannot freeze pre-spin cycle on an inactive Color Phase-2 validation run');
  }

  const spinNumber = run.evaluations.length + 1;
  const historyLength = spins.length;
  const targetHistoryIndex = historyLength + 1;
  const historyHash = computeColorP2HistoryHash(spins);
  const createdAt = Date.now();
  const cycleId = `p2_cycle_${run.id}_spin_${spinNumber}_${createdAt}`;

  // 1. Competitor A — Existing frozen Color Phase-1 Engine (evaluated strictly on pre-spin history)
  const p1Snapshot = computeColorPredictionCycle(
    spins,
    run.id,
    spinNumber,
    [] // Fresh validation run: no retrospective evaluations passed
  );

  // 2. Competitor B — 50-Spin Majority Baseline (evaluated strictly on pre-spin history)
  const baselineOutput = computeMajority50Baseline(spins, `b50_${run.id}`);

  // 3. Competitor C — Phase-2 Cross-Table Candidate Engine (evaluated strictly on pre-spin history)
  const phase2Output = computeColorPhase2Candidate(spins, `p2cand_${run.id}`);

  const cycle: ColorP2PredictionCycle = {
    id: cycleId,
    validationRunId: run.id,
    spinNumber,
    targetHistoryIndex,
    createdAt,

    historyLength,
    historyHash,
    isFrozen: true,

    phase1Prediction: p1Snapshot.predictedColor,
    baseline50Prediction: baselineOutput.prediction,
    phase2Prediction: phase2Output.prediction,

    phase1Signal: p1Snapshot.signalQuality.label,
    phase2Signal: phase2Output.signal,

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

    engineVersions: {
      phase1: p1Snapshot.engineVersion,
      baseline50: '1.0.0-majority50',
      phase2: COLOR_P2_VERSION,
    },
    configHashes: {
      phase1: p1Snapshot.configHash,
      baseline50: 'baseline50_majority_simple',
      phase2: COLOR_P2_CONFIG_HASH,
    },
  };

  run.pendingCycle = cycle;
  return cycle;
}

/**
 * Settles a frozen prediction cycle against the actual incoming roulette pocket.
 * Enforces:
 * - Cycle must exist before settlement (no post-hoc prediction).
 * - Target spinNumber cannot already be settled (no duplicate settlement).
 * - Exact European roulette zero settlement:
 *   - If RED or BLACK was predicted and actual = 0 -> MISS
 *   - If NO_SIGNAL was predicted -> NOT_EVALUATED
 */
export function settleColorPhase2Spin(
  run: ColorP2ValidationRun,
  actualPocketStr: string | number,
  spinNumber?: number
): ColorP2EvaluationRecord {
  if (run.status !== 'ACTIVE') {
    throw new Error('Cannot settle spin on an inactive Color Phase-2 validation run');
  }

  const targetSpinNumber =
    spinNumber !== undefined
      ? spinNumber
      : run.pendingCycle
      ? run.pendingCycle.spinNumber
      : run.evaluations.length + 1;

  // Prevent duplicate settlement for validationRunId + spinNumber
  const alreadySettled = run.evaluations.some(
    (e) => e.validationRunId === run.id && e.spinNumber === targetSpinNumber
  );
  if (alreadySettled) {
    throw new Error(
      `[DUPLICATE SETTLEMENT REJECTED] Spin #${targetSpinNumber} already settled in run ${run.id}`
    );
  }

  // Must have a pending frozen cycle for this spinNumber
  let cycle = run.pendingCycle;
  if (!cycle || cycle.spinNumber !== targetSpinNumber) {
    // Check if an existing frozen cycle was already saved in predictionCycles
    const existing = run.predictionCycles.find((c) => c.spinNumber === targetSpinNumber);
    if (existing) {
      cycle = existing;
    } else {
      throw new Error(
        `[LIFECYCLE ERROR] No pre-spin prediction cycle frozen for spin #${targetSpinNumber} before outcome arrived!`
      );
    }
  }

  const actualPocket =
    typeof actualPocketStr === 'string' ? parseInt(actualPocketStr, 10) : actualPocketStr;
  const actualColor: RouletteColor = getPocketColor(actualPocket);
  const settledAt = Date.now();
  const evaluationId = `eval_${run.id}_spin_${targetSpinNumber}_${settledAt}`;

  // Evaluate each competitor
  const evalCompetitor = (pred: PredictedColor): CompetitorEvaluationResult => {
    if (pred === 'NO_SIGNAL') return 'NOT_EVALUATED';
    if (actualPocket === 0) return 'MISS';
    return pred === actualColor ? 'HIT' : 'MISS';
  };

  const phase1Result = evalCompetitor(cycle.phase1Prediction);
  const baseline50Result = evalCompetitor(cycle.baseline50Prediction);
  const phase2Result = evalCompetitor(cycle.phase2Prediction);

  const evaluation: ColorP2EvaluationRecord = {
    id: evaluationId,
    validationRunId: run.id,
    predictionCycleId: cycle.id,
    spinNumber: targetSpinNumber,
    actualPocket,
    actualColor,

    phase1Prediction: cycle.phase1Prediction,
    baseline50Prediction: cycle.baseline50Prediction,
    phase2Prediction: cycle.phase2Prediction,
    phase2Signal: cycle.phase2Signal,

    phase1Result,
    baseline50Result,
    phase2Result,

    settledAt,
  };

  // Add cycle to history if not present
  if (!run.predictionCycles.some((c) => c.id === cycle!.id)) {
    run.predictionCycles.push(cycle);
  }
  run.evaluations.push(evaluation);
  run.pendingCycle = null;
  run.totalOpportunities = run.evaluations.length;

  // Recompute aggregate statistics for all competitors
  recomputeColorPhase2RunStats(run);

  // Check if milestone checkpoint was reached
  checkAndRecordCheckpoint(run);

  return evaluation;
}

/**
 * Recomputes all cumulative competitor statistics and signal breakdown.
 */
export function recomputeColorPhase2RunStats(run: ColorP2ValidationRun): void {
  const totalOpportunities = run.evaluations.length;
  run.totalOpportunities = totalOpportunities;

  const buildStats = (getter: (e: ColorP2EvaluationRecord) => CompetitorEvaluationResult): CompetitorStats => {
    let hits = 0;
    let misses = 0;
    let noSignalCount = 0;

    for (const ev of run.evaluations) {
      const res = getter(ev);
      if (res === 'HIT') hits++;
      else if (res === 'MISS') misses++;
      else if (res === 'NOT_EVALUATED') noSignalCount++;
    }

    const predictions = hits + misses;
    const accuracy = predictions > 0 ? Math.round((hits / predictions) * 10000) / 100 : 0;
    const coverage =
      totalOpportunities > 0 ? Math.round((predictions / totalOpportunities) * 10000) / 100 : 0;
    const diffVsReferencePp =
      predictions > 0
        ? Math.round((accuracy - RAW_EUROPEAN_COLOR_PROBABILITY * 100) * 100) / 100
        : 0;
    const wilsonCi95 = calculateWilsonConfidenceInterval(hits, predictions);

    return {
      predictions,
      hits,
      misses,
      noSignalCount,
      accuracy,
      coverage,
      diffVsReferencePp,
      wilsonCi95,
    };
  };

  run.phase1Stats = buildStats((e) => e.phase1Result);
  run.baseline50Stats = buildStats((e) => e.baseline50Result);
  run.phase2Stats = buildStats((e) => e.phase2Result);

  // Phase-2 Signal Quality Breakdown
  const sb: Phase2SignalBreakdown = {
    strong: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    medium: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    weak: { predictions: 0, hits: 0, misses: 0, accuracy: 0 },
    noSignal: { count: 0 },
  };

  for (const ev of run.evaluations) {
    if (ev.phase2Result === 'NOT_EVALUATED' || ev.phase2Prediction === 'NO_SIGNAL') {
      sb.noSignal.count++;
    } else {
      const sig = ev.phase2Signal;
      const bucket =
        sig === 'STRONG' ? sb.strong : sig === 'MEDIUM' ? sb.medium : sb.weak;
      bucket.predictions++;
      if (ev.phase2Result === 'HIT') bucket.hits++;
      else if (ev.phase2Result === 'MISS') bucket.misses++;
    }
  }

  const calcAcc = (b: { predictions: number; hits: number; misses: number; accuracy: number }) => {
    b.accuracy = b.predictions > 0 ? Math.round((b.hits / b.predictions) * 10000) / 100 : 0;
  };
  calcAcc(sb.strong);
  calcAcc(sb.medium);
  calcAcc(sb.weak);

  run.phase2SignalBreakdown = sb;
}

/**
 * Checks for milestones (25, 50, 100, 200) and saves immutable summary if reached.
 */
export function checkAndRecordCheckpoint(run: ColorP2ValidationRun): void {
  const currentCount = run.evaluations.length;
  for (const milestone of CHECKPOINT_MILESTONES) {
    if (currentCount >= milestone) {
      const existing = run.checkpoints.find((c) => c.milestone === milestone);
      if (!existing) {
        // Deep clone current stats for immutability
        const checkpoint: ColorP2Checkpoint = {
          milestone,
          spinNumber: currentCount,
          timestamp: Date.now(),
          totalOpportunities: run.totalOpportunities,
          phase1: { ...run.phase1Stats },
          baseline50: { ...run.baseline50Stats },
          phase2: { ...run.phase2Stats },
          phase2SignalBreakdown: {
            strong: { ...run.phase2SignalBreakdown.strong },
            medium: { ...run.phase2SignalBreakdown.medium },
            weak: { ...run.phase2SignalBreakdown.weak },
            noSignal: { ...run.phase2SignalBreakdown.noSignal },
          },
          isImmutable: true,
        };
        run.checkpoints.push(checkpoint);
      }
    }
  }
}

/**
 * Undo safety for Color Phase-2 Blind Validation.
 * - Rolls back only the latest settled evaluation.
 * - Restores the exact pre-spin prediction cycle generated prior to that outcome.
 * - Does NOT regenerate old prediction using later info.
 * - If replacement result entered, caller settles the restored cycle against replacement.
 */
export function undoColorPhase2Settlement(
  run: ColorP2ValidationRun,
  spinNumberToUndo?: number
): ColorP2PredictionCycle | null {
  if (run.evaluations.length === 0) return null;

  const targetSpinNumber = spinNumberToUndo ?? run.evaluations[run.evaluations.length - 1].spinNumber;
  const evalIndex = run.evaluations.findIndex((e) => e.spinNumber === targetSpinNumber);
  if (evalIndex === -1) return null;

  // Remove the evaluation
  run.evaluations.splice(evalIndex, 1);

  // Restore the exact pre-spin prediction cycle for that spinNumber
  const matchingCycleIndex = run.predictionCycles.findIndex(
    (c) => c.spinNumber === targetSpinNumber
  );
  let restoredCycle: ColorP2PredictionCycle | null = null;
  if (matchingCycleIndex !== -1) {
    restoredCycle = run.predictionCycles[matchingCycleIndex];
    // Keep it in predictionCycles or set as pending
    run.pendingCycle = restoredCycle;
  }

  // Also remove checkpoint if count fell below milestone
  run.checkpoints = run.checkpoints.filter((cp) => cp.spinNumber <= run.evaluations.length);

  // Recompute statistics
  recomputeColorPhase2RunStats(run);

  return restoredCycle;
}

/**
 * Archives a validation run as PRE_FIX_DIAGNOSTIC.
 * Preserves all underlying evidence, cycles, and evaluations for forensic reference.
 * Prevents this run from ever merging into clean validation statistics.
 */
export function archiveColorP2RunAsDiagnostic(run: ColorP2ValidationRun): ColorP2ValidationRun {
  return {
    ...run,
    status: 'PRE_FIX_DIAGNOSTIC',
    endedAt: run.endedAt || Date.now(),
    notes:
      (run.notes ? run.notes + ' | ' : '') +
      'PRE_FIX_DIAGNOSTIC: Archived prior to clean validation reset. Forensic reference only; not clean blind evidence.',
  };
}

/**
 * LocalStorage / State Persistence helpers.
 */
export function saveColorPhase2ValidationRun(run: ColorP2ValidationRun): void {
  try {
    localStorage.setItem(COLOR_P2_STORAGE_KEY, JSON.stringify(run));
  } catch (err) {
    console.error('[ColorPhase2] Failed to save validation run to localStorage:', err);
  }
}

export function loadColorPhase2ValidationRun(): ColorP2ValidationRun | null {
  try {
    const raw = localStorage.getItem(COLOR_P2_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ColorP2ValidationRun;
    if (parsed && parsed.engineVersion === COLOR_P2_VERSION && parsed.configHash === COLOR_P2_CONFIG_HASH) {
      return parsed;
    }
  } catch (err) {
    console.error('[ColorPhase2] Failed to load validation run from localStorage:', err);
  }
  return null;
}

export function saveColorPhase2DiagnosticRun(run: ColorP2ValidationRun): void {
  try {
    localStorage.setItem(COLOR_P2_DIAGNOSTIC_STORAGE_KEY, JSON.stringify(run));
  } catch (err) {
    console.error('[ColorPhase2] Failed to save diagnostic run to localStorage:', err);
  }
}

export function loadColorPhase2DiagnosticRun(): ColorP2ValidationRun | null {
  try {
    const raw = localStorage.getItem(COLOR_P2_DIAGNOSTIC_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ColorP2ValidationRun;
  } catch (err) {
    console.error('[ColorPhase2] Failed to load diagnostic run from localStorage:', err);
  }
  return null;
}

/**
 * Strictly read-only audit function to verify current validation integrity.
 * Checks for missing cycles, missing evaluations, duplicate spin numbers,
 * double settlements, history cutoff mismatches, config mismatches, and future leakage.
 * MUST NOT modify any data.
 */
export function verifyColorPhase2Integrity(
  run: ColorP2ValidationRun,
  cycles?: ColorP2PredictionCycle[],
  evaluations?: ColorP2EvaluationRecord[],
  spins?: SpinItem[]
): ColorP2IntegrityReport {
  const allCycles = cycles && cycles.length > 0 ? cycles : run.predictionCycles;
  const allEvals = evaluations && evaluations.length > 0 ? evaluations : run.evaluations;
  const currentHistoryLength = spins ? spins.length : run.startingHistoryLength + allEvals.length;
  const freshSpinsCount = allEvals.length;
  const pendingTargetSpin = allEvals.length + 1;

  const missingCycles: number[] = [];
  const missingEvaluations: number[] = [];
  const duplicateSpinNumbers: number[] = [];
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

  // Check duplicate spin numbers in cycles
  const seenCycleSpinNumbers = new Set<number>();
  for (const c of allCycles) {
    if (seenCycleSpinNumbers.has(c.spinNumber)) {
      if (!duplicateSpinNumbers.includes(c.spinNumber)) {
        duplicateSpinNumbers.push(c.spinNumber);
      }
    }
    seenCycleSpinNumbers.add(c.spinNumber);

    // Check config hash and version on cycles
    if (
      c.configHashes.phase2 !== COLOR_P2_CONFIG_HASH ||
      c.engineVersions.phase2 !== COLOR_P2_VERSION
    ) {
      configMismatches.push({
        spinNumber: c.spinNumber,
        expectedConfigHash: COLOR_P2_CONFIG_HASH,
        actualConfigHash: c.configHashes.phase2,
      });
    }

    // Check history cutoff: cycle N must have historyLength equal to startingHistoryLength + (N - 1)
    const expectedHistLen = run.startingHistoryLength + (c.spinNumber - 1);
    if (c.historyLength !== expectedHistLen) {
      historyCutoffMismatches.push({
        spinNumber: c.spinNumber,
        expectedHistoryLength: expectedHistLen,
        actualHistoryLength: c.historyLength,
      });
    }
  }

  // Check duplicate settlements / spin numbers in evaluations
  const seenEvalSpinNumbers = new Set<number>();
  for (const ev of allEvals) {
    if (seenEvalSpinNumbers.has(ev.spinNumber)) {
      if (!duplicateSettlements.includes(ev.spinNumber)) {
        duplicateSettlements.push(ev.spinNumber);
      }
      if (!duplicateSpinNumbers.includes(ev.spinNumber)) {
        duplicateSpinNumbers.push(ev.spinNumber);
      }
    }
    seenEvalSpinNumbers.add(ev.spinNumber);

    // Check matching cycle
    const matchingCycle = allCycles.find(
      (c) => c.spinNumber === ev.spinNumber && c.validationRunId === ev.validationRunId
    );
    if (!matchingCycle) {
      missingCycles.push(ev.spinNumber);
    } else {
      // Check temporal sequence: cycle.createdAt <= ev.settledAt
      if (matchingCycle.createdAt > ev.settledAt) {
        futureLeakageDetails.push(
          `Spin #${ev.spinNumber}: Cycle timestamp (${matchingCycle.createdAt}) occurs after evaluation settledAt (${ev.settledAt})`
        );
      }
      // Check prediction snapshot alignment
      if (
        matchingCycle.phase1Prediction !== ev.phase1Prediction ||
        matchingCycle.baseline50Prediction !== ev.baseline50Prediction ||
        matchingCycle.phase2Prediction !== ev.phase2Prediction
      ) {
        unalignedSpins.push(ev.spinNumber);
      }
    }
  }

  // Check missing evaluations in sequence 1..freshSpinsCount
  for (let s = 1; s <= freshSpinsCount; s++) {
    if (!seenEvalSpinNumbers.has(s)) {
      missingEvaluations.push(s);
    }
  }

  // Pending cycle check
  const pendingCycleFrozen =
    !!run.pendingCycle &&
    run.pendingCycle.isFrozen === true &&
    run.pendingCycle.spinNumber === pendingTargetSpin;

  const futureLeakageDetected = futureLeakageDetails.length > 0;
  const isCleanAndValid =
    missingCycles.length === 0 &&
    missingEvaluations.length === 0 &&
    duplicateSpinNumbers.length === 0 &&
    duplicateSettlements.length === 0 &&
    historyCutoffMismatches.length === 0 &&
    configMismatches.length === 0 &&
    !futureLeakageDetected &&
    unalignedSpins.length === 0;

  const summary = isCleanAndValid
    ? `ALL INTEGRITY CHECKS PASS. Run ${run.id} has ${allEvals.length} settled evaluations and pending cycle for Spin #${pendingTargetSpin} frozen.`
    : `INTEGRITY ISSUES DETECTED: ${[
        missingCycles.length ? `${missingCycles.length} missing cycles` : null,
        missingEvaluations.length ? `${missingEvaluations.length} missing evaluations` : null,
        duplicateSpinNumbers.length ? `${duplicateSpinNumbers.length} duplicate spin numbers` : null,
        duplicateSettlements.length ? `${duplicateSettlements.length} duplicate settlements` : null,
        historyCutoffMismatches.length ? `${historyCutoffMismatches.length} cutoff mismatches` : null,
        configMismatches.length ? `${configMismatches.length} config mismatches` : null,
        futureLeakageDetected ? `Future leakage detected` : null,
        unalignedSpins.length ? `${unalignedSpins.length} competitor prediction misalignments` : null,
      ]
        .filter(Boolean)
        .join(', ')}`;

  return {
    runId: run.id,
    status: run.status,
    engineVersion: run.engineVersion,
    configHash: run.configHash,
    isConfigLocked: run.isConfigLocked,
    startingHistoryLength: run.startingHistoryLength,
    currentHistoryLength,
    freshSpinsCount,
    cyclesCount: allCycles.length,
    evaluationsCount: allEvals.length,
    pendingTargetSpin,
    pendingCycleFrozen,

    missingCycles,
    missingEvaluations,
    duplicateSpinNumbers,
    duplicateSettlements,
    historyCutoffMismatches,
    configMismatches,
    futureLeakageDetected,
    futureLeakageDetails,

    competitorAlignment: {
      allEvaluationsAligned: unalignedSpins.length === 0,
      unalignedSpins,
    },

    isCleanAndValid,
    summary,
  };
}

/**
 * Exports validation run data as structured JSON.
 */
export function exportColorPhase2ValidationAsJson(run: ColorP2ValidationRun): string {
  return JSON.stringify(
    {
      experiment: 'Color Phase-2 Blind Validation',
      version: run.engineVersion,
      configHash: run.configHash,
      startedAt: new Date(run.startedAt).toISOString(),
      status: run.status,
      totalOpportunities: run.totalOpportunities,
      phase1Stats: run.phase1Stats,
      baseline50Stats: run.baseline50Stats,
      phase2Stats: run.phase2Stats,
      phase2SignalBreakdown: run.phase2SignalBreakdown,
      checkpoints: run.checkpoints,
      evaluations: run.evaluations,
    },
    null,
    2
  );
}

/**
 * Exports validation run data as CSV.
 */
export function exportColorPhase2ValidationAsCsv(run: ColorP2ValidationRun): string {
  const headers = [
    'spinNumber',
    'actualPocket',
    'actualColor',
    'phase1Prediction',
    'phase1Result',
    'baseline50Prediction',
    'baseline50Result',
    'phase2Prediction',
    'phase2Signal',
    'phase2Result',
    'phase2RedScore',
    'phase2BlackScore',
    'phase2ScoreMargin',
    'activeRegime',
    'settledAt',
  ];

  const rows = run.evaluations.map((e) => {
    const cycle = run.predictionCycles.find((c) => c.spinNumber === e.spinNumber);
    const redScore = cycle?.phase2Diagnostics.redScore ?? '';
    const blackScore = cycle?.phase2Diagnostics.blackScore ?? '';
    const margin = cycle?.phase2Diagnostics.scoreMargin ?? '';
    const regime = cycle?.phase2Diagnostics.activeRegime ?? '';

    return [
      e.spinNumber,
      e.actualPocket,
      e.actualColor,
      e.phase1Prediction,
      e.phase1Result,
      e.baseline50Prediction,
      e.baseline50Result,
      e.phase2Prediction,
      e.phase2Signal,
      e.phase2Result,
      redScore,
      blackScore,
      margin,
      regime,
      new Date(e.settledAt).toISOString(),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Exports human-readable Markdown summary.
 */
export function exportColorPhase2SummaryMarkdown(run: ColorP2ValidationRun): string {
  const refPct = (RAW_EUROPEAN_COLOR_PROBABILITY * 100).toFixed(4);
  const p1 = run.phase1Stats;
  const b50 = run.baseline50Stats;
  const p2 = run.phase2Stats;
  const sb = run.phase2SignalBreakdown;

  return `# Color Phase-2 Blind Validation — Forensic Summary

- **Experiment Name:** Color Phase-2 Blind Validation
- **Engine Version:** ${run.engineVersion}
- **Config Hash:** ${run.configHash}
- **Status:** ${run.status}
- **Started At:** ${new Date(run.startedAt).toISOString()}
- **Total Opportunities:** ${run.totalOpportunities}
- **Theoretical Single-Color Reference:** ${refPct}% (18/37)

---

## 1. Parallel Competitor Performance Comparison

| Competitor | Predictions | HIT | MISS | Accuracy | Coverage | Diff vs Ref | 95% Wilson CI | NO_SIGNAL |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Phase-1 Engine** | ${p1.predictions} | ${p1.hits} | ${p1.misses} | **${p1.accuracy}%** | ${p1.coverage}% | ${p1.diffVsReferencePp > 0 ? '+' : ''}${p1.diffVsReferencePp}% | [${p1.wilsonCi95[0]}%, ${p1.wilsonCi95[1]}%] | ${p1.noSignalCount} |
| **50-Spin Baseline** | ${b50.predictions} | ${b50.hits} | ${b50.misses} | **${b50.accuracy}%** | ${b50.coverage}% | ${b50.diffVsReferencePp > 0 ? '+' : ''}${b50.diffVsReferencePp}% | [${b50.wilsonCi95[0]}%, ${b50.wilsonCi95[1]}%] | ${b50.noSignalCount} |
| **Phase-2 Candidate** | ${p2.predictions} | ${p2.hits} | ${p2.misses} | **${p2.accuracy}%** | ${p2.coverage}% | ${p2.diffVsReferencePp > 0 ? '+' : ''}${p2.diffVsReferencePp}% | [${p2.wilsonCi95[0]}%, ${p2.wilsonCi95[1]}%] | ${p2.noSignalCount} |

---

## 2. Phase-2 Signal Quality Breakdown

| Signal Level | Predictions | HIT | MISS | Accuracy |
| :--- | :---: | :---: | :---: | :---: |
| **STRONG** | ${sb.strong.predictions} | ${sb.strong.hits} | ${sb.strong.misses} | **${sb.strong.accuracy}%** |
| **MEDIUM** | ${sb.medium.predictions} | ${sb.medium.hits} | ${sb.medium.misses} | **${sb.medium.accuracy}%** |
| **WEAK** | ${sb.weak.predictions} | ${sb.weak.hits} | ${sb.weak.misses} | **${sb.weak.accuracy}%** |
| **NO_SIGNAL** | — | — | — | ${sb.noSignal.count} abstentions |

---

## 3. Checkpoint Milestones

${
  run.checkpoints.length === 0
    ? '_No checkpoints reached yet (Milestones: 25, 50, 100, 200 spins)._'
    : run.checkpoints
        .map(
          (cp) => `### Milestone ${cp.milestone} Spins
- Total Opportunities: ${cp.totalOpportunities}
- Phase-1 Accuracy: ${cp.phase1.accuracy}% (${cp.phase1.hits}/${cp.phase1.predictions})
- 50-Spin Baseline Accuracy: ${cp.baseline50.accuracy}% (${cp.baseline50.hits}/${cp.baseline50.predictions})
- Phase-2 Candidate Accuracy: ${cp.phase2.accuracy}% (${cp.phase2.hits}/${cp.phase2.predictions})
`
        )
        .join('\n')
}

---

> [!NOTE]
> This is an experimental historical/forward blind validation. No predictive edge or guaranteed accuracy is claimed.
`;
}
