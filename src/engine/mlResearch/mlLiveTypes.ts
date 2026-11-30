import { MLCalibrationBin, MLConfusionMatrix, MLFeatureVector, MLModelId } from './mlTypes';

export type MLLiveDataTier = 'TRAIN' | 'VALIDATION' | 'HOLDOUT' | 'LIVE_STREAM';

export type MLDelayedEvaluationVerdict = 'HIT' | 'MISS' | 'ZERO_LOSS' | 'ABSTAINED';

export interface MLModelInference {
  modelId: MLModelId;
  modelVersion: string;
  pRed: number;
  pBlack: number;
  margin: number;
  confidence: number;
  uncertainty: number;
  predictedClass: 'RED' | 'BLACK' | 'NO_SIGNAL';
}

export interface MLModelDelayedEvaluation {
  modelId: MLModelId;
  verdict: MLDelayedEvaluationVerdict;
  isHit: boolean | null;
  brierContribution: number;
  logLossContribution: number;
}

export interface MLLiveArchivedCycle {
  cycleId: string;
  spinNumber: number;
  spinIndex: number;
  tier: MLLiveDataTier;
  features: MLFeatureVector;
  featureHash: string;
  preSpinTimestamp: number;
  inferences: Record<MLModelId, MLModelInference>;
  status: 'ARCHIVED_PENDING' | 'EVALUATED';
  actualOutcome?: {
    number: string;
    color: 'RED' | 'BLACK' | 'ZERO';
    pocket: number | string;
    settledAt: number;
  };
  evaluations?: Record<MLModelId, MLModelDelayedEvaluation>;
}

export interface MLLiveTierMetrics {
  tier: MLLiveDataTier;
  sampleCount: number;
  actionableDecisions: number;
  abstentions: number;
  coveragePercentage: number;
  hits: number;
  misses: number;
  actionableAccuracy: number;
  overallAccuracy: number;
  brierScore: number;
  logLoss: number;
  wilsonCi95: [number, number];
  confusionMatrix: MLConfusionMatrix;
  calibrationBins: MLCalibrationBin[];
}

export interface MLLiveChronologicalIntegrity {
  isMonotonic: boolean;
  zeroFutureLeakage: boolean;
  featureHashIntegrity: boolean;
  delayedEvaluationGuaranteed: boolean;
  violationsDetected: string[];
}

export interface MLLiveModelInfo {
  modelId: MLModelId;
  modelName: string;
  version: string;
  status: string;
  featuresUsed: number;
  mathSummary: string;
}

export interface MLLiveMonitorState {
  totalSampleSize: number;
  tierCounts: Record<MLLiveDataTier, number>;
  latestPreSpinArchive: MLLiveArchivedCycle | null;
  modelStatuses: Record<MLModelId, MLLiveModelInfo>;
  tierMetrics: Record<MLLiveDataTier, Record<MLModelId, MLLiveTierMetrics>>;
  overallMetrics: Record<MLModelId, MLLiveTierMetrics>;
  archivedCyclesLog: MLLiveArchivedCycle[];
  chronologicalIntegrity: MLLiveChronologicalIntegrity;
}
