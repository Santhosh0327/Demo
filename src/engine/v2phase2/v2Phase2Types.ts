import { PocketRankScore, SpinItem, WheelType } from '../../types/roulette';
import { RegimeState, SignalQualityLabelV2 } from '../v2/v2Types';

/**
 * Standard Roulette Dozens:
 * D1 = 1–12
 * D2 = 13–24
 * D3 = 25–36
 * Note: 0 belongs to none of the three dozens.
 */
export type DozenId = 'D1' | 'D2' | 'D3';
export type DozenPair = 'D1_D2' | 'D1_D3' | 'D2_D3';

export const DOZEN_POCKETS: Record<DozenId, readonly string[]> = {
  D1: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  D2: ['13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24'],
  D3: ['25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '35', '36'],
};

export function getPocketDozen(pocketStr: string): DozenId | null {
  const n = parseInt(pocketStr, 10);
  if (isNaN(n) || n === 0) return null;
  if (n >= 1 && n <= 12) return 'D1';
  if (n >= 13 && n <= 24) return 'D2';
  if (n >= 25 && n <= 36) return 'D3';
  return null;
}

/** Mathematical Raw Coverage Reference */
export const RAW_TOP18_COVERAGE_REFERENCE = 48.64864864864865; // 18 / 37
export const RAW_TWO_DOZEN_COVERAGE_REFERENCE = 64.86486486486487; // 24 / 37

export type SignalQualityLabelPhase2 = 'STRONG' | 'MEDIUM' | 'WEAK' | 'NO_SIGNAL';

export interface ReliabilityShrinkageResult {
  sampleSize: number;
  rawEstimate: number;
  priorEstimate: number;
  reliability: number;
  shrunkEstimate: number;
  backoffLevel: number; // 0 = global prior, 1 = order-1, 2 = order-2
}

export interface MarkovModelPhase2Result {
  pocketScores: Record<string, number>;
  orderUsed: 0 | 1 | 2;
  sampleSize: number;
  backoffUsed: 'ORDER_2' | 'ORDER_1' | 'GLOBAL_PRIOR';
  smoothedProbability: Record<string, number>;
  reliability: number;
  diagnostics: Record<string, ReliabilityShrinkageResult>;
}

export interface TransitionModelPhase2Result {
  pocketScores: Record<string, number>;
  contextPocket: string;
  sampleSize: number;
  rawTransitionProbability: Record<string, number>;
  shrunkProbability: Record<string, number>;
  reliability: number;
}

export interface RegimeAdaptiveDynamicsItem {
  number: string;
  currentRank: number;
  previousRank: number;
  rankVelocity: number;
  threeCycleRankVelocity: number;
  scoreVelocity: number;
  candidateAge: number;
  persistenceContribution: number;
  turnoverPressure: number;
  regimeAdjustment: number;
  state: 'STABLE' | 'RISING' | 'FALLING' | 'NEWLY_EMERGING';
}

export interface MultiWindowEvidence {
  shortTermScore: Record<string, number>;   // windows 5, 10
  mediumTermScore: Record<string, number>;  // windows 20, 30
  longTermScore: Record<string, number>;    // windows 50, 100, full
  windowAgreement: number; // 0..1
  windowConflict: number;  // 0..1
}

export interface FamilyCorrelationDiagnostic {
  correlationMatrix: Record<string, Record<string, number>>;
  familyClusters: Array<{ name: string; families: string[]; effectiveWeight: number }>;
  effectiveIndependentFamilyCount: number;
}

export interface SignalQualityPhase2Result {
  score: number; // 0..100
  label: SignalQualityLabelPhase2;
  gatingFactor: number;
  familyReliability: number;
  rankingSeparation: number;
  effectiveIndependentFamilies: number;
  windowAgreement: number;
  regimeStability: number;
  boundaryInstability: number;
  isActionable: boolean;
}

export interface V2Phase2PredictionCycle {
  engineVersion: string;
  configHash: string;
  cycleId: string;
  snapshotId: string;
  sessionId: string;
  targetSpinIndex: number;
  historyCountBeforeSpin: number;
  historyHashBeforeSpin: string;
  createdAt: number;

  exactTop18: string[];
  fullRanking: PocketRankScore[];
  pocketScores: Record<string, number>;

  familyScores: Record<string, Record<string, number>>;
  familyReliabilities: Record<string, number>;
  activeFamilies: string[];

  candidateDynamics: Record<string, RegimeAdaptiveDynamicsItem>;
  multiWindowEvidence: MultiWindowEvidence;
  correlationDiagnostic: FamilyCorrelationDiagnostic;
  regime: {
    state: RegimeState;
    strength: number;
    windowDivergence: number;
  };
  signalQuality: SignalQualityPhase2Result;
}

// ── TWO-DOZEN MODULE TYPES ──────────────────────────────────────────────

export interface DozenScoreEntry {
  dozen: DozenId;
  pockets: readonly string[];
  rank: 1 | 2 | 3;
  score: number;
  isSelected: boolean; // Top 2 are selected
  frequencyRate: number;
  recencyGap: number;
  transitionScore: number;
  markovScore: number;
  momentumScore: number;
}

export interface DozenSignalQualityResult {
  score: number; // 0..100
  label: SignalQualityLabelPhase2;
  margin2vs3: number;
  transitionReliability: number;
  windowAgreement: number;
  entropy: number;
  sampleSize: number;
}

export interface TwoDozenPredictionCycle {
  engineVersion: string;
  configHash: string;
  predictionId: string;
  targetSpinIndex: number;
  historyCountBeforeSpin: number;
  historyHashBeforeSpin: string;
  createdAt: number;

  dozens: Record<DozenId, DozenScoreEntry>;
  selectedDozens: [DozenId, DozenId];
  selectedPair: DozenPair;
  excludedDozen: DozenId;
  pocketsCovered: string[]; // 24 numbers

  signalQuality: DozenSignalQualityResult;
  regime: RegimeState;

  diagnostics: {
    entropy: number;
    multiWindowFrequencies: {
      w5: Record<DozenId, number>;
      w15: Record<DozenId, number>;
      w30: Record<DozenId, number>;
      w60: Record<DozenId, number>;
    };
    transitionMatrix: Record<DozenId, Record<DozenId, number>>;
    zeroSpinsInHistory: number;
    zeroRateHistory: number;
  };
}

// ── BLIND VALIDATION DATA STRUCTURES ───────────────────────────────────

export interface Phase2ValidationSpinRecord {
  validationRunId: string;
  spinNumber: number; // 1, 2, 3...
  spinIndex: number;  // absolute index in session history
  actualNumber: string;
  actualDozen: DozenId | null; // null if 0
  settledAt: number;

  // 1. Production V1 Evaluation
  v1: {
    cycleId: string;
    configHash: string;
    exactTop18: readonly string[];
    actualPreSpinRank: number;
    evaluation: 'HIT' | 'MISS';
  };

  // 2. V2 Phase-1 Frozen Evaluation
  v2Phase1: {
    cycleId: string;
    configHash: string;
    exactTop18: readonly string[];
    actualPreSpinRank: number;
    evaluation: 'HIT' | 'MISS';
    signalQualityLabel: SignalQualityLabelV2;
  };

  // 3. V2 Phase-2 Research Evaluation
  v2Phase2: {
    cycleId: string;
    configHash: string;
    exactTop18: readonly string[];
    fullRanking: readonly { number: string; rank: number; score: number }[];
    actualPreSpinRank: number;
    actualPreSpinScore: number;
    evaluation: 'HIT' | 'MISS';
    signalQuality: SignalQualityPhase2Result;
    regime: RegimeState;
    turnover: number;
  };

  // 4. Two-Dozen Prediction Evaluation
  twoDozen: {
    predictionId: string;
    configHash: string;
    selectedDozens: [DozenId, DozenId];
    selectedPair: DozenPair;
    excludedDozen: DozenId;
    actualDozenRank: 1 | 2 | 3 | 'ZERO';
    evaluation: 'HIT' | 'MISS';
    isZero: boolean;
    dozenScores: Record<DozenId, number>;
    signalQuality: DozenSignalQualityResult;
  };
}

export interface Phase2ValidationCheckpoint {
  milestone: 25 | 50 | 100 | 200;
  reachedAt: number;
  totalSpins: number;

  top18: {
    v1: { hits: number; misses: number; hitRate: number; diffPp: number };
    v2p1: { hits: number; misses: number; hitRate: number; diffPp: number };
    v2p2: { hits: number; misses: number; hitRate: number; diffPp: number };
    baselineReference: number;
  };

  twoDozen: {
    hits: number;
    misses: number;
    hitRate: number;
    diffPp: number;
    baselineReference: number;
    zeroCount: number;
    zeroRate: number;
    pairBreakdown: Record<DozenPair, { n: number; hits: number; misses: number; hitRate: number }>;
  };
}

export interface Phase2BlindValidationRun {
  validationRunId: string;
  sessionId: string;
  status: 'ACTIVE' | 'STOPPED' | 'INVALIDATED_BY_CONFIG_CHANGE';
  v1ConfigHash: string;
  v2Phase1ConfigHash: string;
  v2Phase2ConfigHash: string;
  twoDozenConfigHash: string;
  isConfigLocked: boolean;
  createdAt: number;
  stoppedAt?: number;

  startSpinIndex: number;
  startHistoryCount: number;

  // Validation Counters (strictly new validation, 0 starts)
  totalSpins: number;

  // Top18 3-Way Counters
  top18: {
    v1: { hits: number; misses: number; hitRate: number; diffPp: number };
    v2p1: { hits: number; misses: number; hitRate: number; diffPp: number };
    v2p2: { hits: number; misses: number; hitRate: number; diffPp: number };
    streaks: {
      v1: { currentHit: number; currentMiss: number; maxHit: number; maxMiss: number };
      v2p1: { currentHit: number; currentMiss: number; maxHit: number; maxMiss: number };
      v2p2: { currentHit: number; currentMiss: number; maxHit: number; maxMiss: number };
    };
    agreementMatrix: {
      allThreeHit: number;
      allThreeMiss: number;
      v1Only: number;
      v2p1Only: number;
      v2p2Only: number;
      v1_v2p1_hit: number;
      v1_v2p2_hit: number;
      v2p1_v2p2_hit: number;
    };
    v2p2SignalQualityBreakdown: {
      strong: { hits: number; total: number; hitRate: number };
      medium: { hits: number; total: number; hitRate: number };
      weak: { hits: number; total: number; hitRate: number };
      noSignal: { hits: number; total: number; hitRate: number };
    };
  };

  // Two-Dozen Counters
  twoDozen: {
    hits: number;
    misses: number;
    hitRate: number;
    diffPp: number;
    zeroCount: number;
    zeroRate: number;
    streaks: {
      currentHit: number;
      currentMiss: number;
      maxHit: number;
      maxMiss: number;
    };
    pairs: Record<DozenPair, { n: number; hits: number; misses: number; hitRate: number }>;
    actualDozenRankings: {
      rank1: { count: number; rate: number };
      rank2: { count: number; rate: number };
      rank3: { count: number; rate: number };
      zero: { count: number; rate: number };
    };
    excludedDiagnostics: Record<DozenId, { excludedCount: number; missPushedToThisDozen: number }>;
    signalQualityBreakdown: {
      strong: { hits: number; total: number; hitRate: number };
      medium: { hits: number; total: number; hitRate: number };
      weak: { hits: number; total: number; hitRate: number };
      noSignal: { hits: number; total: number; hitRate: number };
    };
  };

  checkpoints: Phase2ValidationCheckpoint[];

  pendingPreSpinSnapshot: {
    spinNumber: number;
    targetSpinIndex: number;
    historyHash: string;
    v1Cycle: any;
    v2p1Cycle: any;
    v2p2Cycle: V2Phase2PredictionCycle;
    twoDozenCycle: TwoDozenPredictionCycle;
    frozenAt: number;
  } | null;

  records: Phase2ValidationSpinRecord[];
}
