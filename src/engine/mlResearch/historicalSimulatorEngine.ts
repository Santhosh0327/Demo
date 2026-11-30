import { extractMLFeatures, ML_MIN_WARMUP_SPINS } from './mlFeatureExtractor';
import { LogisticRegressionEngine } from './models/logisticRegression';
import { GaussianNaiveBayesEngine } from './models/gaussianNaiveBayes';
import { GradientBoostedTreesEngine } from './models/gradientBoostedTrees';
import { MLFeatureVector, MLModelId } from './mlTypes';
import {
  convertPocketToMLColor,
  generateFeatureVectorHash,
} from './mlLiveMonitorEngine';
import { calculateWilsonConfidenceInterval } from './mlHistoricalReplayEngine';
import verifiedHistoricalSpins from '../../data/research/historical_spin_sequence.json';

export interface ParsedSpinSequenceResult {
  validSpins: number[];
  errors: string[];
  redCount: number;
  blackCount: number;
  zeroCount: number;
  isValid: boolean;
}

export interface SimulatorModelInference {
  modelId: MLModelId;
  modelName: string;
  modelVersion: string;
  trainingPartition: string;
  pRed: number;
  pBlack: number;
  margin: number;
  confidence: number;
  uncertainty: number;
  predictedClass: 'RED' | 'BLACK' | 'NO_SIGNAL';
}

export interface CutoffInferenceResult {
  cutoffIndex: number;          // 0-based index of the target observation in sequence
  targetSpinNumber: number;     // 1-based display number
  precedingHistoryCount: number;// Must be >= 50
  subsequentRemainingCount: number;
  features: MLFeatureVector;
  featureHash: string;
  inferences: Record<MLModelId, SimulatorModelInference>;
  targetHiddenPocket: number;
  targetHiddenColor: 'RED' | 'BLACK' | 'ZERO';
}

export interface ModelRevealEvaluation {
  modelId: MLModelId;
  predictedClass: 'RED' | 'BLACK' | 'NO_SIGNAL';
  actualColor: 'RED' | 'BLACK' | 'ZERO';
  verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' | 'ABSTAINED';
  isHit: boolean | null;
  brierError: number;
  logLoss: number;
}

export interface RevealedCutoffRecord {
  id: string;
  cutoffIndex: number;
  spinNumber: number;
  featureHash: string;
  actualPocket: number;
  actualColor: 'RED' | 'BLACK' | 'ZERO';
  evaluations: Record<MLModelId, ModelRevealEvaluation>;
  timestamp: number;
}

export interface SimulatorCumulativeMetrics {
  cutoffsEvaluated: number;
  models: Record<
    MLModelId,
    {
      actionableDecisions: number;
      abstentions: number;
      coveragePercentage: number;
      hits: number;
      misses: number;
      zeroLosses: number;
      accuracy: number;
      meanBrier: number;
      meanLogLoss: number;
      wilsonCi95: [number, number];
    }
  >;
}

// Singleton trained reference models
let singletonLR: LogisticRegressionEngine | null = null;
let singletonNB: GaussianNaiveBayesEngine | null = null;
let singletonGBM: GradientBoostedTreesEngine | null = null;

function getTrainedModels(): {
  lr: LogisticRegressionEngine;
  nb: GaussianNaiveBayesEngine;
  gbm: GradientBoostedTreesEngine;
} {
  if (!singletonLR || !singletonNB || !singletonGBM) {
    singletonLR = new LogisticRegressionEngine();
    singletonNB = new GaussianNaiveBayesEngine();
    singletonGBM = new GradientBoostedTreesEngine();

    // Train strictly on the benchmark training tier (spins 50..1021)
    const trainTrainingData: { features: MLFeatureVector; actualColor: 'RED' | 'BLACK' | 'ZERO' }[] = [];
    const colorHistory: ('RED' | 'BLACK' | 'ZERO')[] = [];
    const trainEnd = Math.min(verifiedHistoricalSpins.length, 1022);

    for (let i = 0; i < trainEnd; i++) {
      const color = convertPocketToMLColor(verifiedHistoricalSpins[i].pocket);
      if (i >= ML_MIN_WARMUP_SPINS) {
        const feat = extractMLFeatures(colorHistory);
        if (feat) {
          trainTrainingData.push({ features: feat, actualColor: color });
        }
      }
      colorHistory.push(color);
    }

    if (trainTrainingData.length > 50) {
      singletonLR.train(trainTrainingData);
      singletonNB.train(trainTrainingData);
      singletonGBM.train(trainTrainingData);
    }
  }

  return { lr: singletonLR, nb: singletonNB, gbm: singletonGBM };
}

