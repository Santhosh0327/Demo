export interface StatisticalResults {
  sampleSize: number;
  colors: {
    RED: number;
    BLACK: number;
    ZERO: number;
  };
  runsTest: {
    zScore: number;
    pValue: number;
  };
  chiSquarePocket: {
    stat: number;
    pValue: number;
  };
  autocorrelationLag1: number;
  ljungBoxLag10: number;
  ljungBoxLag20: number;
  sectors: {
    voisins: number;
    tiers: number;
    orphelins: number;
  };
  rollingCorrelationW10?: number;
  rollingCorrelationW20?: number;
  rollingCorrelationW50?: number;
}

export interface ModelComparisonResult {
  model: string;
  opps: number;
  issued: number;
  noSignal: number;
  coverage: string;
  hits: number;
  misses: number;
  accuracy: string;
  redAccuracy: string;
  blackAccuracy: string;
  brierScore: number;
  logLoss: number;
}

export interface CalibrationBin {
  bin: string;
  count: number;
  hits: number;
  misses: number;
  expectedAccuracy: string;
  observedAccuracy: string;
  overconfidence_pp: string;
  exp_acc_val: number;
  obs_acc_val: number;
}

export interface CalibrationResults {
  auditExplanation: {
    phase3ProbabilitySemantic: string;
    greenHandling: string;
    metricsDistinction: string;
  };
  decisionConfidenceCalibration: {
    totalActionableEvaluated: number;
    totalHits: number;
    totalMisses: number;
    greenMisses: number;
    overallAccuracy: number;
    brierScoreConfidence: number;
    brierScoreReference50: number;
    brierScoreReferenceFair: number;
    logLossConfidence: number;
    logLossReference: number;
    calibrationBins: CalibrationBin[];
  };
  binaryRedCalibration: {
    allNonZeroSpins: {
      N: number;
      brierScore: number;
      logLoss: number;
    };
    actionableNonZeroSpins: {
      N: number;
      brierScore: number;
    };
  };
  threeClassCategoricalEvaluation: {
    N: number;
    classes: string[];
    brierScorePhase3: number;
    brierScoreEuropeanFairWheel: number;
  };
}

export interface RunDetail {
  validationRunId: string;
  spin_count: string | number;
  min_spin: string | number;
  max_spin: string | number;
  start_time: string;
  end_time: string;
}

export interface IntegritySummary {
  totalRecords: number;
  uniqueRecords: number;
  uniqueTimestamps: number;
  totalValidationRuns: number;
  runsOverlap: boolean;
  runsDetail: RunDetail[];
  timingDeltasSeconds: {
    min: number;
    median: number;
    max: number;
    inversions: number;
  };
  pocketMismatches: number;
  labelDiscrepancies: number;
}

export interface DiscrepancyItem {
  'Metric / Evaluation Item': string;
  'Old / Previously Reported': string;
  'Corrected Value': string;
  'Root Cause & Scientific Explanation': string;
}

export interface DiscrepancyReport {
  auditTitle: string;
  discrepancies: DiscrepancyItem[];
  statisticalReproduction: Array<{
    Test: string;
    JS: number;
    Python: number;
    Match: boolean;
  }>;
  datasetIntegrity: IntegritySummary;
  decisionConfidenceCalibration: CalibrationResults['decisionConfidenceCalibration'];
  binaryRedCalibration: CalibrationResults['binaryRedCalibration'];
  threeClassCategoricalEvaluation: CalibrationResults['threeClassCategoricalEvaluation'];
  correctedMLBenchmarkTestSet: ModelComparisonResult[];
}
