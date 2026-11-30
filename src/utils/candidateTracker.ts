import { CandidateSnapshotRecord, ConsolidatedEvaluationRecord, ConsolidatedPerformanceStats, EvaluationResult, EvaluationTargetFilter, PnlConfig, PreSpinSnapshot, PredictionCycle, StreakDistribution, SpinItem, WheelType } from '../types/roulette';
import { computeAllCandidateMethods } from './candidateEngineLab';
import { buildTheoryUnion, applyUnionFilter, extractFilterNumbers } from './theoryUnion';
import { computePnlSnapshotData, evaluatePnlForSpin, computePnlSummaryStats, DEFAULT_PNL_CONFIG } from './pnlCalculator';
import { computeCombinedCategoryPrediction, evaluateCategoryPrediction, computeCategoryPerformanceStats } from './combinedCategoryEngine';
import { compareCandidateSets, CandidateSetDiff, normalizePocket } from './candidateDiff';
import { runV2PatternEngine } from './patternEngineV2';
import { computeEngineResponsivenessDiagnostics } from './responsivenessEngine';
import { computeCanonicalPredictionCycle } from './canonicalEngine';
import { DEFAULT_WEIGHTS } from './candidateEngine';

/**
 * Extracts target number array from candidate filter set.
 */
export function getNumbersForFilter(
  snapshotOrFilterNumbers:
    | CandidateSnapshotRecord
    | {
        all: string[];
        min2: string[];
        min4: string[];
        all_applicable: string[];
        top18: string[];
      }
    | null
    | undefined,
  targetFilter: EvaluationTargetFilter | string = 'top18',
  v2PatternOutput?: import('./patternEngineV2').V2PatternEngineOutput | null
): string[] {
  if (!snapshotOrFilterNumbers) return [];

  const sets = 'sets' in snapshotOrFilterNumbers ? snapshotOrFilterNumbers.sets : null;
  const filterNumbers =
    'filterNumbers' in snapshotOrFilterNumbers
      ? snapshotOrFilterNumbers.filterNumbers
      : snapshotOrFilterNumbers;

  const v2 =
    v2PatternOutput ||
    ('v2PatternOutput' in snapshotOrFilterNumbers ? snapshotOrFilterNumbers.v2PatternOutput : null);

  if (sets) {
    switch (targetFilter) {
      case 'all':
      case 'allUnion':
      case 'allunion':
        return sets.allUnion || [];
      case 'min2':
      case 'ge2':
      case 'gte2':
        return sets.ge2 || [];
      case 'min4':
      case 'ge4':
      case 'gte4':
      case 'fourplus':
        return sets.ge4 || [];
      case 'all_applicable':
      case 'allApplicable':
      case 'allapplicable':
        return sets.allApplicable || [];
      case 'ge2_families':
        return v2?.ge2FamiliesSet || sets.ge2 || [];
      case 'ge3_families':
        return v2?.ge3FamiliesSet || sets.ge4 || [];
      case 'setA':
        return v2?.setA || sets.top18 || [];
      case 'setB':
        return v2?.setB || sets.top18 || [];
      case 'setC':
        return v2?.setC || sets.top18 || [];
      case 'consensus2of3':
        return v2?.consensus2of3 || sets.top18 || [];
      case 'consensus3of3':
        return v2?.consensus3of3 || sets.top18 || [];
      case 'top18':
      default:
        return sets.top18 || [];
    }
  }

  if (!filterNumbers) {
    if ('targetNumbers' in snapshotOrFilterNumbers && Array.isArray(snapshotOrFilterNumbers.targetNumbers)) {
      return snapshotOrFilterNumbers.targetNumbers;
    }
    return [];
  }

  const all = filterNumbers.all || [];
  const min2 = filterNumbers.min2 || [];
  const min4 = filterNumbers.min4 || [];
  const all_app = filterNumbers.all_applicable || [];
  const top18 = filterNumbers.top18 || [];

  switch (targetFilter) {
    case 'all':
    case 'allUnion':
    case 'allunion':
      return all;
    case 'min2':
    case 'ge2':
    case 'gte2':
      return min2;
    case 'min4':
    case 'ge4':
    case 'gte4':
    case 'fourplus':
      return min4;
    case 'all_applicable':
    case 'allApplicable':
    case 'allapplicable':
      return all_app;
    case 'ge2_families':
      return v2?.ge2FamiliesSet || min2;
    case 'ge3_families':
      return v2?.ge3FamiliesSet || min4;
    case 'setA':
      return v2?.setA || top18;
    case 'setB':
      return v2?.setB || top18;
    case 'setC':
      return v2?.setC || top18;
    case 'consensus2of3':
      return v2?.consensus2of3 || top18;
    case 'consensus3of3':
      return v2?.consensus3of3 || top18;
    case 'top18':
    default:
      return top18;
  }
}

