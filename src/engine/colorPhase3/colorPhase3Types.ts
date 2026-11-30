import { SpinItem } from '../../types/roulette';
import { PredictedColor, RouletteColor, SignalQualityLabel } from '../colorPrediction/colorTypes';
import { Majority50BaselineOutput, ColorPhase2Diagnostics } from '../colorPhase2/colorPhase2Types';

export { getPocketColor, RED_POCKETS, BLACK_POCKETS, ZERO_POCKETS } from '../colorPrediction/colorTypes';
export type { RouletteColor, PredictedColor, SignalQualityLabel };

export const COLOR_P3_VERSION = '3.0.0-research-frozen';
export const COLOR_P3_CONFIG_HASH = 'color_p3_frozen_nuc7fq_2026';
export const RAW_EUROPEAN_COLOR_PROBABILITY = 18 / 37; // ~0.486486486
export const COLOR_P3_STORAGE_KEY = 'color_phase3_blind_validation_run';

/**
 * Signal levels for Color Phase-3 based on empirical evidence gating.
 */
export type ColorPhase3SignalLevel =
  | 'NO_SIGNAL'
  | 'LOW_EVIDENCE'
  | 'MODERATE_EVIDENCE'
  | 'HIGH_EVIDENCE';

/**
 * Competitor evaluation outcome.
 */
export type CompetitorEvaluationResult = 'HIT' | 'MISS' | 'NOT_EVALUATED';

/**
 * Window metrics for an individual observation horizon.
 */
export interface ColorWindowMetrics {
  windowSize: number | 'full';
  redCount: number;
  blackCount: number;
  zeroCount: number;
  totalConsidered: number;
  redShare: number; // redCount / nonZeroTotal (or 0.5 if 0 nonZero)
  blackShare: number;
  imbalance: number; // |redShare - 0.5|
  entropy: number;
}

/**
 * Raw descriptive pre-spin features extracted strictly before target spin.
 */
export interface ColorPhase3RawFeatures {
  windows: {
    w5: ColorWindowMetrics;
    w10: ColorWindowMetrics;
    w15: ColorWindowMetrics;
    w20: ColorWindowMetrics;
    w30: ColorWindowMetrics;
    w50: ColorWindowMetrics;
    w75: ColorWindowMetrics;
    w100: ColorWindowMetrics;
    full: ColorWindowMetrics;
  };
  streak: {
    currentStreakColor: RouletteColor | null;
    currentStreakLength: number;
    alternationStreakLength: number;
  };
  transition: {
    lastColor: RouletteColor;
    rrCount: number;
    rbCount: number;
    brCount: number;
    bbCount: number;
    pRedAfterLast: number;
    pBlackAfterLast: number;
  };
  divergence: {
    div_w5_w20: number;
    div_w10_w30: number;
    div_w10_w50: number;
    div_w20_w50: number;
    div_w20_w100: number;
  };
  slope: number;
  dispersion: number;
}

export interface ColorPhase3RedundancyGroupItem {
  score: number; // [-0.5, 0.5] centered at 0
  favoredColor: 'RED' | 'BLACK' | 'NEUTRAL';
  magnitude: number;
  modelDirection?: 'RED' | 'BLACK' | 'NEUTRAL';
  effectiveContribution?: number;
}

/**
 * Five collapsed non-redundant evidence groups.
 */
export interface ColorPhase3RedundancyGroups {
  shortMomentum: ColorPhase3RedundancyGroupItem;
  mediumHorizon: ColorPhase3RedundancyGroupItem;
  longBaseline: ColorPhase3RedundancyGroupItem;
  divergence: ColorPhase3RedundancyGroupItem;
  transition: ColorPhase3RedundancyGroupItem;
  rawGroupCount: number;
  effectiveIndependentEvidenceCount: number;
  conflictingGroupCount: number;
}

/**
 * Output of Color Phase-3 Research Engine.
 */
export interface ColorPhase3Output {
  predictedColor: PredictedColor;
  estimatedProbability: number; // Calibrated probability of the predicted color (or 0.50 if NO_SIGNAL)
  pRed: number; // Calibrated conditional P(RED | non-zero)
  pBlack: number; // Calibrated conditional P(BLACK | non-zero)
  signalLevel: ColorPhase3SignalLevel;
  uncertainty: number; // [0, 1]
  developmentSupport: number; // Historical spins available
  effectiveIndependentEvidenceCount: number;
  features: ColorPhase3RawFeatures;
  redundancyGroups: ColorPhase3RedundancyGroups;
  calculationId: string;
  timestamp: number;
  engineVersion: string;
  configHash: string;
}

/**
 * Frozen Prediction Cycle containing all four competitors.
 */
export interface ColorP3PredictionCycle {
  id: string;
  validationRunId: string;
  spinNumber: number; // Starts at 1 for Phase-3
  targetHistoryIndex: number;
  createdAt: number;

  historyLength: number;
  historyHash: string;
  isFrozen: true;

