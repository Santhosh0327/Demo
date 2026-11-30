export type WheelType = 'European' | 'American';

export type PocketColor = 'red' | 'black' | 'green';

export interface SpinItem {
  id: string;
  sessionId: string;
  number: string; // '0', '00', '1'...'36'
  timestamp: number; // unix timestamp
  source: 'manual' | 'ocr_upload' | 'copy_paste' | 'screen_capture';
  snapshotId?: string; // snapshot created prior to this spin
}

export type CycleStatus =
  | 'PREDICTION_READY'
  | 'WAITING_FOR_RESULT'
  | 'RESULT_RECEIVED'
  | 'EVALUATED'
  | 'SETTLED'
  | 'NEXT_PREDICTION_CALCULATED'
  | 'COMPLETE';

export type SignalQualityLabel =
  | 'STRONG STRUCTURAL SIGNAL'
  | 'MODERATE STRUCTURAL SIGNAL'
  | 'LOW STRUCTURAL SIGNAL';

export type MissClassification =
  | 'BOUNDARY MISS' // rank 19-21
  | 'NEAR MISS'     // rank 22-24
  | 'MID MISS'      // rank 25-30
  | 'DEEP MISS';    // rank 31-37

export interface FeatureActivationMetrics {
  numberOfPocketsWithNonZeroSignal: number;
  scoreVariance: number;
  effectiveContribution: number;
  selectedCandidateContribution: number;
}

export interface FeatureActivationDiagnostics {
  frequency: FeatureActivationMetrics;
  recency: FeatureActivationMetrics;
  transition: FeatureActivationMetrics;
  sector: FeatureActivationMetrics;
  opposite: FeatureActivationMetrics;
}

export interface FamilyDiversityDiagnostics {
  activeIndependentFamilies: number;
  familyAgreement: number;
  familyDisagreement: number;
}

export interface Top18TurnoverDiagnostics {
  retained: string[];
  removed: string[];
  newlyAdded: string[];
  turnoverCount: number;
  turnoverPercentage: number;
}

export interface BoundaryPressureItem {
  rank: number;
  number: string;
  score: number;
  distanceFromRank18: number;
  scoreVelocity: number;
  rankVelocity: number;
}

export interface SignalQualityDiagnostics {
  label: SignalQualityLabel;
  scoreSeparation: number;
  rank18Vs19Gap: number;
  scoreCompression: number;
  familyAgreement: number;
  featureActivationCount: number;
  rankingStability: number;
  disclaimer: string;
}

export interface PocketRankScore {
  number: string;
  rank: number;
  totalScore: number;
  previousRank?: number;
  rankVelocity?: number;
  previousScore?: number;
  scoreVelocity?: number;
  candidateAge?: number;
}

export interface PredictionCycle {
  cycleId: string;
  sessionId: string;
  variant?: WheelType;
  historyVersion?: number;
  historyCutoff?: number;
  predictionSnapshotId?: string;
  betPlanSnapshotId?: string;
  targetSpinIndex: number;
  status?: CycleStatus;

  // Canonical fields
  historyCountBeforeSpin: number;
  historyHashBeforeSpin: string;
  createdAt: number;
  exactTop18: string[];
  fullRanking0to36: PocketRankScore[];
  perPocketScores: Record<string, {
    totalScore: number;
    freqScore: number;
    recencyScore: number;
    transitionScore: number;
    sectorScore: number;
    oppositeScore: number;
  }>;
  rawMethodScores: Record<string, number>;
  normalizedMethodScores: Record<string, number>;
  familyScores: Record<string, number>;
  weightsUsed: AlgorithmWeights;
  rank18Score: number;
  rank19Score: number;
  scoreCompression: number;
  candidateAge: Record<string, number>;
  previousRank: Record<string, number>;
  currentRank: Record<string, number>;
  rankVelocity: Record<string, number>;
  previousScore: Record<string, number>;
  currentScore: Record<string, number>;
  scoreVelocity: Record<string, number>;
  activeFamilies: string[];
  inactiveFamilies: string[];
  featureActivation: FeatureActivationDiagnostics;
  familyDiversity: FamilyDiversityDiagnostics;
  top18Turnover: Top18TurnoverDiagnostics;
  boundaryPressure: BoundaryPressureItem[];
  signalQuality: SignalQualityDiagnostics;