/**
 * Calculates Set Retention Rate: intersection(prev, curr) / prev.length
 */
export function calculateSetRetentionRate(
  previousNumbers: string[] | undefined | null,
  currentNumbers: string[] | undefined | null
): number {
  if (!previousNumbers || previousNumbers.length === 0 || !currentNumbers || currentNumbers.length === 0) {
    return 1.0;
  }
  const prevSet = new Set(previousNumbers.map(normalizePocket));
  const currSet = new Set(currentNumbers.map(normalizePocket));
  let intersectionCount = 0;
  prevSet.forEach((num) => {
    if (currSet.has(num)) intersectionCount++;
  });
  return intersectionCount / prevSet.size;
}

/**
 * Calculates consecutive miss streak distribution (1, 2, 3, 4, 5+ misses)
 */
export function calculateStreakDistribution(evaluations: ConsolidatedEvaluationRecord[]): StreakDistribution {
  let miss1Count = 0;
  let miss2Count = 0;
  let miss3Count = 0;
  let miss4Count = 0;
  let miss5PlusCount = 0;

  let currentConsecutiveMisses = 0;
  evaluations.forEach((e) => {
    if (e.result === 'MISS') {
      currentConsecutiveMisses++;
    } else if (e.result === 'HIT') {
      if (currentConsecutiveMisses > 0) {
        if (currentConsecutiveMisses === 1) miss1Count++;
        else if (currentConsecutiveMisses === 2) miss2Count++;
        else if (currentConsecutiveMisses === 3) miss3Count++;
        else if (currentConsecutiveMisses === 4) miss4Count++;
        else if (currentConsecutiveMisses >= 5) miss5PlusCount++;
      }
      currentConsecutiveMisses = 0;
    }
  });

  if (currentConsecutiveMisses > 0) {
    if (currentConsecutiveMisses === 1) miss1Count++;
    else if (currentConsecutiveMisses === 2) miss2Count++;
    else if (currentConsecutiveMisses === 3) miss3Count++;
    else if (currentConsecutiveMisses === 4) miss4Count++;
    else if (currentConsecutiveMisses >= 5) miss5PlusCount++;
  }

  return { miss1Count, miss2Count, miss3Count, miss4Count, miss5PlusCount };
}

/**
 * Calculates theory agreement distribution across current wheel pockets
 */
export function calculateAgreementDistribution(allUnionPockets: { agreementCount: number }[]): Record<number, number> {
  const dist: Record<number, number> = {};
  allUnionPockets.forEach((p) => {
    dist[p.agreementCount] = (dist[p.agreementCount] || 0) + 1;
  });
  return dist;
}

/**
 * Builds immutable PreSpinSnapshot freezing candidate sets, evaluation target & P&L plan
 */
