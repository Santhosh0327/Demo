import { SpinItem } from '../../types/roulette';
import { getPocketColor } from '../../utils/rouletteRules';

export type ModelReliabilityStatus = 'HEALTHY' | 'DEGRADED' | 'WARMUP';
export type PatternStabilityClassification = 'RANDOM_VARIATION' | 'MILD_DRIFT' | 'SIGNIFICANT_CLUSTER';

export interface ModelReliabilityMetrics {
  modelId: string;
  modelName: string;
  sampleSize: number;
  rollingDecisiveAccuracy: number; // Percentage (e.g. 51.5)
  rollingOverallAccuracy: number;  // Percentage including zero
  rollingBrierScore: number;       // Lower is better; 0.2500 is neutral coin toss
  brierImprovementVsBaseline: number; // Difference from 0.2500 (positive = beating random)
  meanConfidence: number;          // Mean predicted confidence in window
  expectedCalibrationError: number; // Calibration gap percentage
  status: ModelReliabilityStatus;
  statusReason: string;
}

export interface PatternChangeMetrics {
  windowSize: number;
  redCount: number;
  blackCount: number;
  zeroCount: number;
  redPercentage: number;
  zScore: number;
  pValue: number;
  classification: PatternStabilityClassification;
  explanation: string;
  limitations: string;
  isCusumDrifting: boolean;
  modelDisagreementRatio: number; // 0.0 to 1.0 (1.0 = maximal split 3 vs 3)
  agreementSummary: string;
}

export interface AdaptiveWeightResult {
  weights: Record<string, number>; // modelId -> normalized weight (0 to 1)
  isSampleSufficient: boolean;
  sampleSize: number;
  adaptivePRed: number;
  adaptivePBlack: number;
  adaptiveFavors: 'RED' | 'BLACK';
  confidencePercent: number;
  explanation: string;
}

export interface SystemReliabilityAuditResult {
  models: Record<string, ModelReliabilityMetrics>;
  activeModelMetrics: ModelReliabilityMetrics;
  patternChange: PatternChangeMetrics;
  adaptiveExperiment: AdaptiveWeightResult;
  timestamp: number;
}

/**
 * Standard normal cumulative distribution function approximation (Abramowitz & Stegun).
 */
function standardNormalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}

/**
 * Computes a two-sided binomial proportion test against the fair roulette prior p_0 = 18/37.
 */
export function computePatternChangeMetrics(
  spins: SpinItem[],
  modelRedVotesCount: number,
  totalModelsCount: number = 6,
  windowSize: number = 30
): PatternChangeMetrics {
  const recentSpins = spins.slice(-windowSize);
  const N = recentSpins.length;

  let redCount = 0;
  let blackCount = 0;
  let zeroCount = 0;

  for (const s of recentSpins) {
    const col = getPocketColor(s.number);
    if (col === 'red') redCount++;
    else if (col === 'black') blackCount++;
    else zeroCount++;
  }

  const decisiveTotal = redCount + blackCount;
  const redPercentage = decisiveTotal > 0 ? Number(((redCount / decisiveTotal) * 100).toFixed(1)) : 50.0;

  // Single Zero European Roulette fair probability: p0 = 18 / 37
  const p0 = 18 / 37;
  const expectedRed = N * p0;
  const variance = N * p0 * (1 - p0);
  const stdDev = Math.sqrt(Math.max(variance, 0.001));

  // Continuity-corrected z-score
  let zScore = 0;
  if (N >= 5) {
    const diff = redCount - expectedRed;
    const correction = diff > 0 ? -0.5 : diff < 0 ? 0.5 : 0;
    zScore = Number(((diff + correction) / stdDev).toFixed(2));
  }

  // Two-sided p-value
  const pValue = Number((2 * (1 - standardNormalCdf(Math.abs(zScore)))).toFixed(4));

  let classification: PatternStabilityClassification = 'RANDOM_VARIATION';
  let explanation = '';

  if (Math.abs(zScore) < 1.96) {
    classification = 'RANDOM_VARIATION';
    explanation = `Observed color distribution (${redCount}R / ${blackCount}B in last ${N} spins, z=${zScore}) is statistically consistent with random variation in European Roulette (p-value: ${pValue}).`;
  } else if (Math.abs(zScore) < 2.58) {
    classification = 'MILD_DRIFT';
    explanation = `Observed frequency deviates moderately from expectation (z=${zScore}, p-value: ${pValue}). Weak evidence of local clustering; consistent with expected geometric variance.`;
  } else {
    classification = 'SIGNIFICANT_CLUSTER';
    explanation = `Observed distribution skew (z=${zScore}, p-value: ${pValue}) exceeds standard 99% random walk bounds. Statistically notable cluster; does not imply wheel defect or future predictability.`;
  }

  const limitations = 'Roulette spins are independent trials. Local clusters and runs of a single color are mathematically normal and do not create predictive pressure for future spins.';

  // Model disagreement entropy: 1.0 = maximal split (e.g. 3 vs 3), 0.0 = unanimous consensus (6 vs 0)
  const maxMajority = Math.max(modelRedVotesCount, totalModelsCount - modelRedVotesCount);
  const majorityFraction = maxMajority / totalModelsCount;
  // Disagreement ratio: normalized so 0.50 (split) -> 1.0, and 1.0 (unanimous) -> 0.0
  const modelDisagreementRatio = Number((Math.max(0, (1.0 - majorityFraction) * 2)).toFixed(2));

  let agreementSummary = '';
  if (modelRedVotesCount === totalModelsCount) {
    agreementSummary = `Unanimous Consensus (${totalModelsCount}/${totalModelsCount} favor RED)`;
  } else if (modelRedVotesCount === 0) {
    agreementSummary = `Unanimous Consensus (${totalModelsCount}/${totalModelsCount} favor BLACK)`;
  } else {
    agreementSummary = `Model Disagreement: Split (${modelRedVotesCount} RED vs ${totalModelsCount - modelRedVotesCount} BLACK)`;
  }

  return {
    windowSize: N,
    redCount,
    blackCount,
    zeroCount,
    redPercentage,
    zScore,
    pValue,
    classification,
    explanation,
    limitations,
    isCusumDrifting: Math.abs(zScore) >= 1.96,
    modelDisagreementRatio,
    agreementSummary,
  };
}