  // 4-Way Competitor Predictions
  phase1Prediction: PredictedColor;
  phase1Signal: SignalQualityLabel;
  baseline50Prediction: PredictedColor;
  phase2Prediction: PredictedColor;
  phase2Signal: SignalQualityLabel;
  phase3Prediction: PredictedColor;
  phase3Signal: ColorPhase3SignalLevel;
  phase3Probability: number;
  phase3Uncertainty: number;
  phase3EvidenceCount: number;

  // Pre-spin Diagnostics Snapshots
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
  phase3Output: ColorPhase3Output;

  engineVersions: {
    phase1: string;
    baseline50: string;
    phase2: string;
    phase3: string;
  };
  configHashes: {
    phase1: string;
    baseline50: string;
    phase2: string;
    phase3: string;
  };
}

/**
 * Settled evaluation record for an individual spin in Phase-3.
 */
export interface ColorP3EvaluationRecord {
  id: string;
  validationRunId: string;
  predictionCycleId: string;
  spinNumber: number;
  actualPocket: string | number;
  actualColor: RouletteColor;

  phase1Prediction: PredictedColor;
  phase1Result: CompetitorEvaluationResult;

  baseline50Prediction: PredictedColor;
  baseline50Result: CompetitorEvaluationResult;

  phase2Prediction: PredictedColor;
  phase2Result: CompetitorEvaluationResult;

  phase3Prediction: PredictedColor;
  phase3Result: CompetitorEvaluationResult;
  phase3Signal: ColorPhase3SignalLevel;
  phase3Probability: number;
  phase3Uncertainty: number;

  settledAt: number;
}

/**
 * Summary metrics for an individual competitor.
 */
export interface ColorP3CompetitorStats {
  predictions: number;
  hits: number;
  misses: number;
  noSignalCount: number;
  accuracy: number; // hits / (hits + misses)
  coverage: number; // (hits + misses) / totalOpportunities
  diffVsReferencePp: number; // accuracy - 48.6486%
  wilsonCi95: [number, number];
  // Transparent directional & green breakdown
  redPredictions?: number;
  redHits?: number;
  redMisses?: number;
  redAccuracy?: number;
  blackPredictions?: number;
  blackHits?: number;
  blackMisses?: number;
  blackAccuracy?: number;
  greenCount?: number;
}

/**
 * Signal-level breakdown for Phase-3.
 */
export interface ColorP3SignalBreakdown {
  highEvidence: { predictions: number; hits: number; misses: number; accuracy: number };
  moderateEvidence: { predictions: number; hits: number; misses: number; accuracy: number };
  lowEvidence: { predictions: number; hits: number; misses: number; accuracy: number };
  noSignal: { count: number };
}

/**
 * Anti-Inertia Diagnostics.
 */
export interface ColorP3AntiInertiaDiagnostics {
  redCount: number;
  blackCount: number;
  noSignalCount: number;
  repeatRate: number;
  switchRate: number;
  longestRedStreak: number;
  longestBlackStreak: number;
  predictionEntropy: number;
}

/**
 * Milestone Checkpoint for Phase-3 (25, 50, 100, 150, 200).
 */
export interface ColorP3Checkpoint {
  milestone: 25 | 50 | 100 | 150 | 200;
  spinNumber: number;
  timestamp: number;
  totalOpportunities: number;
  phase1: ColorP3CompetitorStats;
  baseline50: ColorP3CompetitorStats;
  phase2: ColorP3CompetitorStats;
  phase3: ColorP3CompetitorStats;
  phase3SignalBreakdown: ColorP3SignalBreakdown;
  antiInertiaDiagnostics: ColorP3AntiInertiaDiagnostics;
  brierScore: number;
  isImmutable: true;
}

/**
 * Full Blind Validation Run state for Color Phase-3.
 */
export interface ColorP3ValidationRun {
  id: string;
  startedAt: number;
  endedAt?: number;
  status: 'ACTIVE' | 'STOPPED' | 'COMPLETED';

  engineVersion: string;
  configHash: string;
  isConfigLocked: true;

  startingHistoryLength: number;
  startingHistoryHash: string;
  totalOpportunities: number; // Total evaluated spins in this run
  notes: string;

  predictionCycles: ColorP3PredictionCycle[];
  evaluations: ColorP3EvaluationRecord[];
  pendingCycle: ColorP3PredictionCycle | null;

  checkpoints: ColorP3Checkpoint[];

  // Aggregated Stats
  phase1Stats: ColorP3CompetitorStats;
  baseline50Stats: ColorP3CompetitorStats;
  phase2Stats: ColorP3CompetitorStats;
  phase3Stats: ColorP3CompetitorStats;
  phase3SignalBreakdown: ColorP3SignalBreakdown;
  antiInertiaDiagnostics: ColorP3AntiInertiaDiagnostics;
  brierScore: number;
}

/**
 * Integrity Report for Phase-3 Validation.
 */
export interface ColorP3IntegrityReport {
  runId: string;
  status: 'ACTIVE' | 'STOPPED' | 'COMPLETED';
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
  monotonicSequenceVerified?: boolean;
  warmupOffsetDetected?: number;
  unsettledDuplicateCycles?: number[];

  competitorAlignment: {
    allEvaluationsAligned: boolean;
    unalignedSpins: number[];
  };

  isCleanAndValid: boolean;
  summary: string;
}