export function buildPreSpinSnapshot(
  snapshot: CandidateSnapshotRecord,
  cycleId: string,
  variant: WheelType,
  targetSpinIndex: number,
  evaluationSource: EvaluationTargetFilter = 'top18',
  pnlConfig?: PnlConfig
): PreSpinSnapshot {
  const targetNumbers = getNumbersForFilter(snapshot.filterNumbers, evaluationSource);
  const activePnlConfig = pnlConfig || snapshot.pnlData?.config || DEFAULT_PNL_CONFIG;
  const betPlan = snapshot.betPlanSnapshot;

  return {
    snapshotId: snapshot.id,
    cycleId,
    sessionId: snapshot.sessionId,
    variant,
    targetSpinIndex,
    historyCutoff: snapshot.spinCutoffIndex,
    calculationVersion: snapshot.version,
    sets: {
      top18: snapshot.sets?.top18 || snapshot.filterNumbers.top18.map(normalizePocket),
      allUnion: snapshot.sets?.allUnion || snapshot.filterNumbers.all.map(normalizePocket),
      ge2: snapshot.sets?.ge2 || snapshot.filterNumbers.min2.map(normalizePocket),
      ge4: snapshot.sets?.ge4 || snapshot.filterNumbers.min4.map(normalizePocket),
      allApplicable: snapshot.sets?.allApplicable || snapshot.filterNumbers.all_applicable.map(normalizePocket),
    },
    evaluationTarget: {
      sourceId: evaluationSource,
      exactNumbers: targetNumbers.map(normalizePocket),
    },
    pnlPlan: {
      mode: activePnlConfig.pnlMode || 'NUMBERS_ONLY',
      enabledLegs: [
        activePnlConfig.numberLeg?.enabled ? 'number' : '',
        activePnlConfig.dozenLeg?.enabled ? 'dozen' : '',
        activePnlConfig.columnLeg?.enabled ? 'column' : '',
        activePnlConfig.colorLeg?.enabled ? 'color' : '',
      ].filter(Boolean),
      numberLeg: {
        exactNumbers: (betPlan?.numberLeg.candidateNumbers || targetNumbers).map(normalizePocket),
        stakePerNumber: betPlan?.numberLeg.stakePerNumber || 0,
        totalExposure: betPlan?.numberLeg.totalExposure || 0,
        payoutFormat: betPlan?.numberLeg.payoutFormat || 'net_winnings',
        payoutValue: betPlan?.numberLeg.payoutValue || 35,
      },
      dozenLeg: {
        selectedDozens: betPlan?.dozenLeg.selectedDozens || [],
        stakePerDozen: betPlan?.dozenLeg.stakePerDozen || 0,
        totalExposure: betPlan?.dozenLeg.totalExposure || 0,
        payoutFormat: betPlan?.dozenLeg.payoutFormat || 'net_winnings',
        payoutValue: betPlan?.dozenLeg.payoutValue || 2,
      },
      columnLeg: {
        selectedColumns: betPlan?.columnLeg.selectedColumns || [],
        stakePerColumn: betPlan?.columnLeg.stakePerColumn || 0,
        totalExposure: betPlan?.columnLeg.totalExposure || 0,
        payoutFormat: betPlan?.columnLeg.payoutFormat || 'net_winnings',
        payoutValue: betPlan?.columnLeg.payoutValue || 2,
      },
      colorLeg: {
        selectedColor: betPlan?.colorLeg.selectedColor || 'RED',
        isTieSkipped: betPlan?.colorLeg.isTieSkipped ?? true,
        colorStake: betPlan?.colorLeg.colorStake || 0,
        totalExposure: betPlan?.colorLeg.totalExposure || 0,
        payoutFormat: betPlan?.colorLeg.payoutFormat || 'net_winnings',
        payoutValue: betPlan?.colorLeg.payoutValue || 1,
      },
      payoutRules: {
        number: { payoutFormat: betPlan?.numberLeg.payoutFormat || 'net_winnings', payoutValue: betPlan?.numberLeg.payoutValue || 35 },
        dozen: { payoutFormat: betPlan?.dozenLeg.payoutFormat || 'net_winnings', payoutValue: betPlan?.dozenLeg.payoutValue || 2 },
        column: { payoutFormat: betPlan?.columnLeg.payoutFormat || 'net_winnings', payoutValue: betPlan?.columnLeg.payoutValue || 2 },
        color: { payoutFormat: betPlan?.colorLeg.payoutFormat || 'net_winnings', payoutValue: betPlan?.colorLeg.payoutValue || 1 },
      },
      totalStake: betPlan?.totalSpinExposure || 0,
    },
  };
}

/**
 * Builds an immutable candidate snapshot for a session at a specific spin cutoff.
 */