/**
 * Parses and validates a comma-separated historical spin sequence string.
 * Strictly checks that every entry is an integer from 0 to 36.
 */
export function parseAndValidateSpinSequence(inputStr: string): ParsedSpinSequenceResult {
  const tokens = inputStr
    .split(/[,\s]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  const validSpins: number[] = [];
  const errors: string[] = [];
  let redCount = 0;
  let blackCount = 0;
  let zeroCount = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    // Support '00' by mapping to 0 for European wheel or standard 0-36
    if (token === '00') {
      validSpins.push(0);
      zeroCount++;
      continue;
    }

    const num = Number(token);
    if (!Number.isInteger(num) || isNaN(num) || num < 0 || num > 36) {
      errors.push(`Token #${i + 1} "${token}" is not a valid roulette number (0 to 36)`);
      continue;
    }

    validSpins.push(num);
    const color = convertPocketToMLColor(num);
    if (color === 'RED') redCount++;
    else if (color === 'BLACK') blackCount++;
    else zeroCount++;
  }

  return {
    validSpins,
    errors,
    redCount,
    blackCount,
    zeroCount,
    isValid: errors.length === 0 && validSpins.length >= ML_MIN_WARMUP_SPINS + 1,
  };
}

/**
 * Calculates pre-spin feature vector and model probabilities for a selected cutoff.
 * Strict Look-Ahead Guarantee: Only spins 0 ... (cutoffIndex - 1) are used for feature extraction.
 */
export function calculateHistoricalCutoffInference(
  spins: number[],
  cutoffIndex: number,
  marginThreshold: number = 0.02
): CutoffInferenceResult {
  if (spins.length < ML_MIN_WARMUP_SPINS + 1) {
    throw new Error(
      `Dataset must contain at least ${ML_MIN_WARMUP_SPINS + 1} spins (50 preceding + 1 target observation). Received: ${spins.length}`
    );
  }

  if (cutoffIndex < ML_MIN_WARMUP_SPINS || cutoffIndex >= spins.length) {
    throw new Error(
      `Cutoff index ${cutoffIndex} out of valid range [${ML_MIN_WARMUP_SPINS}, ${spins.length - 1}].`
    );
  }

  // Preceding history slice (strictly 0 ... cutoffIndex - 1)
  const precedingSpins = spins.slice(0, cutoffIndex);
  const precedingColors = precedingSpins.map((p) => convertPocketToMLColor(p));

  const features = extractMLFeatures(precedingColors);
  if (!features) {
    throw new Error(`Failed to extract features for cutoff index ${cutoffIndex}`);
  }

  const featureHash = generateFeatureVectorHash(features);
  const { lr, nb, gbm } = getTrainedModels();

  const lrEval = lr.evaluate(features, marginThreshold);
  const nbEval = nb.evaluate(features, marginThreshold);
  const gbmEval = gbm.evaluate(features, marginThreshold);

  const inferences: Record<MLModelId, SimulatorModelInference> = {
    logistic_regression: {
      modelId: 'logistic_regression',
      modelName: 'Regularized Logistic Regression (L2)',
      modelVersion: lr.version,
      trainingPartition: 'Historical Benchmark Train (N=972)',
      pRed: lrEval.pRed,
      pBlack: lrEval.pBlack,
      margin: lrEval.margin,
      confidence: lrEval.confidence,
      uncertainty: lrEval.uncertainty,
      predictedClass: lrEval.predictedClass,
    },
    gaussian_naive_bayes: {
      modelId: 'gaussian_naive_bayes',
      modelName: 'Gaussian Naive Bayes',
      modelVersion: nb.version,
      trainingPartition: 'Historical Benchmark Train (N=972)',
      pRed: nbEval.pRed,
      pBlack: nbEval.pBlack,
      margin: nbEval.margin,
      confidence: nbEval.confidence,
      uncertainty: nbEval.uncertainty,
      predictedClass: nbEval.predictedClass,
    },
    gradient_boosted_trees: {
      modelId: 'gradient_boosted_trees',
      modelName: 'Gradient Boosted Decision Trees (10 Stumps)',
      modelVersion: gbm.version,
      trainingPartition: 'Historical Benchmark Train (N=972)',
      pRed: gbmEval.pRed,
      pBlack: gbmEval.pBlack,
      margin: gbmEval.margin,
      confidence: gbmEval.confidence,
      uncertainty: gbmEval.uncertainty,
      predictedClass: gbmEval.predictedClass,
    },
  };

  const targetHiddenPocket = spins[cutoffIndex];
  const targetHiddenColor = convertPocketToMLColor(targetHiddenPocket);

  return {
    cutoffIndex,
    targetSpinNumber: cutoffIndex + 1,
    precedingHistoryCount: precedingSpins.length,
    subsequentRemainingCount: spins.length - cutoffIndex - 1,
    features,
    featureHash,
    inferences,
    targetHiddenPocket,
    targetHiddenColor,
  };
}

