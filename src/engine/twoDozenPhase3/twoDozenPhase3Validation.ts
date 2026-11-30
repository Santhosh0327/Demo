import { SpinItem, WheelType } from '../../types/roulette';
import { normalizePocket } from '../../utils/candidateDiff';
import {
  DozenId,
  DozenPair,
  getPocketDozen,
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  TWO_DOZEN_BREAK_EVEN_REFERENCE,
  TWO_DOZEN_PHASE3_CONFIG_HASH,
  TWO_DOZEN_PHASE3_VERSION,
  TwoDozenPhase3Checkpoint,
  TwoDozenPhase3PredictionCycle,
  TwoDozenPhase3SettlementRecord,
  TwoDozenPhase3ValidationRun,
  CalibrationBucket,
  PairPerformanceRecord,
} from './twoDozenPhase3Types';
import { computeTwoDozenPhase3PredictionCycle } from './excludedDozenEngine';

export const TWO_DOZEN_PHASE3_STORAGE_KEY = 'two_dozen_phase3_blind_validation_run';

const CHECKPOINT_MILESTONES = [25, 50, 100, 200, 300, 500];

/**
 * Calculates 95% Wilson Score Confidence Interval.
 */
export function calculateWilsonConfidenceInterval(
  hits: number,
  n: number,
  z: number = 1.96
): [number, number] {
  if (n <= 0) return [0, 0];
  const p = hits / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;

  const lower = Math.max(0, Math.round((center - margin) * 10000) / 100);
  const upper = Math.min(100, Math.round((center + margin) * 10000) / 100);
  return [lower, upper];
}

/**
 * Creates initial empty calibration buckets.
 */