  actualResult: string | null;
  evaluation: 'PENDING' | 'HIT' | 'MISS' | 'UNVERIFIABLE' | 'INTEGRITY_ERROR';
  resolvedAt: number | null;
  missClassification: MissClassification | null;
  integrityStatus: 'VALID' | 'INTEGRITY_ERROR' | 'UNVERIFIABLE';
  isResearchReplay?: boolean;
}

export type CanonicalPredictionCycle = PredictionCycle;

export interface ValidationRun {
  id: string;
  sessionId: string;
  name: string;
  wheelType: WheelType;
  weights: AlgorithmWeights;
  engineVersion: string;
  candidateCount: number; // 18
  status: 'ACTIVE' | 'STOPPED';
  startedAt: number;
  stoppedAt?: number;
  startSpinIndex: number;
  totalEvaluatedSpins: number;
  validHits: number;
  validMisses: number;
  observedCoverage: number;
  fairCoverageReference: number; // 48.65% (EU) / 47.37% (US)
  currentHitStreak: number;
  longestHitStreak: number;
  currentMissStreak: number;
  longestMissStreak: number;
}

export interface PreSpinSnapshot {
  snapshotId: string;
  cycleId: string;
  sessionId: string;
  variant: WheelType;
  targetSpinIndex: number;
  historyCutoff: number;
  calculationVersion: number;
  sets: {
    top18: string[];
    likelyMiss18?: string[];
    allUnion: string[];
    ge2: string[];
    ge4: string[];
    allApplicable: string[];
  };
  evaluationTarget: {
    sourceId: string;
    exactNumbers: string[];
  };
  pnlPlan: {
    mode: BetPlanMode;
    enabledLegs: string[];
    numberLeg: {
      exactNumbers: string[];
      stakePerNumber: number;
      totalExposure: number;
      payoutFormat: PayoutFormat;
      payoutValue: number;
    };
    dozenLeg: {
      selectedDozens: DozenId[];
      stakePerDozen: number;
      totalExposure: number;
      payoutFormat: PayoutFormat;
      payoutValue: number;
    };
    columnLeg: {
      selectedColumns: ColumnId[];
      stakePerColumn: number;
      totalExposure: number;
      payoutFormat: PayoutFormat;
      payoutValue: number;
    };
    colorLeg: {
      selectedColor: ColorChoice;
      isTieSkipped: boolean;
      colorStake: number;
      totalExposure: number;
      payoutFormat: PayoutFormat;
      payoutValue: number;
    };
    payoutRules: Record<string, { payoutFormat: PayoutFormat; payoutValue: number }>;
    totalStake: number;
  };
}

export interface LedgerEntry {
  spinId: string;
  spinIndex: number;
  spinNumber: string;
  totalStake: number;
  totalGrossReturn: number;
  netPnL: number;
  numberLegNet: number;
  dozenLegNet: number;
  columnLegNet: number;
  colorLegNet: number;
  cumulativeNetPnL: number;
  trackingBalance: number;
  timestamp: number;
}

export type PredictionEngineState =
  | 'NOT_STARTED'
  | 'INSUFFICIENT_HISTORY'
  | 'GENERATING'
  | 'AUTO_MODE_ACTIVE'
  | 'UPDATE_FAILED';

export interface RouletteSession {
  id: string;
  name: string;
  wheelType: WheelType;
  isAutoModeActive?: boolean;
  activationCutoffIndex?: number;
  pnlConfig?: PnlConfig;
  createdAt: number;
  updatedAt: number;
}


export interface AlgorithmWeights {
  frequency: number;   // 0 to 100
  recency: number;     // 0 to 100
  transition: number;  // 0 to 100
  sector: number;      // 0 to 100
  opposite: number;    // 0 to 100
}