/**
 * Reveals the hidden outcome and evaluates pre-spin model inferences.
 */
export function evaluateRevealedCutoff(
  cutoffResult: CutoffInferenceResult
): RevealedCutoffRecord {
  const actualColor = cutoffResult.targetHiddenColor;
  const actualPocket = cutoffResult.targetHiddenPocket;

  const evaluations: Record<MLModelId, ModelRevealEvaluation> = {} as any;

  for (const mId of ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const) {
    const inf = cutoffResult.inferences[mId];
    let verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' | 'ABSTAINED' = 'ABSTAINED';
    let isHit: boolean | null = null;

    if (inf.predictedClass === 'NO_SIGNAL') {
      verdict = 'ABSTAINED';
      isHit = null;
    } else if (actualColor === 'ZERO') {
      verdict = 'ZERO_LOSS';
      isHit = false; // ZERO is strictly counted as a loss for RED or BLACK bets
    } else if (inf.predictedClass === actualColor) {
      verdict = 'HIT';
      isHit = true;
    } else {
      verdict = 'MISS';
      isHit = false;
    }

    // Brier error: (pRed - yRed)^2
    const yRed = actualColor === 'RED' ? 1.0 : 0.0;
    const brierError = Number(Math.pow(inf.pRed - yRed, 2).toFixed(4));

    // Log loss: -ln(P(actual))
    const pOutcome = actualColor === 'RED' ? inf.pRed : actualColor === 'BLACK' ? inf.pBlack : 0.5;
    const logLoss = Number((-Math.log(Math.max(1e-4, pOutcome))).toFixed(4));

    evaluations[mId] = {
      modelId: mId,
      predictedClass: inf.predictedClass,
      actualColor,
      verdict,
      isHit,
      brierError,
      logLoss,
    };
  }

  return {
    id: `cutoff_eval_${cutoffResult.cutoffIndex}_${cutoffResult.featureHash.slice(2, 8)}_${Date.now()}`,
    cutoffIndex: cutoffResult.cutoffIndex,
    spinNumber: cutoffResult.targetSpinNumber,
    featureHash: cutoffResult.featureHash,
    actualPocket,
    actualColor,
    evaluations,
    timestamp: Date.now(),
  };
}

/**
 * Computes cumulative accuracy, Brier score, and log loss across revealed cutoffs.
 */
export function calculateCumulativeSimulatorMetrics(
  records: RevealedCutoffRecord[]
): SimulatorCumulativeMetrics {
  const models = ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const;

  const result: SimulatorCumulativeMetrics = {
    cutoffsEvaluated: records.length,
    models: {} as any,
  };

  for (const mId of models) {
    let actionableDecisions = 0;
    let abstentions = 0;
    let hits = 0;
    let misses = 0;
    let zeroLosses = 0;
    let sumBrier = 0;
    let sumLogLoss = 0;

    for (const r of records) {
      const ev = r.evaluations[mId];
      sumBrier += ev.brierError;
      sumLogLoss += ev.logLoss;

      if (ev.verdict === 'ABSTAINED') {
        abstentions++;
      } else if (ev.verdict === 'ZERO_LOSS') {
        actionableDecisions++;
        zeroLosses++;
        misses++;
      } else if (ev.verdict === 'HIT') {
        actionableDecisions++;
        hits++;
      } else {
        actionableDecisions++;
        misses++;
      }
    }

    const nTotal = records.length;
    const coveragePercentage = nTotal > 0 ? Number(((actionableDecisions / nTotal) * 100).toFixed(1)) : 0;
    const accuracy = actionableDecisions > 0 ? Number(((hits / actionableDecisions) * 100).toFixed(2)) : 0;
    const meanBrier = nTotal > 0 ? Number((sumBrier / nTotal).toFixed(4)) : 0.25;
    const meanLogLoss = nTotal > 0 ? Number((sumLogLoss / nTotal).toFixed(4)) : 0.6931;
    const wilsonCi95 = calculateWilsonConfidenceInterval(hits, actionableDecisions);

    result.models[mId] = {
      actionableDecisions,
      abstentions,
      coveragePercentage,
      hits,
      misses,
      zeroLosses,
      accuracy,
      meanBrier,
      meanLogLoss,
      wilsonCi95,
    };
  }

  return result;
}

