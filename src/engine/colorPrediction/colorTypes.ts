import { SpinItem } from '../../types/roulette';

export type RouletteColor = 'RED' | 'BLACK' | 'ZERO';
export type PredictedColor = 'RED' | 'BLACK' | 'NO_SIGNAL';
export type SignalQualityLabel = 'STRONG' | 'MEDIUM' | 'WEAK' | 'NO_SIGNAL';
export type ColorRegime = 'STABLE' | 'SHIFTING' | 'VOLATILE' | 'LOW_INFORMATION';

export const RAW_COLOR_REFERENCE = 18 / 37; // 48.6486486486%
export const EVEN_MONEY_BREAK_EVEN = 0.50;  // 50.00%
export const COLOR_PHASE1_VERSION = '1.0.0-research';
export const COLOR_PHASE1_CONFIG_HASH = 'color_p1_frozen_2026_10_16';

export const RED_POCKETS: number[] = [
  1, 3, 5, 7, 9,
  12, 14, 16, 18,
  19, 21, 23, 25, 27,
  30, 32, 34, 36,
];

export const BLACK_POCKETS: number[] = [
  2, 4, 6, 8, 10, 11,
  13, 15, 17,
  20, 22, 24, 26, 28, 29,
  31, 33, 35,
];

export const ZERO_POCKETS: number[] = [0];
export const GREEN_POCKETS: (string | number)[] = [0, '0', '00'];

/**
 * Maps a pocket string or number to RouletteColor ('RED' | 'BLACK' | 'ZERO').
 * Explicitly treats European '0' and American '00' as 'ZERO' (Green).
 * Never classifies green as RED or BLACK.
 */
export function getPocketColor(pocket: string | number): RouletteColor {
  if (pocket === '0' || pocket === '00' || pocket === 0) return 'ZERO';
  const n = typeof pocket === 'string' ? parseInt(pocket, 10) : pocket;
  if (isNaN(n) || n === 0) return 'ZERO';
  if (RED_POCKETS.includes(n)) return 'RED';
  if (BLACK_POCKETS.includes(n)) return 'BLACK';
  return 'ZERO';
}

/**
 * Output of an individual feature family for color prediction.
 */
export interface FamilyColorOutput {
  familyId: string;
  familyName: string;
  preference: 'RED' | 'BLACK' | 'NEUTRAL';
  redScore: number;       // 0 to 100
  blackScore: number;     // 0 to 100
  evidenceStrength: number; // 0 to 1
  sampleSize: number;
  reliability: number;     // 0 to 1
  uncertainty: number;     // 0 to 1
  diagnostics?: Record<string, unknown>;
}

/**
 * Feature Family A: Multi-Window Frequency Statistics
 */
export interface MultiWindowFrequencyWindow {
  window: number | 'full';
  redCount: number;
  blackCount: number;
  zeroCount: number;
  total: number;
  redRate: number;
  blackRate: number;
  expectedRate: number;
  redDeviation: number;
  blackDeviation: number;
}

export interface MultiWindowFrequencyStats {
  windows: Record<string, MultiWindowFrequencyWindow>;
  shortVsMediumMovement: number; // rate(5) - rate(20)
  mediumVsLongMovement: number;  // rate(20) - rate(50)
  momentum: number;              // weighted momentum
  acceleration: number;          // rate change acceleration
}

/**
 * Feature Family B: Bayesian Transition Model Statistics
 */
export interface TransitionContextStats {
  sampleSize: number;
  rawProbability: number;
  priorProbability: number;
  shrunkProbability: number;
  reliability: number;
}

export interface ColorTransitionStats {
  currentState: RouletteColor;
  transitionsFromCurrent: Record<RouletteColor, TransitionContextStats>;
  allTransitions: Record<string, number>;
  sampleSize: number;
  overallReliability: number;
}

/**
 * Feature Family C: Markov Sequence Statistics
 */
export interface ColorMarkovStats {
  context: string;
  orderUsed: 1 | 2 | 3 | 0;
  sampleSize: number;
  backoffLevel: number;
  reliability: number;
  smoothedProbability: Record<RouletteColor, number>;
}

