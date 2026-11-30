import { SpinItem } from '../../types/roulette';
import { PredictedColor, RouletteColor, SignalQualityLabel } from '../colorPrediction/colorTypes';

export { getPocketColor, RED_POCKETS, BLACK_POCKETS, ZERO_POCKETS } from '../colorPrediction/colorTypes';
export type { RouletteColor, PredictedColor, SignalQualityLabel };

export const COLOR_P2_VERSION = '2.0.0-candidate';
export const COLOR_P2_CONFIG_HASH = 'color_p2_candidate_frozen_2026_10_17';
export const RAW_EUROPEAN_COLOR_PROBABILITY = 18 / 37; // 0.4864864864864865 (48.6486486%)
export const COLOR_P2_STORAGE_KEY = 'color_phase2_blind_validation_run';
export const COLOR_P2_DIAGNOSTIC_STORAGE_KEY = 'color_phase2_diagnostic_run';

export type Phase2Regime =
  | 'BALANCED'
  | 'RED_DOMINANT'
  | 'BLACK_DOMINANT'
  | 'REPEAT_HEAVY'
  | 'SWITCH_HEAVY'
  | 'STREAKING'
  | 'ALTERNATING'
  | 'HIGH_ENTROPY'
  | 'LOW_ENTROPY'
  | 'TRANSITIONING';

/**
 * Diagnostic evidence returned by Phase-2 Candidate Engine.
 */
export interface ColorPhase2Diagnostics {
  redScore: number;
  blackScore: number;
  scoreMargin: number;

  motifEvidence: {
    matchedMotif: string | null;
    supportCount: number;
    smoothedRedProbability: number;
    smoothedBlackProbability: number;
    downweightFactor: number;
    evidenceContribution: number;
  };

  multiWindowEvidence: {
    windows: Record<
      string,
      {
        redShare: number;
        blackShare: number;
        total: number;
      }
    >;
    shortVsLongDivergence: number;
    directionStability: number;
    momentum: number;
    persistence: number;
    favoredColor: 'RED' | 'BLACK' | 'NEUTRAL';
  };

  transitionEvidence: {
    lastColor: RouletteColor;
    transitionSample: number;
    pRedAfterLast: number;
    pBlackAfterLast: number;
    transitionBias: number;
  };

  streakEvidence: {
    currentStreakColor: RouletteColor | null;
    currentRunLength: number;
    alternationLength: number;
    repeatTendency: number;
    switchTendency: number;
    alternationStrength: number;
  };

  regimeEvidence: {
    detectedRegime: Phase2Regime;
    confidence: number;
    entropy: number;
    redRatioLong: number;
  };

  crossTableStabilityEvidence: {
    shrinkageFactor: number;
    ruleConsistencyScore: number;
    sparsePatternPenalty: number;
    historicalStabilityFactor: number;
  };

  independentFamilyAgreementCount: number;
  conflictingFamilyCount: number;
  activeRegime: Phase2Regime;
  historyLength: number;
  historyHash: string;
  calculationId: string;
  engineVersion: string;
  configHash: string;
  timestamp: number;
}

/**
 * Output of Phase-2 Candidate Engine.
 */
export interface ColorPhase2CandidateOutput {
  prediction: PredictedColor;
  signal: SignalQualityLabel;
  diagnostics: ColorPhase2Diagnostics;
}

/**
 * Output of 50-Spin Majority Baseline Competitor.
 */
export interface Majority50BaselineOutput {
  prediction: PredictedColor;
  redCount: number;
  blackCount: number;
  zeroCount: number;
  totalConsidered: number;
  historyAvailable: number;
  calculationId: string;
}

/**
 * Competitor evaluation outcome.
 */
export type CompetitorEvaluationResult = 'HIT' | 'MISS' | 'NOT_EVALUATED';

/**
 * Single immutable Pre-Spin Prediction Cycle containing all three competitors.
 */
export interface ColorP2PredictionCycle {
  id: string;
  validationRunId: string;
  spinNumber: number;
  targetHistoryIndex: number;
  createdAt: number;

  historyLength: number;
  historyHash: string;
  isFrozen: true;

  phase1Prediction: PredictedColor;
  baseline50Prediction: PredictedColor;
  phase2Prediction: PredictedColor;

  phase1Signal: SignalQualityLabel;
  phase2Signal: SignalQualityLabel;

  phase1Diagnostics: {
    predictionId: string;
    redScore: number;
    blackScore: number;
    scoreMargin: number;
    qualityScore: number;
    familyAgreementCount: number;
  };
  baselineDiagnostics: Majority50BaselineOutput;
  phase2Diagnostics: ColorPhase2Diagnostics;

  engineVersions: {
    phase1: string;
    baseline50: string;
    phase2: string;
  };
  configHashes: {
    phase1: string;
    baseline50: string;
    phase2: string;
  };
}

/**
 * Settled evaluation record for a single spin cycle.
 */
export interface ColorP2EvaluationRecord {
  id: string;
  validationRunId: string;
  predictionCycleId: string;
  spinNumber: number;
  actualPocket: number;
  actualColor: RouletteColor;