export interface NumberCandidateScore {
  number: string;
  color: PocketColor;
  totalScore: number;
  freqScore: number;
  recencyScore: number;
  transitionScore: number;
  sectorScore: number;
  oppositeScore: number;
  rank: number;
  explanation: string;
}

export interface CategoryCandidate {
  categoryType: 'RedBlack' | 'Dozen' | 'Column' | 'OddEven' | 'HighLow';
  candidate: string; // e.g., 'Red', '1st Dozen', '2nd Column', 'Odd', 'High'
  confidence: number; // 0 to 100
  explanation: string;
}

export interface CandidatePrediction {
  id: string;
  sessionId: string;
  timestamp: number;
  spinIndex: number; // spin number index when prediction was generated
  candidateNumbers: string[]; // EXACTLY 18 distinct numbers
  candidateScores: NumberCandidateScore[];
  categoryCandidates: {
    redBlack: CategoryCandidate;
    dozen: CategoryCandidate;
    column: CategoryCandidate;
    oddEven: CategoryCandidate;
    highLow: CategoryCandidate;
  };
  weightsUsed: AlgorithmWeights;
  resolvedSpinId?: string;
  resolvedActualNumber?: string;
  hitNumber?: boolean;
  hitRedBlack?: boolean;
  hitDozen?: boolean;
  hitColumn?: boolean;
  hitOddEven?: boolean;
  hitHighLow?: boolean;
}

export interface StreakStats {
  maxRedStreak: number;
  maxBlackStreak: number;
  maxOddStreak: number;
  maxEvenStreak: number;
  repeatedPairs: { number: string; count: number }[];
  repeatedTriples: { number: string; count: number }[];
}

export interface StatisticalSummary {
  totalSpins: number;
  windowSize: number;
  lastSpin: string | null;
  frequencies: Record<string, number>;
  hotNumbers: { number: string; count: number; percentage: number }[];
  coldNumbers: { number: string; count: number; lastSeenAgo: number }[];
  categoryStats: {
    red: number;
    black: number;
    green: number;
    odd: number;
    even: number;
    high: number; // 19-36
    low: number;  // 1-18
    dozen1: number; // 1-12
    dozen2: number; // 13-24
    dozen3: number; // 25-36
    col1: number;
    col2: number;
    col3: number;
  };
  transitions: Record<string, Record<string, number>>; // number -> nextNumber -> count
  oppositePocketHits: { target: string; opposite: string; count: number }[];
  streaks: StreakStats;
}

export interface TrackingMetrics {
  totalPredictions: number;
  numberHits: number;
  numberHitRate: number; // %
  numberFairBaseline: number; // % (48.65% for EU 18/37, 47.37% for US 18/38)
  categoryMetrics: {
    redBlack: { hits: number; total: number; rate: number; baseline: number };
    dozen: { hits: number; total: number; rate: number; baseline: number };
    column: { hits: number; total: number; rate: number; baseline: number };
    oddEven: { hits: number; total: number; rate: number; baseline: number };
    highLow: { hits: number; total: number; rate: number; baseline: number };
  };
  performanceHistory: {
    spinIndex: number;
    actualNumber: string;
    hitNumber: boolean;
    cumulativeHitRate: number;
    baselineRate: number;
    snapshotId?: string;
    snapshotVersion?: number;
    snapshotTimestamp?: number;
    snapshotCutoff?: number;
    candidateNumbers?: string[];
    verificationStatus?: 'VERIFIED_HIT' | 'VERIFIED_MISS' | 'NOT_EVALUATED' | 'UNVERIFIED' | 'REPAIRED_HIT' | 'REPAIRED_MISS';
  }[];
}


export type CandidateUpdateStatus =
  | 'WAITING_FOR_RESULT'
  | 'RESULT_CONFIRMED'
  | 'CALCULATING'
  | 'NEXT_SPIN_READY'
  | 'UPDATE_FAILED';

