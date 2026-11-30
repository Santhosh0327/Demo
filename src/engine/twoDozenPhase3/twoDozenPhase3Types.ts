import { SpinItem, WheelType } from '../../types/roulette';

export type DozenId = 'D1' | 'D2' | 'D3';
export type DozenPair = 'D1+D2' | 'D1+D3' | 'D2+D3';
export type ExclusionId = 'EXCLUDE_D1' | 'EXCLUDE_D2' | 'EXCLUDE_D3' | 'NO_SIGNAL';
export type SignalQualityLabelPhase3 = 'STRONG' | 'MEDIUM' | 'WEAK' | 'NO_SIGNAL';
export type RegimeLabelPhase3 = 'STABLE' | 'SHIFTING' | 'VOLATILE' | 'LOW_INFORMATION';

export const RAW_TWO_DOZEN_COVERAGE_REFERENCE = 24 / 37; // 64.8648648649%
export const TWO_DOZEN_BREAK_EVEN_REFERENCE = 2 / 3;     // 66.6666666667%

export const DOZEN_POCKETS: Record<DozenId, number[]> = {
  D1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  D2: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24],
  D3: [25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36],
};

export const EXCLUSION_TO_PAIR_MAP: Record<'EXCLUDE_D1' | 'EXCLUDE_D2' | 'EXCLUDE_D3', DozenPair> = {
  EXCLUDE_D1: 'D2+D3',
  EXCLUDE_D2: 'D1+D3',
  EXCLUDE_D3: 'D1+D2',
};

export const PAIR_TO_EXCLUDED_MAP: Record<DozenPair, DozenId> = {
  'D2+D3': 'D1',
  'D1+D3': 'D2',
  'D1+D2': 'D3',
};

/**
 * Returns the dozen of a roulette pocket (0 = null).
 */
export function getPocketDozen(pocket: string | number): DozenId | null {
  const n = typeof pocket === 'string' ? parseInt(pocket, 10) : pocket;
  if (isNaN(n) || n === 0) return null;
  if (n >= 1 && n <= 12) return 'D1';
  if (n >= 13 && n <= 24) return 'D2';
  if (n >= 25 && n <= 36) return 'D3';
  return null;
}

/**
 * Diagnostic metrics specifically for the ZERO pocket.
 */
export interface ZeroDiagnostics {
  zeroProbabilityDiagnostic: number; // Bayesian smoothed probability of next spin being zero
  zeroRecency: number;               // Spins since last zero
  zeroGap: number;                  // Current gap
  zeroFrequency5: number;           // Count in last 5 spins
  zeroFrequency10: number;          // Count in last 10 spins
  zeroFrequency20: number;          // Count in last 20 spins
  zeroFrequency50: number;          // Count in last 50 spins
  zeroTransitionContext: number;    // Smoothed transition probability from current state to zero
}

/**
 * Output of an individual feature family for excluded dozen evaluation.
 */
export interface FamilyExclusionOutput {
  familyId: string;
  familyName: string;
  predictedExclusion: DozenId | 'NEUTRAL';
  scores: Record<DozenId, number>; // Higher score = stronger evidence for exclusion
  evidenceStrength: number;        // 0 to 1
  sampleSize: number;
  reliability: number;             // 0 to 1
  uncertainty: number;             // 0 to 1
  diagnostics?: Record<string, unknown>;
}

/**
 * Multi-horizon consensus evaluation.
 */
export interface MultiHorizonExclusion {
  shortHorizonExclusion: DozenId | 'NEUTRAL';  // 5 / 10
  mediumHorizonExclusion: DozenId | 'NEUTRAL'; // 20 / 30
  longHorizonExclusion: DozenId | 'NEUTRAL';   // 50 / 100 / full
  horizonAgreement: number;                    // 0 to 1
}

/**
 * Detailed consensus breakdown for excluded dozen prediction.
 */
export interface ExclusionConsensus {
  bestExcludedDozen: DozenId;
  secondBestExcludedDozen: DozenId;
  exclusionMargin: number; // Difference between best and second best score
  numberOfIndependentFamiliesSupportingExclusion: number;
  weightedReliableSupport: number;
  oppositionStrength: number;
  netExclusionEvidence: number;
}