  phase1Prediction: PredictedColor;
  baseline50Prediction: PredictedColor;
  phase2Prediction: PredictedColor;
  phase2Signal: SignalQualityLabel;

  phase1Result: CompetitorEvaluationResult;
  baseline50Result: CompetitorEvaluationResult;
  phase2Result: CompetitorEvaluationResult;

  settledAt: number;
}

/**
 * Summary metrics for an individual competitor.
 */
export interface CompetitorStats {
  predictions: number;
  hits: number;
  misses: number;
  noSignalCount: number;
  accuracy: number; // hits / (hits + misses)
  coverage: number; // (hits + misses) / totalOpportunities
  diffVsReferencePp: number; // accuracy - 48.6486%
  wilsonCi95: [number, number];
}

/**
 * Signal breakdown metrics for Phase-2.
 */
export interface Phase2SignalBreakdown {
  strong: { predictions: number; hits: number; misses: number; accuracy: number };
  medium: { predictions: number; hits: number; misses: number; accuracy: number };
  weak: { predictions: number; hits: number; misses: number; accuracy: number };
  noSignal: { count: number };
}

/**
 * Immutable Milestone Checkpoint.
 */
export interface ColorP2Checkpoint {
  milestone: 25 | 50 | 100 | 200;
  spinNumber: number;
  timestamp: number;
  totalOpportunities: number;
  phase1: CompetitorStats;
  baseline50: CompetitorStats;
  phase2: CompetitorStats;
  phase2SignalBreakdown: Phase2SignalBreakdown;
  isImmutable: true;
}

/**
 * Full Blind Validation Run state for Color Phase-2.
 */
export interface ColorP2ValidationRun {
  id: string;
  startedAt: number;
  endedAt?: number;
  status: 'ACTIVE' | 'STOPPED' | 'COMPLETED' | 'PRE_FIX_DIAGNOSTIC';

  engineVersion: string;
  configHash: string;
  isConfigLocked: true;

  startingHistoryLength: number;
  startingHistoryHash: string;
  totalOpportunities: number;
  notes: string;

  // Cycles & Evaluations (1:1 per spin)
  predictionCycles: ColorP2PredictionCycle[];
  evaluations: ColorP2EvaluationRecord[];
  pendingCycle: ColorP2PredictionCycle | null;

  checkpoints: ColorP2Checkpoint[];

  // Aggregated Stats
  phase1Stats: CompetitorStats;
  baseline50Stats: CompetitorStats;
  phase2Stats: CompetitorStats;
  phase2SignalBreakdown: Phase2SignalBreakdown;
}

/**
 * Structured read-only audit report for validation integrity verification.
 */
export interface ColorP2IntegrityReport {
  runId: string;
  status: 'ACTIVE' | 'STOPPED' | 'COMPLETED' | 'PRE_FIX_DIAGNOSTIC';
  engineVersion: string;
  configHash: string;
  isConfigLocked: boolean;
  startingHistoryLength: number;
  currentHistoryLength: number;
  freshSpinsCount: number;
  cyclesCount: number;
  evaluationsCount: number;
  pendingTargetSpin: number;
  pendingCycleFrozen: boolean;

  missingCycles: number[];
  missingEvaluations: number[];
  duplicateSpinNumbers: number[];
  duplicateSettlements: number[];
  historyCutoffMismatches: Array<{
    spinNumber: number;
    expectedHistoryLength: number;
    actualHistoryLength: number;
  }>;
  configMismatches: Array<{
    spinNumber: number;
    expectedConfigHash: string;
    actualConfigHash: string;
  }>;
  futureLeakageDetected: boolean;
  futureLeakageDetails: string[];

  competitorAlignment: {
    allEvaluationsAligned: boolean;
    unalignedSpins: number[];
  };

  isCleanAndValid: boolean;
  summary: string;
}

/**
 * Frozen Experiment Configuration schema.
 */
export interface ExperimentConfig {
  version: string;
  configHash: string;
  createdAt: number;
  isLocked: boolean;
  researchDatasetDescription: string;
  candidateDefinitions: {
    competitorA: string;
    competitorB: string;
    competitorC: string;
  };
  thresholds: {
    marginStrong: number;
    marginMedium: number;
    marginWeak: number;
    minAgreementStrong: number;
    minAgreementMedium: number;
    minAgreementWeak: number;
    maxConflictStrong: number;
    maxConflictMedium: number;
    minStabilityStrong: number;
  };
  motifSettings: {
    minMotifLength: number;
    maxMotifLength: number;
    zeroBreaksMotif: boolean;
    minSupportRequired: number;
    bayesianAlpha: number;
    bayesianBeta: number;
  };
  regimeSettings: {
    regimes: Phase2Regime[];
    entropyWindow: number;
    divergenceThreshold: number;
  };
  windowSettings: {
    windows: (number | 'full')[];
  };
  zeroHandling: {
    zeroPocket: number;
    redBlackZeroResult: 'MISS';
    noSignalZeroResult: 'NOT_EVALUATED';
  };
  noSignalRules: {
    minHistoryLength: number;
    minMargin: number;
    abstainOnConflict: boolean;
  };
}