export function computeCandidateSnapshot(
  sessionId: string,
  spins: SpinItem[],
  wheelType: WheelType,
  targetFilter: EvaluationTargetFilter = 'top18',
  previousSnapshot?: CandidateSnapshotRecord | null,
  pnlConfig?: PnlConfig
): CandidateSnapshotRecord {
  const cutoffIndex = spins.length;
  const cutoffId = spins.length > 0 ? spins[spins.length - 1].id : null;
  const timestamp = Date.now();

  const allMethods = computeAllCandidateMethods(spins, wheelType);
  const v2PatternOutput = runV2PatternEngine(spins, wheelType, allMethods, cutoffIndex + 1);
  const unionResult = buildTheoryUnion(allMethods, wheelType);
  const filterNumbers = extractFilterNumbers(
    unionResult.allUnionPockets,
    unionResult.applicableTheoryCount,
    wheelType
  );
  const targetNumbers = getNumbersForFilter(filterNumbers, targetFilter, v2PatternOutput);

  // Compute filter-specific diffs independently for each view mode
  const filters: EvaluationTargetFilter[] = [
    'top18',
    'all',
    'min2',
    'min4',
    'all_applicable',
    'ge2_families',
    'ge3_families',
    'setA',
    'setB',
    'setC',
    'consensus2of3',
    'consensus3of3',
  ];
  const comparisonByFilter = {} as Record<EvaluationTargetFilter, CandidateSetDiff>;
  for (const f of filters) {
    const currF = getNumbersForFilter(filterNumbers, f, v2PatternOutput);
    const prevF = previousSnapshot?.filterNumbers ? getNumbersForFilter(previousSnapshot.filterNumbers, f, previousSnapshot.v2PatternOutput) : null;
    comparisonByFilter[f] = compareCandidateSets(prevF, currF);
  }

  // Check if candidate set changed compared to previous snapshot
  let isRecalculatedUnchanged = false;
  if (previousSnapshot && previousSnapshot.targetNumbers && previousSnapshot.targetNumbers.length > 0) {
    const prevSorted = [...previousSnapshot.targetNumbers].sort().join(',');
    const currSorted = [...targetNumbers].sort().join(',');
    if (prevSorted === currSorted && targetNumbers.length > 0) {
      isRecalculatedUnchanged = true;
    }
  }

  const newVersion = previousSnapshot ? previousSnapshot.version + 1 : 1;
  const id = `snap_${sessionId}_v${newVersion}_cut${cutoffIndex}`;
  const cycleId = `cycle_${sessionId}_target${cutoffIndex + 1}_v${newVersion}`;

  const activePnlConfig = pnlConfig || previousSnapshot?.pnlData?.config || DEFAULT_PNL_CONFIG;
  const categorySnapshot = computeCombinedCategoryPrediction(allMethods, wheelType);

  const partialSnapshot: CandidateSnapshotRecord = {
    id,
    sessionId,
    version: newVersion,
    spinCutoffIndex: cutoffIndex,
    spinCutoffId: cutoffId,
    timestamp,
    allUnionNumbers: filterNumbers.all,
    filterNumbers,
    sets: {
      top18: filterNumbers.top18.map(normalizePocket),
      likelyMiss18: filterNumbers.likelyMiss18 ? filterNumbers.likelyMiss18.map(normalizePocket) : [],
      allUnion: filterNumbers.all.map(normalizePocket),
      ge2: filterNumbers.min2.map(normalizePocket),
      ge4: filterNumbers.min4.map(normalizePocket),
      allApplicable: filterNumbers.all_applicable.map(normalizePocket),
    },
    targetFilter,
    targetNumbers,
    targetSetSize: targetNumbers.length,
    isRecalculatedUnchanged,
    comparisonByFilter,
    categorySnapshot,
    v2PatternOutput,
  };

  const pnlData = computePnlSnapshotData(
    targetNumbers,
    activePnlConfig,
    wheelType,
    partialSnapshot,
    categorySnapshot,
    targetFilter
  );

  const betPlanSnapshot = pnlData.betPlanSnapshot || null;
  const tempSnapshotRecord: CandidateSnapshotRecord = {
    ...partialSnapshot,
    pnlData,
    betPlanSnapshot,
  };

  const snapshotsHistoryForDiag = previousSnapshot ? [previousSnapshot, tempSnapshotRecord] : [tempSnapshotRecord];
  const latestSpinNum = spins.length > 0 ? spins[spins.length - 1].number : null;
  const responsivenessDiagnostics = computeEngineResponsivenessDiagnostics(snapshotsHistoryForDiag, [], latestSpinNum);

  const snapshotRecord: CandidateSnapshotRecord = {
    ...tempSnapshotRecord,
    responsivenessDiagnostics,
  };

  const preSpinSnapshot = buildPreSpinSnapshot(
    snapshotRecord,
    cycleId,
    wheelType,
    cutoffIndex + 1,
    targetFilter,
    activePnlConfig
  );

  const baseCycle = computeCanonicalPredictionCycle(
    sessionId,
    spins,
    wheelType,
    DEFAULT_WEIGHTS,
    previousSnapshot?.predictionCycle
  );

  const predictionCycle: PredictionCycle = {
    ...baseCycle,
    cycleId,
    sessionId,
    variant: wheelType,
    historyVersion: newVersion,
    historyCutoff: cutoffIndex,
    predictionSnapshotId: id,
    betPlanSnapshotId: betPlanSnapshot ? betPlanSnapshot.id : `bet_${id}`,
    targetSpinIndex: cutoffIndex + 1,
    status: 'PREDICTION_READY',
  };

  return {
    ...snapshotRecord,
    preSpinSnapshot,
    predictionCycle,
  };
}

/**
 * Evaluates a single spin result against a pre-spin candidate snapshot with strict proof checks.
 */
