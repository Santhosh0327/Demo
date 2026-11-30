import {
  HistoricalSpinObservation,
  MLCalibrationBin,
  MLConfusionMatrix,
  MLModelBenchmarkSummary,
  MLModelId,
  MLPartition,
  MLPartitionEvaluation,
  MLPredictionRecord,
} from './mlTypes';
import { extractMLFeatures } from './mlFeatureExtractor';
import { LogisticRegressionEngine } from './models/logisticRegression';
import { GaussianNaiveBayesEngine } from './models/gaussianNaiveBayes';
import { GradientBoostedTreesEngine } from './models/gradientBoostedTrees';

export const RAW_EUROPEAN_CHANCE_BASELINE = 18.0 / 37.0; // 0.486486...

/**
 * Calculates Wilson 95% Score Confidence Interval.
 */
export function calculateWilsonConfidenceInterval(k: number, n: number): [number, number] {
  if (n <= 0) return [0, 0];
  const z = 1.95996; // 95% confidence
  const p = k / n;
  const denominator = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denominator;
  const halfWidth = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denominator;
  const lower = Math.max(0, center - halfWidth) * 100;
  const upper = Math.min(1, center + halfWidth) * 100;
  return [Number(lower.toFixed(2)), Number(upper.toFixed(2))];
}

/**
 * Normal approximation to two-sided binomial test p-value vs baseline.
 */
export function calculateBinomialPValue(k: number, n: number, pBaseline = RAW_EUROPEAN_CHANCE_BASELINE): number {
  if (n <= 0) return 1.0;
  const expected = n * pBaseline;
  const variance = n * pBaseline * (1 - pBaseline);
  const std = Math.sqrt(variance);
  if (std === 0) return 1.0;
  const z = Math.abs(k - expected) / std;
  // Approximation for standard normal error function
  const t = 1.0 / (1.0 + 0.2316419 * z);
  const d = 0.3989423 * Math.exp((-z * z) / 2.0);
  const pOneTail = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return Math.min(1.0, Math.max(0.0, Number((2 * pOneTail).toFixed(4))));
}

/**
 * Runs a complete chronological ML replay simulation over historical observations.
 */