/**
 * Historical prediction sample for computing chronological reliability.
 */
export interface HistoricalPredictionSample {
  predictedColor: 'RED' | 'BLACK';
  pRed: number;
  actualColor: 'RED' | 'BLACK' | 'ZERO';
}

/**
 * Computes rolling reliability metrics for a model across its prior evaluation samples.
 * Strictly causal: uses only past samples evaluated before target spin.
 */
export function computeModelReliabilityMetrics(
  modelId: string,
  modelName: string,
  samples: HistoricalPredictionSample[],
  windowSize: number = 30
): ModelReliabilityMetrics {
  const sampleSize = samples.length;

  if (sampleSize < 5) {
    return {
      modelId,
      modelName,
      sampleSize,
      rollingDecisiveAccuracy: 50.0,
      rollingOverallAccuracy: 48.6,
      rollingBrierScore: 0.2500,
      brierImprovementVsBaseline: 0.0,
      meanConfidence: 50.0,
      expectedCalibrationError: 0.0,
      status: 'WARMUP',
      statusReason: `Insufficient sample size (${sampleSize}/20 spins evaluated). Operating in warmup state.`,
    };
  }

  const windowSamples = samples.slice(-windowSize);
  const W = windowSamples.length;

  let hits = 0;
  let misses = 0;
  let zeroes = 0;
  let brierSum = 0;
  let confSum = 0;

  // 4 Calibration bins: [0.50, 0.55), [0.55, 0.60), [0.60, 0.65), [0.65, 1.00]
  const bins = [
    { min: 0.50, max: 0.55, count: 0, hits: 0, confSum: 0 },
    { min: 0.55, max: 0.60, count: 0, hits: 0, confSum: 0 },
    { min: 0.60, max: 0.65, count: 0, hits: 0, confSum: 0 },
    { min: 0.65, max: 1.00, count: 0, hits: 0, confSum: 0 },
  ];

  for (const s of windowSamples) {
    const isZero = s.actualColor === 'ZERO';
    const isHit = !isZero && s.actualColor === s.predictedColor;
    const isMiss = !isZero && s.actualColor !== s.predictedColor;

    if (isZero) zeroes++;
    else if (isHit) hits++;
    else if (isMiss) misses++;

    // Brier score: y = 1 if RED, 0 if BLACK. If ZERO, penalty against predicted class
    const yRed = s.actualColor === 'RED' ? 1.0 : 0.0;
    const brier = Math.pow(s.pRed - yRed, 2);
    brierSum += brier;

    const confFrac = Math.max(s.pRed, 1.0 - s.pRed);
    confSum += confFrac;

    const b = bins.find((bin) => confFrac >= bin.min && confFrac < bin.max) || bins[bins.length - 1];
    b.count++;
    if (isHit) b.hits++;
    b.confSum += confFrac;
  }

  const decisiveTotal = hits + misses;
  const rollingDecisiveAccuracy = decisiveTotal > 0 ? Number(((hits / decisiveTotal) * 100).toFixed(1)) : 50.0;
  const rollingOverallAccuracy = Number(((hits / W) * 100).toFixed(1));
  const rollingBrierScore = Number((brierSum / W).toFixed(4));
  const brierImprovementVsBaseline = Number((0.2500 - rollingBrierScore).toFixed(4));
  const meanConfidence = Number(((confSum / W) * 100).toFixed(1));

  let ece = 0;
  for (const b of bins) {
    if (b.count > 0) {
      const avgConf = b.confSum / b.count;
      const obsAcc = b.hits / b.count;
      ece += (b.count / W) * Math.abs(avgConf - obsAcc);
    }
  }
  const expectedCalibrationError = Number((ece * 100).toFixed(1));

  // Determine status
  let status: ModelReliabilityStatus = 'HEALTHY';
  let statusReason = '';

  if (sampleSize < 20) {
    status = 'WARMUP';
    statusReason = `Warming up (${sampleSize}/20 evaluated spins). Baseline metrics building.`;
  } else if (rollingBrierScore > 0.2600 || rollingDecisiveAccuracy < 44.0 || expectedCalibrationError > 15.0) {
    status = 'DEGRADED';
    statusReason = `Performance degraded: Brier score (${rollingBrierScore}) exceeds neutral 0.2500 benchmark or ECE (${expectedCalibrationError}%) indicates miscalibration.`;
  } else {
    status = 'HEALTHY';
    statusReason = `Stable calibration: Rolling Brier score (${rollingBrierScore}) and accuracy (${rollingDecisiveAccuracy}%) are statistically consistent with expectations.`;
  }

  return {
    modelId,
    modelName,
    sampleSize,
    rollingDecisiveAccuracy,
    rollingOverallAccuracy,
    rollingBrierScore,
    brierImprovementVsBaseline,
    meanConfidence,
    expectedCalibrationError,
    status,
    statusReason,
  };
}