export type EvaluationTargetFilter =
  | 'top18'
  | 'all'
  | 'min2'
  | 'min4'
  | 'all_applicable'
  | 'ge2_families'
  | 'ge3_families'
  | 'setA'
  | 'setB'
  | 'setC'
  | 'consensus2of3'
  | 'consensus3of3';

export type PayoutFormat = 'total_return' | 'net_winnings';

import type { DozenId, ColumnId, ColorChoice } from '../utils/combinedCategoryEngine';

export type BetPlanMode = 'NUMBERS_ONLY' | 'SETS_ONLY' | 'COLOR_ONLY' | 'COMBINED';
export type NumberLegSource = 'follow_current' | EvaluationTargetFilter | 'ge2' | 'ge4' | 'allUnion' | 'allApplicable';
export type DozenLegSelection = 'dozen1' | 'dozen2' | 'both';
export type ColumnLegSelection = 'col1' | 'col2' | 'both';
export type RulePreset = 'STANDARD_ROULETTE' | 'CUSTOM';

export interface NumberLegConfig {
  enabled: boolean;
  source: NumberLegSource;
  stakePerNumber?: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
}

export interface DozenLegConfig {
  enabled: boolean;
  selection: DozenLegSelection;
  stakePerDozen?: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
}

export interface ColumnLegConfig {
  enabled: boolean;
  selection: ColumnLegSelection;
  stakePerColumn?: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
}

export interface ColorLegConfig {
  enabled: boolean;
  colorStake?: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
}

export interface PnlConfig {
  pnlMode: BetPlanMode;
  gameName?: string;
  currency: string;
  startingBankroll?: number;
  rulePreset: RulePreset;
  pnlTrackingEnabled: boolean;
  isConfigured?: boolean;

  numberLeg: NumberLegConfig;
  dozenLeg: DozenLegConfig;
  columnLeg: ColumnLegConfig;
  colorLeg: ColorLegConfig;

  // Legacy compatibility fields
  payoutFormat?: PayoutFormat;
  payoutValue?: number;
  stakePerNumber?: number;
  totalStakeBudget?: number;
  selectedCoverage?: EvaluationTargetFilter;
  requestedCoverageCount?: number;
}

export interface NumberLegSnapshot {
  enabled: boolean;
  source: NumberLegSource;
  candidateNumbers: string[];
  candidateCount: number;
  stakePerNumber: number;
  totalExposure: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
  possibleReturn: number;
  possibleNetProfit: number;
}

export interface DozenLegSnapshot {
  enabled: boolean;
  selection: DozenLegSelection;
  selectedDozens: DozenId[];
  stakePerDozen: number;
  totalExposure: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
  possibleReturnPerHit: number;
}

export interface ColumnLegSnapshot {
  enabled: boolean;
  selection: ColumnLegSelection;
  selectedColumns: ColumnId[];
  stakePerColumn: number;
  totalExposure: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
  possibleReturnPerHit: number;
}

export interface ColorLegSnapshot {
  enabled: boolean;
  selectedColor: ColorChoice;
  isTieSkipped: boolean;
  colorStake: number;
  totalExposure: number;
  payoutValue: number;
  payoutFormat: PayoutFormat;
  possibleReturn: number;
  possibleNetProfit: number;
}

export interface BetPlanSnapshot {
  id: string;
  sessionId: string;
  spinCutoffIndex: number;
  predictionSnapshotId: string | null;
  mode: BetPlanMode;
  numberLeg: NumberLegSnapshot;
  dozenLeg: DozenLegSnapshot;
  columnLeg: ColumnLegSnapshot;
  colorLeg: ColorLegSnapshot;
  totalSpinExposure: number;
  trackingBalanceBeforeSpin: number;
  timestamp: number;
  currency: string;
  isConfigured: boolean;
}

export interface CoverageCalculationResult {
  requestedCount: number;
  availableCount: number;
  numberCount: number;
  isAvailable: boolean;
  stakePerNumber: number;
  totalStake: number;
  coveredReturn: number;
  possibleNetProfit: number;
  possibleNetLoss: number;
  statusText: string;
  coveredNumbers: string[];
}