/**
 * Evaluates all valid historical cutoffs for a given sequence of recorded spins.
 * Strictly non-lookahead: cutoff t (for t >= 50) is inferred using only spins 0 ... t - 1
 * and evaluated against spins[t].
 */
export function evaluateSessionHistoricalCutoffs(
  spins: number[],
  marginThreshold: number = 0.02
): RevealedCutoffRecord[] {
  if (spins.length <= ML_MIN_WARMUP_SPINS) {
    return [];
  }

  const records: RevealedCutoffRecord[] = [];
  for (let t = ML_MIN_WARMUP_SPINS; t < spins.length; t++) {
    // Only slice up to t + 1 so calculateHistoricalCutoffInference sees target at index t
    const subSpins = spins.slice(0, t + 1);
    const inference = calculateHistoricalCutoffInference(subSpins, t, marginThreshold);
    const evalRecord = evaluateRevealedCutoff(inference);
    records.push(evalRecord);
  }

  return records;
}

export interface SealedPreSpinState {
  isReady: boolean;
  warmupCount: number;
  upcomingCutoffIndex: number;
  upcomingSpinNumber: number;
  features: MLFeatureVector | null;
  featureHash: string | null;
  inferences: Record<MLModelId, SimulatorModelInference> | null;
}

/**
 * Returns the sealed pre-spin features and probabilities for the upcoming spin.
 * Strictly educational / research monitoring. Does not produce actionable betting signals.
 */
export function getSealedPreSpinState(
  spins: number[],
  marginThreshold: number = 0.02
): SealedPreSpinState {
  if (spins.length < ML_MIN_WARMUP_SPINS) {
    return {
      isReady: false,
      warmupCount: spins.length,
      upcomingCutoffIndex: spins.length,
      upcomingSpinNumber: spins.length + 1,
      features: null,
      featureHash: null,
      inferences: null,
    };
  }

  const precedingColors = spins.map((p) => convertPocketToMLColor(p));
  const features = extractMLFeatures(precedingColors);
  if (!features) {
    return {
      isReady: false,
      warmupCount: spins.length,
      upcomingCutoffIndex: spins.length,
      upcomingSpinNumber: spins.length + 1,
      features: null,
      featureHash: null,
      inferences: null,
    };
  }

  const featureHash = generateFeatureVectorHash(features);
  const { lr, nb, gbm } = getTrainedModels();

  const lrEval = lr.evaluate(features, marginThreshold);
  const nbEval = nb.evaluate(features, marginThreshold);
  const gbmEval = gbm.evaluate(features, marginThreshold);

  const inferences: Record<MLModelId, SimulatorModelInference> = {
    logistic_regression: {
      modelId: 'logistic_regression',
      modelName: 'Regularized Logistic Regression (L2)',
      modelVersion: lr.version,
      trainingPartition: 'Historical Benchmark Train (N=972)',
      pRed: lrEval.pRed,
      pBlack: lrEval.pBlack,
      margin: lrEval.margin,
      confidence: lrEval.confidence,
      uncertainty: lrEval.uncertainty,
      predictedClass: lrEval.predictedClass,
    },
    gaussian_naive_bayes: {
      modelId: 'gaussian_naive_bayes',
      modelName: 'Gaussian Naive Bayes',
      modelVersion: nb.version,
      trainingPartition: 'Historical Benchmark Train (N=972)',
      pRed: nbEval.pRed,
      pBlack: nbEval.pBlack,
      margin: nbEval.margin,
      confidence: nbEval.confidence,
      uncertainty: nbEval.uncertainty,
      predictedClass: nbEval.predictedClass,
    },
    gradient_boosted_trees: {
      modelId: 'gradient_boosted_trees',
      modelName: 'Gradient Boosted Decision Trees (10 Stumps)',
      modelVersion: gbm.version,
      trainingPartition: 'Historical Benchmark Train (N=972)',
      pRed: gbmEval.pRed,
      pBlack: gbmEval.pBlack,
      margin: gbmEval.margin,
      confidence: gbmEval.confidence,
      uncertainty: gbmEval.uncertainty,
      predictedClass: gbmEval.predictedClass,
    },
  };

  return {
    isReady: true,
    warmupCount: spins.length,
    upcomingCutoffIndex: spins.length,
    upcomingSpinNumber: spins.length + 1,
    features,
    featureHash,
    inferences,
  };
}