/**
 * Feature Family D: Streak / Run Structure Statistics
 */
export interface ColorStreakStats {
  currentRedStreak: number;
  currentBlackStreak: number;
  recentMaxRedStreak: number;
  recentMaxBlackStreak: number;
  repeatRate: number;
  switchRate: number;
  alternationLength: number;
  twoRunActive: boolean;
  threeRunActive: boolean;
  reliability: number;
}

/**
 * Feature Family E: Recency / Gap Statistics
 */
export interface ColorGapStats {
  spinsSinceLastRed: number;
  spinsSinceLastBlack: number;
  spinsSinceZero: number;
  redMeanGap: number;
  redMedianGap: number;
  redGapVolatility: number;
  blackMeanGap: number;
  blackMedianGap: number;
  blackGapVolatility: number;
  reliability: number;
}

/**
 * Feature Family F: Regime / Change Point Statistics
 */
export interface ColorRegimeStats {
  regime: ColorRegime;
  regimeStrength: number;
  distributionShiftScore: number;
  windowDivergences: {
    w5_vs_w20: number;
    w10_vs_w30: number;
    w20_vs_w50: number;
    w30_vs_w100: number;
  };
  reliability: number;
}

/**
 * Feature Family G: Entropy / Uncertainty Statistics
 */
export interface ColorEntropyStats {
  shannonEntropy: number;       // 0 to 1 normalized
  uncertaintyScore: number;     // 0 to 1
  entropyPenalty: number;       // penalty factor applied to confidence
  isHighUncertainty: boolean;
}

/**
 * Feature Family H: Sequence Motifs Statistics
 */
export interface ColorMotifStats {
  matchedMotif: string | null;
  support: number;
  nextStateDistribution: Record<RouletteColor, number>;
  recency: number;
  sampleSize: number;
  reliability: number;
}

/**
 * Feature Family I: Analog Window Search Statistics
 */
export interface ColorAnalogStats {
  numberOfMatches: number;
  averageSimilarity: number;
  redFollowCount: number;
  blackFollowCount: number;
  zeroFollowCount: number;
  reliability: number;
}

/**
 * Feature Family J: Prediction Calibration Memory
 */
export interface ColorCalibrationMemoryStats {
  recentRedReliability: number;
  recentBlackReliability: number;
  signalLevelReliability: Record<SignalQualityLabel, number>;
  regimeSpecificHitRate: number;
  totalPriorSettledEvaluated: number;
  reliability: number;
}

/**
 * Family Independence and De-correlation
 */
export interface ColorFamilyIndependence {
  effectiveIndependentFamilies: number;
  familyAgreement: number; // 0 to 1
  familyConflict: number;  // 0 to 1
  clusterAgreements: {
    frequencyMomentum: 'RED' | 'BLACK' | 'NEUTRAL';
    sequentialDynamics: 'RED' | 'BLACK' | 'NEUTRAL';
    patternsMotifs: 'RED' | 'BLACK' | 'NEUTRAL';
    analogRecency: 'RED' | 'BLACK' | 'NEUTRAL';
    calibrationEntropy: 'RED' | 'BLACK' | 'NEUTRAL';
  };
}

/**
 * Signal Quality Output
 */
export interface ColorSignalQualityResult {
  score: number; // 0 to 100
  label: SignalQualityLabel;
  scoreMargin: number;
  effectiveIndependentFamilies: number;
  familyAgreement: number;
  transitionReliability: number;
  markovReliability: number;
  motifReliability: number;
  analogReliability: number;
  regimeStability: number;
  entropy: number;
  sampleAdequacy: number;
  isActionable: boolean;
  shouldAbstain: boolean;
}

/**
 * Immutable Pre-Spin Snapshot
 */
