/**
 * Types for the Isolated Synthetic ML Next-Output Prediction Demo
 * Strictly non-gambling sequential binary signal (Class A vs Class B).
 */

export type SyntheticClass = 'A' | 'B';

export type SyntheticModelId =
  | 'logistic_regression'
  | 'gaussian_naive_bayes'
  | 'gradient_boosted_trees';

export interface SyntheticRawObservation {
  t: number;
  classLabel: SyntheticClass;
  binaryTarget: 0 | 1; // 0 = A, 1 = B
  continuousSignal: number;
}

export interface SyntheticFeatureVector {
  lag1: number;
  lag2: number;
  lag3: number;
  rollingMean5: number;
  rollingMean15: number;
  momentumDiff: number;
  streakNorm: number;
  alternationRate: number;
  sensorTelemetry: number;
  cyclicalPhase: number;
}

export interface SyntheticSample {
  t: number;
  rawFeatures: number[];
  normalizedFeatures: number[];
  target: 0 | 1;
  classLabel: SyntheticClass;
}

export interface NormalizationParams {
  means: number[];
  stds: number[];
  fittedOnCount: number;
}

export interface ModelInferenceResult {
  modelId: SyntheticModelId;
  modelName: string;
  predictedClass: SyntheticClass;
  confidence: number; // 0.50 to 1.00
  probA: number; // 0.00 to 1.00
  probB: number; // 0.00 to 1.00
  margin: number; // |probB - 0.5|
}

export interface StepEvaluationRecord {
  stepIndex: number;
  t: number;
  predictedClass: SyntheticClass;
  actualClass: SyntheticClass;
  confidence: number;
  verdict: 'HIT' | 'MISS';
  isHit: boolean;
  selectedModelId: SyntheticModelId;
  modelInferences: Record<SyntheticModelId, ModelInferenceResult>;
  timestamp: number;
  cumulativeAccuracy?: number;
  manualSensorValue?: number;
  isManualObservation?: boolean;
}

export interface ModelCumulativeMetrics {
  modelId: SyntheticModelId;
  modelName: string;
  totalEvaluated: number;
  hits: number;
  misses: number;
  accuracy: number; // 0 to 100%
  meanConfidence: number; // 0 to 100%
  meanBrier: number;
  meanLogLoss: number;
  activeStreak: number;
  maxHitStreak?: number;
  maxMissStreak?: number;
}

export interface DatasetPartitions {
  totalCount: number;
  warmupCount: number;
  trainSamples: SyntheticSample[];
  valSamples: SyntheticSample[];
  testSamples: SyntheticSample[];
  normalization: NormalizationParams;
}