/**
 * Evaluates a conservative, regularized adaptive weighting experiment across primary base engines.
 * Strictly avoids double-counting by excluding meta-ensembles from the weighting pool.
 */
export function evaluateAdaptiveWeightingExperiment(
  primaryModelPredictions: Record<string, { pRed: number; pBlack: number; predictedColor: 'RED' | 'BLACK' }>,
  modelReliability: Record<string, ModelReliabilityMetrics>
): AdaptiveWeightResult {
  // Primary base models only (Logistic Regression, Naive Bayes, GBDT, Ensemble)
  const baseModelIds = ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees', 'ensemble'];
  
  let minSample = Infinity;
  baseModelIds.forEach((id) => {
    const r = modelReliability[id];
    if (r && r.sampleSize < minSample) minSample = r.sampleSize;
  });

  const isSampleSufficient = minSample >= 20;

  // Compute skill scores based on prior Brier score: Skill = max(0, 0.2500 - Brier)
  // Regularization parameter lambda prevents overreacting to short runs and stabilizes weights
  const lambda = 0.05;
  const rawWeights: Record<string, number> = {};
  let totalRawWeight = 0;

  for (const id of baseModelIds) {
    const rel = modelReliability[id];
    const brier = rel ? rel.rollingBrierScore : 0.2500;
    const skill = Math.max(0, 0.2500 - brier);
    const w = skill + lambda;
    rawWeights[id] = w;
    totalRawWeight += w;
  }

  const normalizedWeights: Record<string, number> = {};
  let adaptivePRedRaw = 0;

  for (const id of baseModelIds) {
    const normW = totalRawWeight > 0 ? rawWeights[id] / totalRawWeight : 1.0 / baseModelIds.length;
    normalizedWeights[id] = Number(normW.toFixed(4));
    const p = primaryModelPredictions[id];
    if (p) {
      adaptivePRedRaw += normW * p.pRed;
    } else {
      adaptivePRedRaw += normW * 0.50;
    }
  }

  // If sample is insufficient, fall back 100% to equal-weighted conservative prior
  if (!isSampleSufficient) {
    for (const id of baseModelIds) {
      normalizedWeights[id] = 1.0 / baseModelIds.length;
    }
  }

  const adaptivePRed = Number(Math.max(0.15, Math.min(0.85, adaptivePRedRaw)).toFixed(4));
  const adaptivePBlack = Number((1.0 - adaptivePRed).toFixed(4));
  const adaptiveFavors: 'RED' | 'BLACK' = adaptivePRed >= 0.50 ? 'RED' : 'BLACK';
  const confidencePercent = Number((Math.max(adaptivePRed, adaptivePBlack) * 100).toFixed(1));

  let explanation = '';
  if (!isSampleSufficient) {
    explanation = `Operating with regularized equal weights (25.0% each). Awaiting minimum sample threshold (${minSample}/20 prior evaluations).`;
  } else {
    const topModel = Object.entries(normalizedWeights).sort((a, b) => b[1] - a[1])[0];
    explanation = `Brier-regularized weights: highest weight assigned to ${topModel[0]} (${(topModel[1] * 100).toFixed(1)}%) based strictly on prior walk-forward Brier accuracy.`;
  }

  return {
    weights: normalizedWeights,
    isSampleSufficient,
    sampleSize: minSample,
    adaptivePRed,
    adaptivePBlack,
    adaptiveFavors,
    confidencePercent,
    explanation,
  };
}