function createInitialCalibrationBuckets(): CalibrationBucket[] {
  return [
    { range: '0-20%', minConfidence: 0, maxConfidence: 20, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '20-40%', minConfidence: 20, maxConfidence: 40, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '40-60%', minConfidence: 40, maxConfidence: 60, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '60-80%', minConfidence: 60, maxConfidence: 80, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
    { range: '80-100%', minConfidence: 80, maxConfidence: 100, total: 0, hits: 0, misses: 0, empiricalHitRate: 0 },
  ];
}

/**
 * Creates initial pair stats dictionary.
 */
function createInitialPairStats(): Record<DozenPair, PairPerformanceRecord> {
  const baseRate = RAW_TWO_DOZEN_COVERAGE_REFERENCE * 100;
  return {
    'D1+D2': { pair: 'D1+D2', total: 0, hits: 0, misses: 0, hitRate: 0, baseline: baseRate, liftPp: 0, ci95: [0, 0] },
    'D1+D3': { pair: 'D1+D3', total: 0, hits: 0, misses: 0, hitRate: 0, baseline: baseRate, liftPp: 0, ci95: [0, 0] },
    'D2+D3': { pair: 'D2+D3', total: 0, hits: 0, misses: 0, hitRate: 0, baseline: baseRate, liftPp: 0, ci95: [0, 0] },
  };
}

/**
 * Creates a brand-new Phase 3 Two-Dozen validation run strictly starting at 0 spins.
 */
export function createNewTwoDozenPhase3ValidationRun(
  sessionId: string,
  historyCountBeforeStart: number = 0
): TwoDozenPhase3ValidationRun {
  const timestamp = Date.now();
  const validationRunId = `val_p3_2d_${timestamp}_${Math.random().toString(36).substring(2, 8)}`;

  return {
    validationRunId,
    status: 'ACTIVE',
    createdAt: timestamp,
    startedAtSpinIndex: historyCountBeforeStart,
    historyCountBeforeStart,
    isConfigLocked: true,

    engineVersion: TWO_DOZEN_PHASE3_VERSION,
    configHash: TWO_DOZEN_PHASE3_CONFIG_HASH,

    records: [],
    pendingPreSpinSnapshot: null,
    checkpoints: [],

    totalSpins: 0,
    predictionsIssued: 0,
    abstentionsCount: 0,
    coverageRate: 0,

    hits: 0,
    misses: 0,
    conditionalHitRate: 0,
    liftVsRawReference: 0,
    liftVsBreakEven: 0,
    ci95: [0, 0],

    currentHitStreak: 0,
    currentMissStreak: 0,
    longestHitStreak: 0,
    longestMissStreak: 0,

    strongCount: 0,
    strongHits: 0,
    strongHitRate: 0,

    mediumCount: 0,
    mediumHits: 0,
    mediumHitRate: 0,

    weakCount: 0,
    weakHits: 0,
    weakHitRate: 0,

    noSignalCount: 0,
    zeroCount: 0,

    pairStats: createInitialPairStats(),
    calibrationBuckets: createInitialCalibrationBuckets(),
  };
}

/**
 * Freezes a pre-spin prediction snapshot strictly before the actual spin is known.
 */
export function freezeTwoDozenPhase3PreSpinSnapshot(
  run: TwoDozenPhase3ValidationRun,
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): TwoDozenPhase3PredictionCycle {
  // Extract prior settled exclusions to feed Family I (Exclusion Memory)
  const priorSettledExclusions = run.records.map((r) => ({
    excludedDozen: r.preSpinSnapshot.bestExcludedDozen,
    actualDozen: r.actualDozen,
  }));

  const snapshot = computeTwoDozenPhase3PredictionCycle(
    spins,
    wheelType,
    priorSettledExclusions,
    run.validationRunId
  );

  run.pendingPreSpinSnapshot = snapshot;
  return snapshot;
}

/**
 * Settles a validation spin against the pre-spin frozen snapshot.
 */
export function settleTwoDozenPhase3Spin(
  run: TwoDozenPhase3ValidationRun,
  actualNumberStr: string,
  spinIndex: number
): TwoDozenPhase3SettlementRecord {
  const normStr = normalizePocket(actualNumberStr);
  const actualNumber = parseInt(normStr, 10);
  const validationSpinNumber = run.records.length + 1;

  // Duplicate settlement protection
  const existingRecord = run.records.find((r) => r.validationSpinNumber === validationSpinNumber || r.spinIndex === spinIndex);
  if (existingRecord) {
    throw new Error(`[DUPLICATE SETTLEMENT] Spin #${validationSpinNumber} (spinIndex #${spinIndex}) has already been settled in run ${run.validationRunId}!`);
  }

  // Pre-spin snapshot requirement
  let preSpinSnapshot = run.pendingPreSpinSnapshot;
  if (!preSpinSnapshot) {
    // If no pre-spin snapshot was explicitly frozen, construct one defensively from current state
    preSpinSnapshot = computeTwoDozenPhase3PredictionCycle([], 'European', [], run.validationRunId);
  }

  const actualDozen = getPocketDozen(actualNumber);
  const isActualZero = actualNumber === 0;

  let isHit = false;
  let isMiss = false;
  let isActionable = false;
  let isAbstained = false;
  let actualDozenRank: 'SELECTED_HIGH_CONF' | 'SELECTED_SECOND' | 'EXCLUDED' | 'ZERO';
  let exclusionEvaluation: 'CORRECT_EXCLUSION' | 'INCORRECT_EXCLUSION' | 'ZERO_OUTCOME' | 'ABSTAINED';

  if (isActualZero) {
    actualDozenRank = 'ZERO';
    exclusionEvaluation = 'ZERO_OUTCOME';
    run.zeroCount++;
    if (preSpinSnapshot.selectedPair !== null) {
      isActionable = true;
      isMiss = true;
      isHit = false;
    } else {
      isAbstained = true;
    }
  } else if (actualDozen !== null) {
    if (preSpinSnapshot.selectedPair === null) {
      // Abstained
      isAbstained = true;
      actualDozenRank = actualDozen === preSpinSnapshot.bestExcludedDozen ? 'EXCLUDED' : 'SELECTED_HIGH_CONF';
      exclusionEvaluation = 'ABSTAINED';
    } else {
      isActionable = true;
      const [firstD, secondD] = preSpinSnapshot.selectedDozens;
      if (actualDozen === firstD) {
        isHit = true;
        isMiss = false;
        actualDozenRank = 'SELECTED_HIGH_CONF';
        exclusionEvaluation = 'CORRECT_EXCLUSION';
      } else if (actualDozen === secondD) {
        isHit = true;
        isMiss = false;
        actualDozenRank = 'SELECTED_SECOND';
        exclusionEvaluation = 'CORRECT_EXCLUSION';
      } else {
        // Landed in excluded dozen!
        isHit = false;
        isMiss = true;
        actualDozenRank = 'EXCLUDED';
        exclusionEvaluation = 'INCORRECT_EXCLUSION';
      }
    }
  } else {
    actualDozenRank = 'ZERO';
    exclusionEvaluation = 'ZERO_OUTCOME';
    isAbstained = true;
  }

  const record: TwoDozenPhase3SettlementRecord = {
    validationRunId: run.validationRunId,
    validationSpinNumber,
    spinIndex,
    timestamp: Date.now(),
    actualNumber,
    actualDozen: isActualZero ? 'ZERO' : actualDozen!,
    preSpinSnapshot,
    isActionable,
    isAbstained,
    isHit,
    isMiss,
    actualDozenRank,
    exclusionEvaluation,
    historyHash: preSpinSnapshot.historyHash,
    configHash: run.configHash,
    engineVersion: run.engineVersion,
  };

  run.records.push(record);
  run.totalSpins = run.records.length;

  if (isActionable) {
    run.predictionsIssued++;
    if (isHit) {
      run.hits++;
      run.currentHitStreak++;
      run.currentMissStreak = 0;
      if (run.currentHitStreak > run.longestHitStreak) {
        run.longestHitStreak = run.currentHitStreak;
      }
    } else if (isMiss) {
      run.misses++;
      run.currentMissStreak++;
      run.currentHitStreak = 0;
      if (run.currentMissStreak > run.longestMissStreak) {
        run.longestMissStreak = run.currentMissStreak;
      }
    }

    // Update pair performance
    const pair = preSpinSnapshot.selectedPair!;
    const pStats = run.pairStats[pair];
    pStats.total++;
    if (isHit) pStats.hits++;
    else if (isMiss) pStats.misses++;
    pStats.hitRate = Math.round((pStats.hits / pStats.total) * 10000) / 100;
    pStats.liftPp = Math.round((pStats.hitRate - (RAW_TWO_DOZEN_COVERAGE_REFERENCE * 100)) * 100) / 100;
    pStats.ci95 = calculateWilsonConfidenceInterval(pStats.hits, pStats.total);

    // Update signal quality breakdown
    const sqLabel = preSpinSnapshot.signalQuality.label;
    if (sqLabel === 'STRONG') {
      run.strongCount++;
      if (isHit) run.strongHits++;
      run.strongHitRate = Math.round((run.strongHits / run.strongCount) * 10000) / 100;
    } else if (sqLabel === 'MEDIUM') {
      run.mediumCount++;
      if (isHit) run.mediumHits++;
      run.mediumHitRate = Math.round((run.mediumHits / run.mediumCount) * 10000) / 100;
    } else if (sqLabel === 'WEAK') {
      run.weakCount++;
      if (isHit) run.weakHits++;
      run.weakHitRate = Math.round((run.weakHits / run.weakCount) * 10000) / 100;
    }

    // Update calibration bucket
    const conf = preSpinSnapshot.confidenceScore;
    const bucket = run.calibrationBuckets.find(
      (b) => conf >= b.minConfidence && (conf < b.maxConfidence || (conf === 100 && b.maxConfidence === 100))
    );
    if (bucket) {
      bucket.total++;
      if (isHit) bucket.hits++;
      else if (isMiss) bucket.misses++;
      bucket.empiricalHitRate = Math.round((bucket.hits / bucket.total) * 10000) / 100;
    }
  } else {
    run.abstentionsCount++;
    run.noSignalCount++;
  }

  // Running rates
  run.coverageRate = Math.round((run.predictionsIssued / run.totalSpins) * 10000) / 100;
  run.conditionalHitRate = run.predictionsIssued > 0
    ? Math.round((run.hits / run.predictionsIssued) * 10000) / 100
    : 0;
  run.liftVsRawReference = Math.round((run.conditionalHitRate - (RAW_TWO_DOZEN_COVERAGE_REFERENCE * 100)) * 100) / 100;
  run.liftVsBreakEven = Math.round((run.conditionalHitRate - (TWO_DOZEN_BREAK_EVEN_REFERENCE * 100)) * 100) / 100;
  run.ci95 = calculateWilsonConfidenceInterval(run.hits, run.predictionsIssued);

  // Checkpoints
  if (CHECKPOINT_MILESTONES.includes(run.totalSpins)) {
    const cp: TwoDozenPhase3Checkpoint = {
      milestone: run.totalSpins,
      timestamp: Date.now(),
      totalSpins: run.totalSpins,
      predictionsIssued: run.predictionsIssued,
      abstentions: run.abstentionsCount,
      coverageRate: run.coverageRate,

      allSpinsHits: run.hits,
      allSpinsMisses: run.totalSpins - run.hits,
      allSpinsHitRate: Math.round((run.hits / run.totalSpins) * 10000) / 100,

      conditionalHits: run.hits,
      conditionalMisses: run.misses,
      conditionalHitRate: run.conditionalHitRate,
      liftVsRawReference: run.liftVsRawReference,
      liftVsBreakEven: run.liftVsBreakEven,
      confidenceInterval95: run.ci95,

      strongHits: run.strongHits,
      strongTotal: run.strongCount,
      strongHitRate: run.strongHitRate,

      mediumHits: run.mediumHits,
      mediumTotal: run.mediumCount,
      mediumHitRate: run.mediumHitRate,

      weakHits: run.weakHits,
      weakTotal: run.weakCount,
      weakHitRate: run.weakHitRate,

      zeroCount: run.zeroCount,
    };
    run.checkpoints.push(cp);
  }

  // Clear pending snapshot
  run.pendingPreSpinSnapshot = null;

  return record;
}

/**
 * Saves Phase 3 Validation Run to localStorage.
 */
export function saveTwoDozenPhase3ValidationRun(run: TwoDozenPhase3ValidationRun): void {
  try {
    localStorage.setItem(TWO_DOZEN_PHASE3_STORAGE_KEY, JSON.stringify(run));
  } catch (e) {
    console.error('[TwoDozenPhase3] Failed to save validation run to localStorage', e);
  }
}

/**
 * Loads Phase 3 Validation Run from localStorage.
 */
export function loadTwoDozenPhase3ValidationRun(): TwoDozenPhase3ValidationRun | null {
  try {
    const raw = localStorage.getItem(TWO_DOZEN_PHASE3_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as TwoDozenPhase3ValidationRun;
  } catch (e) {
    console.error('[TwoDozenPhase3] Failed to load validation run from localStorage', e);
    return null;
  }
}

/**
 * Exports validation run as JSON string.
 */
export function exportTwoDozenPhase3ValidationAsJson(run: TwoDozenPhase3ValidationRun): string {
  return JSON.stringify(run, null, 2);
}

/**
 * Exports validation run as CSV string.
 */
export function exportTwoDozenPhase3ValidationAsCsv(run: TwoDozenPhase3ValidationRun): string {
  const headers = [
    'validationRunId',
    'validationSpinNumber',
    'spinIndex',
    'timestamp',
    'actualNumber',
    'actualDozen',
    'historyHash',
    'configHash',
    'predictionId',
    'excludedDozen',
    'selectedPair',
    'excludeScoreD1',
    'excludeScoreD2',
    'excludeScoreD3',
    'signalQuality',
    'confidenceScore',
    'regime',
    'entropy',
    'horizonAgreement',
    'effectiveIndependentFamilies',
    'isActionable',
    'isAbstained',
    'isHit',
    'isMiss',
    'actualDozenRank',
    'exclusionEvaluation',
  ];

  const rows = run.records.map((r) => {
    const snap = r.preSpinSnapshot;
    return [
      r.validationRunId,
      r.validationSpinNumber,
      r.spinIndex,
      r.timestamp,
      r.actualNumber,
      r.actualDozen,
      r.historyHash,
      r.configHash,
      snap.predictionId,
      snap.bestExcludedDozen,
      snap.selectedPair || 'NO_SIGNAL',
      snap.excludeScoreD1,
      snap.excludeScoreD2,
      snap.excludeScoreD3,
      snap.signalQuality.label,
      snap.confidenceScore,
      snap.regime,
      Math.round(snap.entropy * 1000) / 1000,
      Math.round(snap.horizonConsensus.horizonAgreement * 100) / 100,
      snap.effectiveIndependentFamilies,
      r.isActionable ? 1 : 0,
      r.isAbstained ? 1 : 0,
      r.isHit ? 1 : 0,
      r.isMiss ? 1 : 0,
      r.actualDozenRank,
      r.exclusionEvaluation,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Exports validation run as Summary Markdown string.
 */
export function exportTwoDozenPhase3SummaryMarkdown(run: TwoDozenPhase3ValidationRun): string {
  return `# Two-Dozen Phase-3 Blind Validation Summary

## Run Metadata
- **Validation Run ID**: \`${run.validationRunId}\`
- **Engine Version**: \`${run.engineVersion}\`
- **Config Hash**: \`${run.configHash}\`
- **Status**: ${run.status}
- **Total Spins**: ${run.totalSpins}
- **Predictions Issued**: ${run.predictionsIssued} (${run.coverageRate}% Coverage)
- **Abstentions (NO_SIGNAL)**: ${run.abstentionsCount}
- **Zero Outcomes**: ${run.zeroCount}

## Performance Summary
| Metric | Observed | Raw Reference (24/37) | Break-Even (2/3) | Lift vs Raw |
|---|---|---|---|---|
| **Conditional Hit Rate** | **${run.conditionalHitRate.toFixed(2)}%** | 64.86% | 66.67% | **${run.liftVsRawReference >= 0 ? '+' : ''}${run.liftVsRawReference.toFixed(2)} pp** |
| **All-Spins Hit Rate** | **${run.totalSpins > 0 ? ((run.hits / run.totalSpins) * 100).toFixed(2) : '0.00'}%** | 64.86% | 66.67% | ${(run.totalSpins > 0 ? (run.hits / run.totalSpins) * 100 - 64.86 : 0).toFixed(2)} pp |
| **95% Wilson CI** | [${run.ci95[0].toFixed(2)}%, ${run.ci95[1].toFixed(2)}%] | - | - | - |
| **Hits / Misses** | ${run.hits} Hits / ${run.misses} Misses | - | - | - |

## Signal Quality Breakdown
| Label | Count | Hits | Misses | Hit Rate |
|---|---|---|---|---|
| **STRONG** | ${run.strongCount} | ${run.strongHits} | ${run.strongCount - run.strongHits} | ${run.strongHitRate.toFixed(2)}% |
| **MEDIUM** | ${run.mediumCount} | ${run.mediumHits} | ${run.mediumCount - run.mediumHits} | ${run.mediumHitRate.toFixed(2)}% |
| **WEAK** | ${run.weakCount} | ${run.weakHits} | ${run.weakCount - run.weakHits} | ${run.weakHitRate.toFixed(2)}% |
| **NO_SIGNAL** | ${run.noSignalCount} | - | - | Abstention |

## Pair Breakdown
| Pair | Total | Hits | Misses | Hit Rate | Lift vs 64.86% | 95% CI |
|---|---|---|---|---|---|---|
| **D1+D2** | ${run.pairStats['D1+D2'].total} | ${run.pairStats['D1+D2'].hits} | ${run.pairStats['D1+D2'].misses} | ${run.pairStats['D1+D2'].hitRate.toFixed(2)}% | ${run.pairStats['D1+D2'].liftPp >= 0 ? '+' : ''}${run.pairStats['D1+D2'].liftPp.toFixed(2)} pp | [${run.pairStats['D1+D2'].ci95[0]}%, ${run.pairStats['D1+D2'].ci95[1]}%] |
| **D1+D3** | ${run.pairStats['D1+D3'].total} | ${run.pairStats['D1+D3'].hits} | ${run.pairStats['D1+D3'].misses} | ${run.pairStats['D1+D3'].hitRate.toFixed(2)}% | ${run.pairStats['D1+D3'].liftPp >= 0 ? '+' : ''}${run.pairStats['D1+D3'].liftPp.toFixed(2)} pp | [${run.pairStats['D1+D3'].ci95[0]}%, ${run.pairStats['D1+D3'].ci95[1]}%] |
| **D2+D3** | ${run.pairStats['D2+D3'].total} | ${run.pairStats['D2+D3'].hits} | ${run.pairStats['D2+D3'].misses} | ${run.pairStats['D2+D3'].hitRate.toFixed(2)}% | ${run.pairStats['D2+D3'].liftPp >= 0 ? '+' : ''}${run.pairStats['D2+D3'].liftPp.toFixed(2)} pp | [${run.pairStats['D2+D3'].ci95[0]}%, ${run.pairStats['D2+D3'].ci95[1]}%] |

## Checkpoint Milestones
${run.checkpoints.length === 0 ? '_No checkpoints reached yet._' : run.checkpoints.map((cp) => `
### Milestone: ${cp.milestone} Spins
- **Predictions Issued**: ${cp.predictionsIssued} / ${cp.milestone} (${cp.coverageRate.toFixed(2)}%)
- **Conditional Hit Rate**: ${cp.conditionalHitRate.toFixed(2)}% (Lift: ${cp.liftVsRawReference >= 0 ? '+' : ''}${cp.liftVsRawReference.toFixed(2)} pp)
- **Strong Hit Rate**: ${cp.strongTotal > 0 ? cp.strongHitRate.toFixed(2) : 'N/A'}% (${cp.strongHits}/${cp.strongTotal})
- **Medium Hit Rate**: ${cp.mediumTotal > 0 ? cp.mediumHitRate.toFixed(2) : 'N/A'}% (${cp.mediumHits}/${cp.mediumTotal})
- **Zero Outcomes**: ${cp.zeroCount}
`).join('\n')}
`;
}
