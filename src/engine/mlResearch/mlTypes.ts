/**
 * Types and interfaces for the Machine Learning Prediction Research Engine.
 * STRICTLY FOR OFFLINE HISTORICAL RESEARCH & BENCHMARKING.
 */

export type MLModelId = 'logistic_regression' | 'gaussian_naive_bayes' | 'gradient_boosted_trees';

export type MLPartition = 'train' | 'validation' | 'test';

export interface MLFeatureVector {
  w5: number;        // w5 share centered at 0: (P_red - 0.5)
  w10: number;       // w10 share centered at 0: (P_red - 0.5)
  w20: number;       // w20 share centered at 0: (P_red - 0.5)
  w30: number;       // w30 share centered at 0: (P_red - 0.5)
  w50: number;       // w50 share centered at 0: (P_red - 0.5)
  divergence: number;// w10 - w50
  trans: number;     // 1st order Markov transition bias centered at 0: (P_red - 0.5)
  markov2: number;   // 2nd order Markov transition bias centered at 0: (P_red - 0.5)
  streak: number;    // signed streak length / 10 (+ for RED, - for BLACK)
  lastIsRed: number; // 1.0 if last color was RED, 0.0 if BLACK, 0.5 if neutral/ZERO
}

export interface MLPredictionRecord {
  id: string;
  modelId: MLModelId;
  modelName: string;
  modelVersion: string;
  observationIndex: number;
  spinNumber: number;
  timestamp: number;
  partition: MLPartition;
  features: MLFeatureVector;
  pRed: number;
  pBlack: number;
  predictedClass: 'RED' | 'BLACK' | 'NO_SIGNAL';
  decisionMargin: number;
  confidence: number;
  uncertainty: number;
  actualColor: 'RED' | 'BLACK' | 'ZERO';
  actualPocket: number | string;
  isActionable: boolean;
  isHit: boolean | null;       // true if hit, false if miss, null if abstained
  settledAt: number;
  runId?: string;
}

export interface MLConfusionMatrix {
  truePositiveRed: number;     // Predicted RED, actual RED
  falsePositiveRed: number;    // Predicted RED, actual BLACK
  truePositiveBlack: number;   // Predicted BLACK, actual BLACK
  falsePositiveBlack: number;  // Predicted BLACK, actual RED
  zeroMissesRed: number;       // Predicted RED, actual ZERO
  zeroMissesBlack: number;     // Predicted BLACK, actual ZERO
  abstainedRed: number;        // Abstained, actual RED
  abstainedBlack: number;      // Abstained, actual BLACK
  abstainedZero: number;       // Abstained, actual ZERO
}

export interface MLCalibrationBin {
  binIndex: number;
  minProbability: number;
  maxProbability: number;
  meanPredictedProbability: number;
  observedAccuracy: number;
  sampleSize: number;
  hits: number;
}

export interface MLPartitionEvaluation {
  partition: MLPartition;
  totalOpportunities: number;
  actionableDecisions: number;
  abstentions: number;
  coveragePercentage: number;
  hits: number;
  misses: number;
  actionableAccuracy: number;
  overallAccuracy: number;
  redDecisions: number;
  redHits: number;
  redAccuracy: number;
  blackDecisions: number;
  blackHits: number;
  blackAccuracy: number;
  brierScore: number;
  logLoss: number;
  wilsonCi95: [number, number];
  pValueVsChance: number;
  confusionMatrix: MLConfusionMatrix;
  calibrationBins: MLCalibrationBin[];
}

export interface MLModelBenchmarkSummary {
  modelId: MLModelId;
  modelName: string;
  modelVersion: string;
  isTrained: boolean;
  trainingSamples: number;
  trainEval: MLPartitionEvaluation;
  valEval: MLPartitionEvaluation;
  testEval: MLPartitionEvaluation;
  overallEval: MLPartitionEvaluation;
}

export interface HistoricalSpinObservation {
  index: number;
  spinNumber: number;
  pocket: number | string;
  color: 'RED' | 'BLACK' | 'ZERO';
  settledAt: number;
  runId?: string;
}