export function evaluateSpinAgainstSnapshot(
  spin: SpinItem,
  spinIndex: number,
  snapshot: CandidateSnapshotRecord | null,
  prevCurrentStreak: number,
  prevLongestStreak: number,
  prevCumulativePnl: number = 0,
  prevCurrentMissStreak: number = 0,
  prevLongestMissStreak: number = 0
): ConsolidatedEvaluationRecord {
  const categoryEvaluation = evaluateCategoryPrediction(
    spin.number,
    snapshot ? snapshot.categorySnapshot || null : null
  );

  // Guard 1: Missing or insufficient pre-spin snapshot (< 10 spins history)
  if (!snapshot || !snapshot.targetNumbers || snapshot.targetNumbers.length === 0) {
    return {
      id: `eval_${spin.id}`,
      sessionId: spin.sessionId,
      spinId: spin.id,
      spinNumber: spin.number,
      spinIndex,
      snapshotId: snapshot ? snapshot.id : null,
      snapshotVersion: snapshot ? snapshot.version : null,
      snapshotCutoff: snapshot ? snapshot.spinCutoffIndex : 0,
      snapshotTimestamp: snapshot ? snapshot.timestamp : 0,
      evaluatedFilter: snapshot ? snapshot.targetFilter : null,
      evaluatedNumbers: [],
      evaluatedMissNumbers: [],
      isMissHit: false,
      evaluatedSetSize: 0,
      result: 'NOT_EVALUATED',
      verificationStatus: 'NOT_EVALUATED',
      currentStreak: prevCurrentStreak,
      longestStreak: prevLongestStreak,
      currentMissStreak: prevCurrentMissStreak,
      longestMissStreak: prevLongestMissStreak,
      timestamp: spin.timestamp,
      pnlRecord: null,
      categoryEvaluation,
    };
  }

  // Guard 2: Mismatched snapshot cutoff index
  if (snapshot.spinCutoffIndex !== spinIndex - 1) {
    console.warn(
      `[evaluateSpinAgainstSnapshot] Mismatched snapshot cutoff! Spin #${spinIndex} evaluated against snapshot with cutoff #${snapshot.spinCutoffIndex}. Marking UNVERIFIED.`
    );

    return {
      id: `eval_${spin.id}`,
      sessionId: spin.sessionId,
      spinId: spin.id,
      spinNumber: spin.number,
      spinIndex,
      snapshotId: snapshot.id,
      snapshotVersion: snapshot.version,
      snapshotCutoff: snapshot.spinCutoffIndex,
      snapshotTimestamp: snapshot.timestamp,
      evaluatedFilter: snapshot.targetFilter,
      evaluatedNumbers: [...snapshot.targetNumbers],
      evaluatedMissNumbers: snapshot.sets?.likelyMiss18 ? [...snapshot.sets.likelyMiss18] : [],
      isMissHit: false,
      evaluatedSetSize: snapshot.targetNumbers.length,
      result: 'UNVERIFIED',
      verificationStatus: 'UNVERIFIED',
      currentStreak: prevCurrentStreak,
      longestStreak: prevLongestStreak,
      currentMissStreak: prevCurrentMissStreak,
      longestMissStreak: prevLongestMissStreak,
      timestamp: spin.timestamp,
      pnlRecord: null,
      categoryEvaluation,
    };
  }

  // Strict pocket membership check using canonical normalizePocket representation
  const normalizedSpinNumber = normalizePocket(spin.number);
  const targetExactNumbers = snapshot.preSpinSnapshot?.evaluationTarget.exactNumbers || snapshot.targetNumbers.map(normalizePocket);
  const isHit = targetExactNumbers.includes(normalizedSpinNumber);
  const result: EvaluationResult = isHit ? 'HIT' : 'MISS';
  const verificationStatus = isHit ? 'VERIFIED_HIT' : 'VERIFIED_MISS';
  const missExactNumbers = snapshot.sets?.likelyMiss18 || (snapshot.filterNumbers?.likelyMiss18 ? snapshot.filterNumbers.likelyMiss18.map(normalizePocket) : []);
  const isMissHit = missExactNumbers.includes(normalizedSpinNumber);

  // Development & Runtime Invariant Verification
  if (result === 'HIT' && !targetExactNumbers.includes(normalizedSpinNumber)) {
    console.error(`[INVALID HIT DETECTED] Spin #${spinIndex} (${spin.number}) was NOT present in pre-spin snapshot #${snapshot.id}!`, {
      spinNumber: spin.number,
      snapshotId: snapshot.id,
      snapshotCutoff: snapshot.spinCutoffIndex,
      targetNumbers: targetExactNumbers,
    });
    throw new Error(`[INVALID HIT DETECTED] Attempted to record false HIT for spin #${spinIndex} (${spin.number})`);
  }
  if (result === 'MISS' && targetExactNumbers.includes(normalizedSpinNumber)) {
    console.error(`[INVALID MISS DETECTED] Spin #${spinIndex} (${spin.number}) WAS present in pre-spin snapshot #${snapshot.id}!`, {
      spinNumber: spin.number,
      snapshotId: snapshot.id,
      snapshotCutoff: snapshot.spinCutoffIndex,
      targetNumbers: targetExactNumbers,
    });
    throw new Error(`[INVALID MISS DETECTED] Attempted to record false MISS for spin #${spinIndex} (${spin.number})`);
  }

  const currentStreak = isHit ? prevCurrentStreak + 1 : 0;
  const longestStreak = Math.max(prevLongestStreak, currentStreak);
  const currentMissStreak = isHit ? 0 : prevCurrentMissStreak + 1;
  const longestMissStreak = Math.max(prevLongestMissStreak, currentMissStreak);

  // Compute P&L record from saved snapshot configuration
  const startingBankroll = snapshot.pnlData?.config?.startingBankroll || 10000;
  const pnlRecord = evaluatePnlForSpin(spin, spinIndex, snapshot, prevCumulativePnl, startingBankroll);

  return {
    id: `eval_${spin.id}`,
    sessionId: spin.sessionId,
    spinId: spin.id,
    spinNumber: spin.number,
    spinIndex,
    snapshotId: snapshot.id,
    snapshotVersion: snapshot.version,
    snapshotCutoff: snapshot.spinCutoffIndex,
    snapshotTimestamp: snapshot.timestamp,
    evaluatedFilter: snapshot.targetFilter,
    evaluatedNumbers: [...targetExactNumbers],
    evaluatedMissNumbers: [...missExactNumbers],
    isMissHit,
    evaluatedSetSize: targetExactNumbers.length,
    result,
    verificationStatus,
    currentStreak,
    longestStreak,
    currentMissStreak,
    longestMissStreak,
    timestamp: spin.timestamp,
    pnlRecord,
    categoryEvaluation,
  };
}