/**
 * Signal Quality output for Two-Dozen Phase 3.
 */
export interface TwoDozenSignalQualityV3Result {
  score: number; // 0 to 100
  label: SignalQualityLabelPhase3;
  exclusionMargin: number;
  effectiveIndependentFamilies: number;
  familyAgreement: number;
  horizonAgreement: number;
  transitionReliability: number;
  markovReliability: number;
  regimeStability: number;
  entropy: number;
  sampleAdequacy: number;
  pairReliability: number;
  exclusionCalibration: number;
  isActionable: boolean; // STRONG or MEDIUM
  shouldAbstain: boolean; // true if NO_SIGNAL
}

/**
 * Pre-spin prediction cycle for Two-Dozen Phase 3.
 */
export interface TwoDozenPhase3PredictionCycle {
  predictionId: string;
  cycleId: string;
  validationRunId: string | null;
  targetSpinIndex: number;
  historyLength: number;
  historyHash: string;
  configHash: string;
  engineVersion: string;
  timestamp: number;

  // Direct Exclusion Scores (0-100)
  excludeScoreD1: number;
  excludeScoreD2: number;
  excludeScoreD3: number;

  // Ranked Exclusions
  rankedExclusions: Array<{ dozen: DozenId; score: number }>;
  bestExcludedDozen: DozenId;
  secondBestExcludedDozen: DozenId;
  exclusionMargin: number;

  // Primary Actionable Decision
  exclusionAction: ExclusionId;
  selectedPair: DozenPair | null; // null if NO_SIGNAL
  selectedDozens: DozenId[];      // empty if NO_SIGNAL

  // Signal Quality & Uncertainty
  signalQuality: TwoDozenSignalQualityV3Result;
  confidenceScore: number; // 0 to 100

  // Multi-Horizon & Consensus
  horizonConsensus: MultiHorizonExclusion;
  exclusionConsensus: ExclusionConsensus;

  // Feature Families & De-correlation
  familyOutputs: Record<string, FamilyExclusionOutput>;
  familyReliabilities: Record<string, number>;
  effectiveIndependentFamilies: number;

  // Diagnostics
  regime: RegimeLabelPhase3;
  regimeStrength: number;
  entropy: number;
  zeroDiagnostics: ZeroDiagnostics;
}

/**
 * Settled evaluation record for a validated spin.
 */
export interface TwoDozenPhase3SettlementRecord {
  validationRunId: string;
  validationSpinNumber: number; // 1-indexed count of spins within this validation run
  spinIndex: number;            // Chronological spin sequence index
  timestamp: number;
  actualNumber: number;
  actualDozen: DozenId | 'ZERO';

  // Pre-spin frozen snapshot data
  preSpinSnapshot: TwoDozenPhase3PredictionCycle;

  // Settlement outcome
  isActionable: boolean;         // false if pre-spin was NO_SIGNAL
  isAbstained: boolean;          // true if pre-spin was NO_SIGNAL
  isHit: boolean;                // true iff actual belongs to selectedDozens
  isMiss: boolean;               // true if not hit and was actionable
  actualDozenRank: 'SELECTED_HIGH_CONF' | 'SELECTED_SECOND' | 'EXCLUDED' | 'ZERO';
  exclusionEvaluation: 'CORRECT_EXCLUSION' | 'INCORRECT_EXCLUSION' | 'ZERO_OUTCOME' | 'ABSTAINED';

  // Snapshot audit metadata
  historyHash: string;
  configHash: string;
  engineVersion: string;
}

/**
 * Checkpoint summary at milestone spins.
 */
export interface TwoDozenPhase3Checkpoint {
  milestone: number;
  timestamp: number;
  totalSpins: number;
  predictionsIssued: number;
  abstentions: number;
  coverageRate: number; // predictionsIssued / totalSpins * 100%

  // All-spin stats
  allSpinsHits: number;
  allSpinsMisses: number;
  allSpinsHitRate: number;

