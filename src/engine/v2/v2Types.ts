import { MissClassification, PocketRankScore, Top18TurnoverDiagnostics } from '../../types/roulette';

export type FamilyId =
  | 'familyA_frequency'
  | 'familyB_recency'
  | 'familyC_transition'
  | 'familyD_markov'
  | 'familyE_wheelGeometry'
  | 'familyF_sectorTransition'
  | 'familyG_candidateDynamics';

export type FamilyActivationState = 'ACTIVE' | 'INACTIVE' | 'SPARSE';

export interface FamilyDiagnostic {
  familyId: FamilyId;
  name: string;
  score: number; // Mean normalized family score (0..1)
  reliability: number; // Reliability score (0..1)
  sampleSize: number;
  activationState: FamilyActivationState;
  pocketScores: Record<string, number>; // Normalized pocket scores (0..1)
}

export interface TransitionModelResult {
  pocketScores: Record<string, number>;
  sampleSize: number;
  reliability: number;
  order1Count: number;
  order2Count: number;
}

export interface MarkovModelResult {
  markovScore: Record<string, number>;
  sampleSize: number;
  orderUsed: 0 | 1 | 2;
  reliability: number;
}

export interface SectorTransitionModelResult {
  sectorScores: Record<string, number>;
  sectorTransitionsCount: number;
  reliability: number;
}

export type RegimeState = 'STABLE' | 'TRANSITIONING' | 'HIGH_VOLATILITY' | 'LOW_INFORMATION';

export interface RegimeDiagnostics {
  state: RegimeState;
  strength: number; // 0..1
  distributionChange: number;
  entropyChange: number;
  sectorDistributionChange: number;
  rankingInstability: number;
  windowDivergence: number;
}

export type CandidateState = 'RISING' | 'FALLING' | 'STABLE' | 'NEWLY_EMERGING';

export interface CandidateDynamicsItem {
  number: string;
  currentRank: number;
  previousRank: number;
  rankVelocity: number;
  threeCycleRankVelocity: number;
  scoreVelocity: number;
  candidateAge: number;
  consecutiveTop18Appearances: number;
  timeSinceTop18Entry: number;
  timeSinceTop18Exit: number;
  state: CandidateState;
}

export type SignalQualityLabelV2 = 'STRONG' | 'MEDIUM' | 'WEAK' | 'NO_SIGNAL';

export interface SignalQualityV2 {
  score: number; // 0..100
  label: SignalQualityLabelV2;
  familyAgreement: number; // 0..1
  rankingSeparation: number;
  top18CutoffMargin: number;
  entropy: number;
  regimeStability: number;
  sampleReliability: number;
  windowAgreement: number;
  rankingStability: number;
}

export interface BoundaryPressureItemV2 {
  rank: number; // 15..24
  number: string;
  score: number;
  distanceFromRank18: number;
  rankVelocity: number;
  familyAgreement: number;
  signalStrength: number;
}

export interface V2PredictionCycle {
  cycleId: string;
  sessionId: string;
  engineVersion: string;
  configHash: string;
  historyHash: string;
  historyVersion: number;
  calculationId: string;
  snapshotId: string;
  timestamp: number;
  targetSpinIndex: number;
  historyCountBeforeSpin: number;
  familyConfiguration: Record<string, number>;
  familyWeights: Record<string, number>;
  familyDiagnostics: Record<string, FamilyDiagnostic>;
  activeFamilies: string[];
  inactiveFamilies: string[];
  effectiveIndependentFamilies: number;
  fullRanking: PocketRankScore[];
  exactTop18: string[];
  scores: Record<string, number>;
  candidateDynamics: Record<string, CandidateDynamicsItem>;
  boundaryPressure: BoundaryPressureItemV2[];
  regime: RegimeDiagnostics;
  signalQuality: SignalQualityV2;
  isNoSignal: boolean;
  top18Turnover: Top18TurnoverDiagnostics;
  actualResult: string | null;
  evaluation: 'HIT' | 'MISS' | 'NO_SIGNAL_HIT' | 'NO_SIGNAL_MISS' | 'PENDING' | 'INTEGRITY_ERROR';
  resolvedAt: number | null;
  missClassification: MissClassification | null;
  integrityStatus: 'VALID' | 'INTEGRITY_ERROR';
}

export interface ReplaySpinRecord {
  testSpinNumber: number;
  targetSpinIndex: number;
  actualResult: string;
  v1Top18: string[];
  v1Rank: number;
  v1Hit: boolean;
  v2Top18: string[];
  v2Rank: number;
  v2Hit: boolean;
  v2SignalQuality: SignalQualityLabelV2;
  v2SignalQualityScore: number;
  v2Regime: RegimeState;
  v2FamilyAgreement: number;
  v2IsNoSignal: boolean;
}

export interface ResearchReplayResult {
  totalSpins: number;
  v1Hits: number;
  v1Misses: number;
  v1HitRate: number;
  v2Hits: number;
  v2Misses: number;
  v2HitRate: number;
  v2SignalQualityBreakdown: {
    strong: { hits: number; total: number; hitRate: number };
    medium: { hits: number; total: number; hitRate: number };
    weak: { hits: number; total: number; hitRate: number };
    noSignal: { hits: number; total: number; hitRate: number };
  };
  contingencyMatrix: {
    bothHit: number;
    v1OnlyHit: number;
    v2OnlyHit: number;
    bothMiss: number;
  };
  familyActivationPercentage: Record<string, number>;
  effectiveIndependentFamiliesAvg: number;
  averageTop18Turnover: number;
  missRankDistributionV2: {
    boundaryMiss: number; // 19..21
    nearMiss: number;     // 22..24
    midMiss: number;      // 25..30
    deepMiss: number;     // 31..37
  };
  perSpinRecords: ReplaySpinRecord[];
}