/**
 * Chronologically recomputes all candidate snapshots, evaluation events, and consecutive hit streaks
 * for a session. Used when history is initialized, edited, undone, or cleared.
 */
export function recomputeSessionHistory(
  sessionId: string,
  spins: SpinItem[],
  wheelType: WheelType,
  targetFilter: EvaluationTargetFilter = 'top18',
  isAutoModeActive: boolean = true,
  activationCutoffIndex?: number,
  pnlConfig?: PnlConfig
): {
  snapshots: CandidateSnapshotRecord[];
  evaluations: ConsolidatedEvaluationRecord[];
  performanceStats: ConsolidatedPerformanceStats;
  latestSnapshot: CandidateSnapshotRecord | null;
  previousSnapshot: CandidateSnapshotRecord | null;
} {
  const snapshots: CandidateSnapshotRecord[] = [];
  const evaluations: ConsolidatedEvaluationRecord[] = [];
  const activePnlConfig = pnlConfig || DEFAULT_PNL_CONFIG;

  let currentStreak = 0;
  let longestStreak = 0;
  let currentMissStreak = 0;
  let longestMissStreak = 0;
  let prevCumulativePnl = 0;

  // If predictions have NOT been activated for this session yet, return empty prediction snapshots & evaluations
  if (!isAutoModeActive) {
    const emptyStats: ConsolidatedPerformanceStats = {
      latestSpinNumber: spins.length > 0 ? spins[spins.length - 1].number : null,
      latestResult: 'NOT_EVALUATED',
      currentStreak: 0,
      longestStreak: 0,
      currentMissStreak: 0,
      longestMissStreak: 0,
      totalEvaluatedSpins: 0,
      totalHits: 0,
      totalMisses: 0,
      totalUnverified: 0,
      hitRatePercentage: 0,
      observedHitRate: 0,
      candidateCoverage: wheelType === 'American' ? 18 / 38 : 18 / 37,
      maxDrawdown: 0,
      runningPeak: activePnlConfig.startingBankroll || 10000,
      setRetentionRate: 1.0,
      streakDistribution: { miss1Count: 0, miss2Count: 0, miss3Count: 0, miss4Count: 0, miss5PlusCount: 0 },
      agreementDistribution: {},
      latestEvaluatedVersion: null,
      latestEvaluatedSetSize: 0,
      latestEvaluatedFilter: null,
      missSetPerformance: {
        totalHits: 0,
        totalAvoided: 0,
        totalEvaluatedSpins: 0,
        hitRatePercentage: 0,
        latestIsMissHit: false,
      },
      pnlSummary: computePnlSummaryStats([], activePnlConfig),
    };

    return {
      snapshots: [],
      evaluations: [],
      performanceStats: emptyStats,
      latestSnapshot: null,
      previousSnapshot: null,
    };
  }

  // Auto mode IS active: compute activation cutoff
  const startCutoff = activationCutoffIndex ?? 0;

  // Initial snapshot created at activation moment (using spins prior to startCutoff)
  let currentSnapshot = computeCandidateSnapshot(
    sessionId,
    spins.slice(0, startCutoff),
    wheelType,
    targetFilter,
    null,
    activePnlConfig
  );
  snapshots.push(currentSnapshot);

  for (let i = startCutoff; i < spins.length; i++) {
    const spin = spins[i];
    const spinIndex = i + 1;

    // 1. Evaluate spin against pre-spin snapshot
    const evalRecord = evaluateSpinAgainstSnapshot(
      spin,
      spinIndex,
      currentSnapshot,
      currentStreak,
      longestStreak,
      prevCumulativePnl,
      currentMissStreak,
      longestMissStreak
    );

    evaluations.push(evalRecord);

    currentStreak = evalRecord.currentStreak;
    longestStreak = evalRecord.longestStreak;
    currentMissStreak = evalRecord.currentMissStreak ?? 0;
    longestMissStreak = evalRecord.longestMissStreak ?? 0;
    if (evalRecord.pnlRecord) {
      prevCumulativePnl = evalRecord.pnlRecord.cumulativePnl;
    }

    // 2. Compute post-spin snapshot for upcoming spin
    const historySoFar = spins.slice(0, i + 1);
    currentSnapshot = computeCandidateSnapshot(
      sessionId,
      historySoFar,
      wheelType,
      targetFilter,
      currentSnapshot,
      activePnlConfig
    );
    snapshots.push(currentSnapshot);
  }

  // Calculate summary stats excluding NOT_EVALUATED and UNVERIFIED from accuracy denominator
  const evaluatedRecords = evaluations.filter(
    (e) => e.result === 'HIT' || e.result === 'MISS'
  );
  const totalHits = evaluations.filter((e) => e.result === 'HIT').length;
  const totalMisses = evaluations.filter((e) => e.result === 'MISS').length;
  const totalUnverified = evaluations.filter((e) => e.result === 'UNVERIFIED').length;

  const totalEvaluatedSpins = evaluatedRecords.length;
  const hitRatePercentage = totalEvaluatedSpins > 0 ? (totalHits / totalEvaluatedSpins) * 100 : 0;
  const observedHitRate = totalEvaluatedSpins > 0 ? totalHits / totalEvaluatedSpins : 0;

  const totalMissSetHits = evaluations.filter((e) => e.isMissHit).length;
  const totalMissSetAvoided = Math.max(0, totalEvaluatedSpins - totalMissSetHits);
  const missSetHitRatePercentage = totalEvaluatedSpins > 0 ? (totalMissSetHits / totalEvaluatedSpins) * 100 : 0;

  const latestSnapshot = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
  const previousSnapshot = snapshots.length > 1 ? snapshots[snapshots.length - 2] : null;

  const totalWheelPockets = wheelType === 'American' ? 38 : 37;
  const candidateCount = latestSnapshot ? latestSnapshot.targetSetSize : 18;
  const candidateCoverage = candidateCount / totalWheelPockets;

  const setRetentionRate = calculateSetRetentionRate(
    previousSnapshot?.targetNumbers,
    latestSnapshot?.targetNumbers
  );

  const streakDistribution = calculateStreakDistribution(evaluations);
  const agreementDistribution = calculateAgreementDistribution(
    latestSnapshot?.allUnionNumbers
      ? latestSnapshot.allUnionNumbers.map((n) => ({ agreementCount: 1 }))
      : []
  );

  const lastEval = evaluations.length > 0 ? evaluations[evaluations.length - 1] : null;

  const pnlRecords = evaluations.map((e) => e.pnlRecord).filter((p): p is NonNullable<typeof p> => p !== null && p !== undefined);
  const pnlSummary = computePnlSummaryStats(pnlRecords, activePnlConfig);

  const categoryEvals = evaluations
    .map((e) => e.categoryEvaluation)
    .filter((c): c is NonNullable<typeof c> => c !== null && c !== undefined);
  const categoryPerformance = computeCategoryPerformanceStats(categoryEvals);

  const performanceStats: ConsolidatedPerformanceStats = {
    latestSpinNumber: spins.length > 0 ? spins[spins.length - 1].number : null,
    latestResult: lastEval ? lastEval.result : 'NOT_EVALUATED',
    currentStreak,
    longestStreak,
    currentMissStreak,
    longestMissStreak,
    totalEvaluatedSpins,
    totalHits,
    totalMisses,
    totalUnverified,
    hitRatePercentage,
    observedHitRate,
    candidateCoverage,
    maxDrawdown: pnlSummary.maxDrawdown,
    runningPeak: pnlSummary.runningPeak,
    setRetentionRate,
    streakDistribution,
    agreementDistribution,
    latestEvaluatedVersion: lastEval ? lastEval.snapshotVersion : null,
    latestEvaluatedSetSize: lastEval ? lastEval.evaluatedSetSize : 0,
    latestEvaluatedFilter: lastEval ? lastEval.evaluatedFilter : null,
    pnlSummary,
    categoryPerformance,
    missSetPerformance: {
      totalHits: totalMissSetHits,
      totalAvoided: totalMissSetAvoided,
      totalEvaluatedSpins,
      hitRatePercentage: missSetHitRatePercentage,
      latestIsMissHit: lastEval ? Boolean(lastEval.isMissHit) : false,
    },
    preSpinSnapshot: latestSnapshot?.preSpinSnapshot || null,
    predictionCycle: latestSnapshot?.predictionCycle || null,
  };

  return {
    snapshots,
    evaluations,
    performanceStats,
    latestSnapshot,
    previousSnapshot,
  };
}