export interface ColorPreSpinSnapshot {
  predictionId: string;
  validationRunId: string;
  spinNumber: number;
  historyLength: number;
  historyHash: string;
  engineVersion: string;
  configHash: string;
  redScore: number;
  blackScore: number;
  scoreMargin: number;
  predictedColor: PredictedColor;
  signalQuality: ColorSignalQualityResult;
  confidenceScore: number;
  regime: ColorRegime;
  entropy: number;
  familyOutputs: Record<string, FamilyColorOutput>;
  familyReliabilities: Record<string, number>;
  effectiveIndependentFamilies: number;
  zeroDiagnostic: {
    zeroProbabilityDiagnostic: number;
    zeroRecency: number;
    zeroFrequency10: number;
    zeroFrequency50: number;
  };
  createdAt: number;
}

/**
 * Settlement Record
 */
export interface ColorSettlementRecord {
  validationRunId: string;
  validationSpinNumber: number;
  spinIndex: number;
  historyHash: string;
  configHash: string;
  preSpinSnapshot: ColorPreSpinSnapshot;
  actualNumber: number;
  actualColor: RouletteColor;
  isHit: boolean;
  isMiss: boolean;
  isNotBet: boolean;
  isActionable: boolean;
  lossCausedByZero: boolean;
  settledAt: number;
}

/**
 * Checkpoint Snapshot
 */
export interface ColorCheckpoint {
  checkpointSpinCount: number;
  totalSpins: number;
  predictionsIssued: number;
  coverageRate: number;
  hits: number;
  misses: number;
  hitRate: number;
  rawReference: number;
  liftPp: number;
  strongHitRate: number;
  mediumHitRate: number;
  weakHitRate: number;
  redHitRate: number;
  blackHitRate: number;
  zeroCount: number;
  timestamp: number;
}

/**
 * Confidence Calibration Bucket
 */
export interface ColorCalibrationBucket {
  range: string;
  minConfidence: number;
  maxConfidence: number;
  total: number;
  hits: number;
  misses: number;
  empiricalHitRate: number;
}

/**
 * Miss Streak Detail (for streaks >= 3)
 */
export interface MissStreakDetail {
  streakLength: number;
  spins: {
    spinNumber: number;
    spinIndex: number;
    predictedColor: PredictedColor;
    actualColor: RouletteColor;
    actualNumber: number;
    signalQuality: SignalQualityLabel;
    regime: ColorRegime;
  }[];
}

/**
 * Bankroll Simulation State (Informational)
 */
export interface ColorBankrollSimulation {
  startingBankroll: number;
  stakePerPrediction: number;
  totalAmountStaked: number;
  grossReturns: number;
  netPnl: number;
  endingBankroll: number;
  lowestBankroll: number;
  highestBankroll: number;
  maxDrawdown: number;
  becameInsufficient: boolean;
}

/**
 * Color Blind Validation Run State
 */
export interface ColorValidationRun {
  validationRunId: string;
  status: 'ACTIVE' | 'STOPPED';
  createdAt: number;
  startedAtSpinIndex: number;
  historyCountBeforeStart: number;
  isConfigLocked: boolean;

  engineVersion: string;
  configHash: string;

  records: ColorSettlementRecord[];
  pendingPreSpinSnapshot: ColorPreSpinSnapshot | null;
  checkpoints: ColorCheckpoint[];

  totalSpins: number;
  predictionsIssued: number;
  noSignalCount: number;
  coverageRate: number;

  hits: number;
  misses: number;
  hitRate: number;
  baselineRate: number;
  liftPp: number;
  wilsonCi95: [number, number];

  redPredictions: { total: number; hits: number; misses: number; hitRate: number };
  blackPredictions: { total: number; hits: number; misses: number; hitRate: number };

  zeroCount: number;
  zeroLossesCount: number;

  signalQualityStats: Record<
    SignalQualityLabel,
    { total: number; hits: number; misses: number; hitRate: number; coverage: number }
  >;

  calibrationBuckets: ColorCalibrationBucket[];

  hitStreak: number;
  missStreak: number;
  longestHitStreak: number;
  longestMissStreak: number;
  missStreaksGte3: MissStreakDetail[];

  bankrollSimulation: ColorBankrollSimulation;
}