export interface PnlSnapshotData {
  config: PnlConfig;
  coveredNumbers: string[];
  coveredCount: number;
  stakePerNumber: number;
  totalStake: number;
  possibleCoveredReturn: number;
  possibleNetProfit: number;
  possibleNetLoss: number;
  isCoverageAvailable: boolean;
  statusMessage?: string;
  betPlanSnapshot?: BetPlanSnapshot;
  selectedPnl?: {
    coverage: string;
    numberCount: number;
    totalStake: number;
    stakePerNumber: number;
    coveredReturn: number;
    possibleNetProfit: number;
    possibleNetLoss: number;
    isAvailable: boolean;
  };
  table3?: {
    count18?: CoverageCalculationResult;
    count29?: CoverageCalculationResult;
    count30?: CoverageCalculationResult;
  };
}

export interface NumberLegSettlement {
  enabled: boolean;
  candidateNumbers: string[];
  isHit: boolean;
  exposure: number;
  returnAmount: number;
  netPnl: number;
}

export interface DozenLegSettlement {
  enabled: boolean;
  selectedDozens: DozenId[];
  actualDozen: DozenId | null;
  winningDozens: DozenId[];
  exposure: number;
  returnAmount: number;
  netPnl: number;
}

export interface ColumnLegSettlement {
  enabled: boolean;
  selectedColumns: ColumnId[];
  actualColumn: ColumnId | null;
  winningColumns: ColumnId[];
  exposure: number;
  returnAmount: number;
  netPnl: number;
}

export interface ColorLegSettlement {
  enabled: boolean;
  selectedColor: ColorChoice;
  actualColor: 'red' | 'black' | 'green';
  isHit: boolean;
  isTieSkipped: boolean;
  exposure: number;
  returnAmount: number;
  netPnl: number;
}

export interface PnlEvaluationRecord {
  spinId: string;
  spinNumber: string;
  spinIndex: number;
  snapshotId: string;
  mode: BetPlanMode;
  numberSettlement: NumberLegSettlement;
  dozenSettlement: DozenLegSettlement;
  columnSettlement: ColumnLegSettlement;
  colorSettlement: ColorLegSettlement;
  totalSpinExposure: number;
  totalSpinReturn: number;
  spinNetPnl: number;
  cumulativePnl: number;
  currentBankroll: number;
  snapshotVersion: number;
  currency: string;
  timestamp: number;

  // Legacy fields for backward compatibility
  isCovered?: boolean;
  coveredReturn?: number;
  totalStake?: number;
  stakePerNumber?: number;
  payoutValue?: number;
  realizedPnl?: number;
}

export interface ComponentPnlBreakdown {
  staked: number;
  returned: number;
  netPnl: number;
  evaluatedSpins: number;
  wins: number;
  losses: number;
}

export interface StreakDistribution {
  miss1Count: number;
  miss2Count: number;
  miss3Count: number;
  miss4Count: number;
  miss5PlusCount: number;
}

export interface PnlSummaryStats {
  latestRealizedPnl: number | null;
  cumulativePnl: number;
  currentBankroll: number;
  startingBankroll: number;
  runningPeak: number;
  maxDrawdown: number;
  totalPnlSpins: number;
  totalEvaluatedSpins: number;
  totalStakedAllSpins: number;
  totalReturnedAllSpins: number;
  ledger: LedgerEntry[];
  currency: string;
  isConfigured: boolean;

  numberPnl: ComponentPnlBreakdown;
  dozenPnl: ComponentPnlBreakdown;
  columnPnl: ComponentPnlBreakdown;
  colorPnl: ComponentPnlBreakdown;
  combinedTotalPnl: ComponentPnlBreakdown;

  // Legacy fields for backward compatibility
  totalWinningSpins?: number;
  totalLosingSpins?: number;
}