export function runMLHistoricalReplay(
  observations: HistoricalSpinObservation[],
  modelId: MLModelId,
  options: {
    marginThreshold?: number;
    trainModels?: boolean;
  } = {}
): {
  predictions: MLPredictionRecord[];
  summary: MLModelBenchmarkSummary;
} {
  const marginThreshold = options.marginThreshold ?? 0.02;
  const shouldTrain = options.trainModels ?? true;

  // 1. Sort observations strictly chronologically
  const sorted = [...observations].sort((a, b) => a.settledAt - b.settledAt);

  // 2. Extract features with strict look-ahead protection
  const validRecords: {
    obs: HistoricalSpinObservation;
    features: ReturnType<typeof extractMLFeatures>;
  }[] = [];

  const historyColors: ('RED' | 'BLACK' | 'ZERO')[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const obs = sorted[i];
    const feat = extractMLFeatures(historyColors);
    if (feat) {
      validRecords.push({ obs, features: feat });
    }
    historyColors.push(obs.color);
  }

  // 3. Chronological partitions: 60% Train, 20% Validation, 20% Test (Holdout)
  const totalValid = validRecords.length;
  const trainCount = Math.floor(totalValid * 0.6);
  const valCount = Math.floor(totalValid * 0.2);

  const partitionMap = new Map<number, MLPartition>();
  for (let i = 0; i < totalValid; i++) {
    if (i < trainCount) partitionMap.set(i, 'train');
    else if (i < trainCount + valCount) partitionMap.set(i, 'validation');
    else partitionMap.set(i, 'test');
  }

  // 4. Initialize or train model
  let modelName = '';
  let modelVersion = '';
  let evaluateFn: (features: any, margin: number) => {
    pRed: number;
    pBlack: number;
    predictedClass: 'RED' | 'BLACK' | 'NO_SIGNAL';
    confidence: number;
    uncertainty: number;
    margin: number;
  };

  if (modelId === 'logistic_regression') {
    const lrEngine = new LogisticRegressionEngine();
    if (shouldTrain && trainCount > 0) {
      const trainSet = validRecords.slice(0, trainCount).map((r) => ({
        features: r.features!,
        actualColor: r.obs.color,
      }));
      lrEngine.train(trainSet);
    }
    modelName = 'Regularized Logistic Regression (L2)';
    modelVersion = lrEngine.version;
    evaluateFn = (f, m) => lrEngine.evaluate(f, m);
  } else if (modelId === 'gaussian_naive_bayes') {
    const nbEngine = new GaussianNaiveBayesEngine();
    if (shouldTrain && trainCount > 0) {
      const trainSet = validRecords.slice(0, trainCount).map((r) => ({
        features: r.features!,
        actualColor: r.obs.color,
      }));
      nbEngine.train(trainSet);
    }
    modelName = 'Gaussian Naive Bayes';
    modelVersion = nbEngine.version;
    evaluateFn = (f, m) => nbEngine.evaluate(f, m);
  } else {
    const gbmEngine = new GradientBoostedTreesEngine();
    if (shouldTrain && trainCount > 0) {
      const trainSet = validRecords.slice(0, trainCount).map((r) => ({
        features: r.features!,
        actualColor: r.obs.color,
      }));
      gbmEngine.train(trainSet);
    }
    modelName = 'Gradient Boosted Decision Trees (10 Stumps)';
    modelVersion = gbmEngine.version;
    evaluateFn = (f, m) => gbmEngine.evaluate(f, m);
  }

  // 5. Generate predictions for all valid observations
  const predictions: MLPredictionRecord[] = [];

  for (let i = 0; i < totalValid; i++) {
    const { obs, features } = validRecords[i];
    const partition = partitionMap.get(i) || 'train';
    const evalResult = evaluateFn(features, marginThreshold);

    const isActionable = evalResult.predictedClass === 'RED' || evalResult.predictedClass === 'BLACK';
    let isHit: boolean | null = null;

    if (isActionable) {
      if (obs.color === 'ZERO') {
        isHit = false; // ZERO is always a loss for RED or BLACK bets
      } else {
        isHit = evalResult.predictedClass === obs.color;
      }
    }

    const record: MLPredictionRecord = {
      id: `ml_${modelId}_obs${obs.index}_${obs.settledAt}`,
      modelId,
      modelName,
      modelVersion,
      observationIndex: obs.index,
      spinNumber: obs.spinNumber,
      timestamp: obs.settledAt,
      partition,
      features: features!,
      pRed: evalResult.pRed,
      pBlack: evalResult.pBlack,
      predictedClass: evalResult.predictedClass,
      decisionMargin: evalResult.margin,
      confidence: evalResult.confidence,
      uncertainty: evalResult.uncertainty,
      actualColor: obs.color,
      actualPocket: obs.pocket,
      isActionable,
      isHit,
      settledAt: obs.settledAt,
      runId: obs.runId,
    };

    predictions.push(record);
  }

  // 6. Compute partition statistics
  function computePartitionEvaluation(records: MLPredictionRecord[], partitionName: MLPartition): MLPartitionEvaluation {
    const total = records.length;
    let actionable = 0;
    let abstentions = 0;
    let hits = 0;
    let misses = 0;
    let redDecisions = 0;
    let redHits = 0;
    let blackDecisions = 0;
    let blackHits = 0;

    let brierSum = 0;
    let logLossSum = 0;
    let probabilityEvaluatedCount = 0;

    const cm: MLConfusionMatrix = {
      truePositiveRed: 0,
      falsePositiveRed: 0,
      truePositiveBlack: 0,
      falsePositiveBlack: 0,
      zeroMissesRed: 0,
      zeroMissesBlack: 0,
      abstainedRed: 0,
      abstainedBlack: 0,
      abstainedZero: 0,
    };

    // Calibration bins (5 bins)
    const binDefinitions = [
      { min: 0.5, max: 0.52 },
      { min: 0.52, max: 0.54 },
      { min: 0.54, max: 0.56 },
      { min: 0.56, max: 0.58 },
      { min: 0.58, max: 1.0 },
    ];
    const binAccumulators = binDefinitions.map((b, idx) => ({
      binIndex: idx,
      minProbability: b.min,
      maxProbability: b.max,
      sumProb: 0,
      hits: 0,
      sampleSize: 0,
    }));

    for (const r of records) {
      const actual = r.actualColor;
      const target = actual === 'RED' ? 1.0 : actual === 'BLACK' ? 0.0 : null;

      // Probability scoring conditional on non-zero outcomes
      if (target !== null) {
        brierSum += Math.pow(r.pRed - target, 2);
        const safeP = Math.max(1e-4, Math.min(1.0 - 1e-4, r.pRed));
        logLossSum += -(target * Math.log(safeP) + (1.0 - target) * Math.log(1.0 - safeP));
        probabilityEvaluatedCount++;
      }

      if (r.predictedClass === 'NO_SIGNAL') {
        abstentions++;
        if (actual === 'RED') cm.abstainedRed++;
        else if (actual === 'BLACK') cm.abstainedBlack++;
        else cm.abstainedZero++;
      } else {
        actionable++;
        const predConfidence = Math.max(r.pRed, r.pBlack);
        // Find calibration bin
        for (const b of binAccumulators) {
          if (predConfidence >= b.minProbability && (b.maxProbability === 1.0 ? predConfidence <= 1.0 : predConfidence < b.maxProbability)) {
            b.sampleSize++;
            b.sumProb += predConfidence;
            if (r.isHit) b.hits++;
            break;
          }
        }

        if (r.predictedClass === 'RED') {
          redDecisions++;
          if (actual === 'RED') {
            hits++;
            redHits++;
            cm.truePositiveRed++;
          } else if (actual === 'BLACK') {
            misses++;
            cm.falsePositiveRed++;
          } else {
            misses++;
            cm.zeroMissesRed++;
          }
        } else {
          blackDecisions++;
          if (actual === 'BLACK') {
            hits++;
            blackHits++;
            cm.truePositiveBlack++;
          } else if (actual === 'RED') {
            misses++;
            cm.falsePositiveBlack++;
          } else {
            misses++;
            cm.zeroMissesBlack++;
          }
        }
      }
    }

    const actionableAccuracy = actionable > 0 ? Number(((hits / actionable) * 100).toFixed(2)) : 0;
    const overallAccuracy = total > 0 ? Number(((hits / total) * 100).toFixed(2)) : 0;
    const coveragePercentage = total > 0 ? Number(((actionable / total) * 100).toFixed(2)) : 0;
    const redAccuracy = redDecisions > 0 ? Number(((redHits / redDecisions) * 100).toFixed(2)) : 0;
    const blackAccuracy = blackDecisions > 0 ? Number(((blackHits / blackDecisions) * 100).toFixed(2)) : 0;

    const brierScore = probabilityEvaluatedCount > 0 ? Number((brierSum / probabilityEvaluatedCount).toFixed(4)) : 0.25;
    const logLoss = probabilityEvaluatedCount > 0 ? Number((logLossSum / probabilityEvaluatedCount).toFixed(4)) : 0.6931;

    const wilsonCi95 = calculateWilsonConfidenceInterval(hits, actionable);
    const pValueVsChance = calculateBinomialPValue(hits, actionable);

    const calibrationBins: MLCalibrationBin[] = binAccumulators.map((b) => ({
      binIndex: b.binIndex,
      minProbability: b.minProbability,
      maxProbability: b.maxProbability,
      meanPredictedProbability: b.sampleSize > 0 ? Number((b.sumProb / b.sampleSize).toFixed(4)) : (b.minProbability + b.maxProbability) / 2,
      observedAccuracy: b.sampleSize > 0 ? Number(((b.hits / b.sampleSize) * 100).toFixed(2)) : 0,
      sampleSize: b.sampleSize,
      hits: b.hits,
    }));

    return {
      partition: partitionName,
      totalOpportunities: total,
      actionableDecisions: actionable,
      abstentions,
      coveragePercentage,
      hits,
      misses,
      actionableAccuracy,
      overallAccuracy,
      redDecisions,
      redHits,
      redAccuracy,
      blackDecisions,
      blackHits,
      blackAccuracy,
      brierScore,
      logLoss,
      wilsonCi95,
      pValueVsChance,
      confusionMatrix: cm,
      calibrationBins,
    };
  }

  const trainRecords = predictions.filter((p) => p.partition === 'train');
  const valRecords = predictions.filter((p) => p.partition === 'validation');
  const testRecords = predictions.filter((p) => p.partition === 'test');

  const trainEval = computePartitionEvaluation(trainRecords, 'train');
  const valEval = computePartitionEvaluation(valRecords, 'validation');
  const testEval = computePartitionEvaluation(testRecords, 'test');
  const overallEval = computePartitionEvaluation(predictions, 'test'); // overall across all partitions

  const summary: MLModelBenchmarkSummary = {
    modelId,
    modelName,
    modelVersion,
    isTrained: shouldTrain,
    trainingSamples: trainRecords.length,
    trainEval,
    valEval,
    testEval,
    overallEval,
  };

  return {
    predictions,
    summary,
  };
}