  // Actionable / Conditional stats (issued only)
  conditionalHits: number;
  conditionalMisses: number;
  conditionalHitRate: number;
  liftVsRawReference: number; // conditionalHitRate - 64.8649 pp
  liftVsBreakEven: number;    // conditionalHitRate - 66.6667 pp
  confidenceInterval95: [number, number]; // [lower, upper] Wilson CI

  // By Signal Quality
  strongHits: number;
  strongTotal: number;
  strongHitRate: number;

  mediumHits: number;
  mediumTotal: number;
  mediumHitRate: number;

  weakHits: number;
  weakTotal: number;
  weakHitRate: number;

  // Zero count
  zeroCount: number;
}

/**
 * Calibration bucket statistics (e.g. 0-20, 20-40, etc.).
 */
export interface CalibrationBucket {
  range: string;
  minConfidence: number;
  maxConfidence: number;
  total: number;
  hits: number;
  misses: number;
  empiricalHitRate: number;
}

/**
 * Pair performance breakdown (D1+D2, D1+D3, D2+D3).
 */
export interface PairPerformanceRecord {
  pair: DozenPair;
  total: number;
  hits: number;
  misses: number;
  hitRate: number;
  baseline: number;
  liftPp: number;
  ci95: [number, number];
}

/**
 * Research Experiment Registry Entry.
 */
export interface ResearchExperimentEntry {
  experimentId: string;
  configHash: string;
  description: string;
  developmentDataset: string;
  createdAt: number;
  metrics: {
    totalSpins: number;
    predictionsIssued: number;
    coverageRate: number;
    conditionalHitRate: number;
    strongHitRate: number;
  };
}

/**
 * Root state for a Two-Dozen Phase 3 Blind Validation Run.
 */
export interface TwoDozenPhase3ValidationRun {
  validationRunId: string;
  status: 'ACTIVE' | 'STOPPED';
  createdAt: number;
  startedAtSpinIndex: number;
  historyCountBeforeStart: number;
  isConfigLocked: boolean;

  // Immutable Engine Identities
  engineVersion: string;
  configHash: string;

  // Validation records (settled in chronological order)
  records: TwoDozenPhase3SettlementRecord[];

  // Pending pre-spin snapshot for the next upcoming spin
  pendingPreSpinSnapshot: TwoDozenPhase3PredictionCycle | null;

  // Automatic Checkpoints (25, 50, 100, 200, 300, 500)
  checkpoints: TwoDozenPhase3Checkpoint[];

  // Running Aggregates
  totalSpins: number;
  predictionsIssued: number;
  abstentionsCount: number;
  coverageRate: number;

  hits: number;
  misses: number;
  conditionalHitRate: number;
  liftVsRawReference: number;
  liftVsBreakEven: number;
  ci95: [number, number];

  // Streaks
  currentHitStreak: number;
  currentMissStreak: number;
  longestHitStreak: number;
  longestMissStreak: number;

  // Signal Quality Performance
  strongCount: number;
  strongHits: number;
  strongHitRate: number;

  mediumCount: number;
  mediumHits: number;
  mediumHitRate: number;

  weakCount: number;
  weakHits: number;
  weakHitRate: number;

  noSignalCount: number;

  // Zero performance
  zeroCount: number;

  // Breakdown by pair
  pairStats: Record<DozenPair, PairPerformanceRecord>;

  // Calibration Buckets
  calibrationBuckets: CalibrationBucket[];
}

export const TWO_DOZEN_PHASE3_VERSION = '3.0.0-research';
export const TWO_DOZEN_PHASE3_CONFIG_HASH = 'twodozen_p3_frozen_2026_10_16';

export const TWO_DOZEN_PHASE3_FROZEN = Object.freeze({
  engineVersion: TWO_DOZEN_PHASE3_VERSION,
  configHash: TWO_DOZEN_PHASE3_CONFIG_HASH,
  rawCoverageReference: RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  breakEvenReference: TWO_DOZEN_BREAK_EVEN_REFERENCE,
  createdAt: 1792180000000,
  isFrozen: true,
});