export interface CandidateSnapshotRecord {
  id: string;
  sessionId: string;
  version: number;
  spinCutoffIndex: number;
  spinCutoffId: string | null;
  timestamp: number;
  allUnionNumbers: string[];
  filterNumbers: {
    all: string[];
    min2: string[];
    min4: string[];
    all_applicable: string[];
    top18: string[];
    likelyMiss18?: string[];
  };
  sets?: {
    top18: string[];
    likelyMiss18?: string[];
    allUnion: string[];
    ge2: string[];
    ge4: string[];
    allApplicable: string[];
  };
  targetFilter: EvaluationTargetFilter;
  targetNumbers: string[];
  targetSetSize: number;
  isRecalculatedUnchanged?: boolean;
  comparisonByFilter?: Record<EvaluationTargetFilter, import('../utils/candidateDiff').CandidateSetDiff>;
  pnlData?: PnlSnapshotData;
  betPlanSnapshot?: BetPlanSnapshot | null;
  preSpinSnapshot?: PreSpinSnapshot | null;
  predictionCycle?: PredictionCycle | null;

  categorySnapshot?: import('../utils/combinedCategoryEngine').CategorySnapshotData | null;
  v2PatternOutput?: import('../utils/patternEngineV2').V2PatternEngineOutput | null;
  responsivenessDiagnostics?: import('../utils/responsivenessEngine').EngineResponsivenessDiagnostics | null;
}

export type EvaluationResult = 'HIT' | 'MISS' | 'NOT_EVALUATED' | 'UNVERIFIED';

export interface ConsolidatedEvaluationRecord {
  id: string;
  sessionId: string;
  spinId: string;
  spinNumber: string;
  spinIndex: number;
  snapshotId: string | null;
  snapshotVersion: number | null;
  snapshotCutoff?: number;
  snapshotTimestamp?: number;
  evaluatedFilter: EvaluationTargetFilter | null;
  evaluatedNumbers: string[];
  evaluatedMissNumbers?: string[];
  isMissHit?: boolean;
  evaluatedSetSize: number;
  result: EvaluationResult;
  verificationStatus?: 'VERIFIED_HIT' | 'VERIFIED_MISS' | 'NOT_EVALUATED' | 'UNVERIFIED' | 'REPAIRED_HIT' | 'REPAIRED_MISS';
  currentStreak: number;
  longestStreak: number;
  currentMissStreak?: number;
  longestMissStreak?: number;
  timestamp: number;
  pnlRecord?: PnlEvaluationRecord | null;
  categoryEvaluation?: import('../utils/combinedCategoryEngine').CategoryEvaluationData | null;
}

export interface MissSetPerformanceStats {
  totalHits: number;
  totalAvoided: number;
  totalEvaluatedSpins: number;
  hitRatePercentage: number;
  latestIsMissHit: boolean;
}

export interface ConsolidatedPerformanceStats {
  latestSpinNumber: string | null;
  latestResult: EvaluationResult;
  currentStreak: number;
  longestStreak: number;
  currentMissStreak?: number;
  longestMissStreak?: number;
  totalEvaluatedSpins: number;
  totalHits: number;
  totalMisses: number;
  totalUnverified?: number;
  hitRatePercentage: number;
  observedHitRate: number; // 0..1 ratio
  candidateCoverage: number; // e.g. 18/37 = 0.4865
  maxDrawdown: number;
  runningPeak: number;
  setRetentionRate: number; // 0..1 ratio
  streakDistribution: StreakDistribution;
  agreementDistribution: Record<number, number>;
  latestEvaluatedVersion: number | null;
  latestEvaluatedSetSize: number;
  latestEvaluatedFilter: EvaluationTargetFilter | null;
  pnlSummary?: PnlSummaryStats;
  categoryPerformance?: import('../utils/combinedCategoryEngine').CategoryPerformanceStats;
  missSetPerformance?: MissSetPerformanceStats;
  preSpinSnapshot?: PreSpinSnapshot | null;
  predictionCycle?: PredictionCycle | null;

}