/**
 * Audits and repairs stored evaluation records against pre-spin snapshots to eliminate false HITs/MISSes.
 */
export function auditAndRepairSessionEvaluations(
  evaluations: ConsolidatedEvaluationRecord[],
  snapshots: CandidateSnapshotRecord[]
): {
  repairedEvaluations: ConsolidatedEvaluationRecord[];
  validHits: number;
  validMisses: number;
  falseHitsRepaired: number;
  falseMissesRepaired: number;
  unverifiedFound: number;
} {
  const snapshotMap = new Map<string, CandidateSnapshotRecord>();
  snapshots.forEach((s) => snapshotMap.set(s.id, s));

  let validHits = 0;
  let validMisses = 0;
  let falseHitsRepaired = 0;
  let falseMissesRepaired = 0;
  let unverifiedFound = 0;

  const repairedEvaluations: ConsolidatedEvaluationRecord[] = [];

  evaluations.forEach((evalRec) => {
    if (evalRec.result === 'NOT_EVALUATED') {
      repairedEvaluations.push(evalRec);
      return;
    }

    const preSpinSnap = evalRec.snapshotId ? snapshotMap.get(evalRec.snapshotId) : null;
    if (!preSpinSnap || preSpinSnap.spinCutoffIndex !== evalRec.spinIndex - 1) {
      unverifiedFound++;
      repairedEvaluations.push({
        ...evalRec,
        result: 'UNVERIFIED',
        verificationStatus: 'UNVERIFIED',
      });
      return;
    }

    const normActual = normalizePocket(evalRec.spinNumber);
    const normCandidates = (preSpinSnap.targetNumbers || []).map(normalizePocket);
    const actualInCandidates = normCandidates.includes(normActual);

    const correctResult: EvaluationResult = actualInCandidates ? 'HIT' : 'MISS';
    let verificationStatus: ConsolidatedEvaluationRecord['verificationStatus'] = actualInCandidates ? 'VERIFIED_HIT' : 'VERIFIED_MISS';

    if (evalRec.result === 'HIT' && !actualInCandidates) {
      falseHitsRepaired++;
      verificationStatus = 'REPAIRED_MISS';
      console.warn(`[AUDIT REPAIR] Repaired False HIT for spin #${evalRec.spinIndex} (${evalRec.spinNumber}) -> MISS`);
    } else if (evalRec.result === 'MISS' && actualInCandidates) {
      falseMissesRepaired++;
      verificationStatus = 'REPAIRED_HIT';
      console.warn(`[AUDIT REPAIR] Repaired False MISS for spin #${evalRec.spinIndex} (${evalRec.spinNumber}) -> HIT`);
    }

    if (correctResult === 'HIT') validHits++;
    else if (correctResult === 'MISS') validMisses++;

    repairedEvaluations.push({
      ...evalRec,
      result: correctResult,
      verificationStatus,
      evaluatedNumbers: normCandidates,
      evaluatedSetSize: normCandidates.length,
    });
  });

  return {
    repairedEvaluations,
    validHits,
    validMisses,
    falseHitsRepaired,
    falseMissesRepaired,
    unverifiedFound,
  };
}
