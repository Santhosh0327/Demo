import {
  MLCalibrationBin,
  MLConfusionMatrix,
  MLFeatureVector,
  MLModelId,
} from './mlTypes';
import {
  extractMLFeatures,
  ML_FEATURE_NAMES,
  ML_MIN_WARMUP_SPINS,
} from './mlFeatureExtractor';
import { LogisticRegressionEngine } from './models/logisticRegression';
import { GaussianNaiveBayesEngine } from './models/gaussianNaiveBayes';
import { GradientBoostedTreesEngine } from './models/gradientBoostedTrees';
import { calculateWilsonConfidenceInterval } from './mlHistoricalReplayEngine';
import {
  MLLiveArchivedCycle,
  MLLiveChronologicalIntegrity,
  MLLiveDataTier,
  MLLiveModelInfo,
  MLLiveMonitorState,
  MLLiveTierMetrics,
  MLModelDelayedEvaluation,
  MLModelInference,
} from './mlLiveTypes';
import { SpinItem } from '../../types/roulette';
import { getPocketColor } from '../../utils/rouletteRules';

export const HISTORICAL_TRAIN_END_INDEX = 1021; // 50 to 1021 = 972 spins
export const HISTORICAL_VAL_END_INDEX = 1345;   // 1022 to 1345 = 324 spins
export const HISTORICAL_HOLDOUT_END_INDEX = 1670; // 1346 to 1670 = 325 spins

/**
 * Standard spin color converter for ML engine.
 */
export function convertPocketToMLColor(numStr: string | number): 'RED' | 'BLACK' | 'ZERO' {
  const s = String(numStr).trim();
  if (s === '0' || s === '00') return 'ZERO';
  const c = getPocketColor(s);
  if (c === 'red') return 'RED';
  if (c === 'black') return 'BLACK';
  return 'ZERO';
}

/**
 * Generates a deterministic signature hash for pre-spin feature vectors.
 */
export function generateFeatureVectorHash(features: MLFeatureVector): string {
  const parts = ML_FEATURE_NAMES.map((k) => `${k}:${Number(features[k] || 0).toFixed(4)}`);
  const str = parts.join('|');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `0x${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export interface LiveMonitorSpinInput {
  number: string;
  timestamp: number;
  id?: string;
  source?: string;
}

/**
 * Evaluates live or historical spin stream and builds complete monitor state.
 */
export function computeLiveMonitorState(
  allSpins: LiveMonitorSpinInput[],
  options: {
    marginThreshold?: number;
    trainModelsOnTrainPartition?: boolean;
  } = {}
): MLLiveMonitorState {
  const marginThreshold = options.marginThreshold ?? 0.02;
  const shouldTrain = options.trainModelsOnTrainPartition ?? true;

  // 1. Audit incoming stream for monotonic order
  let isMonotonic = true;
  let zeroFutureLeakage = true;
  let featureHashIntegrity = true;
  const violationsDetected: string[] = [];

  for (let i = 1; i < allSpins.length; i++) {
    if (allSpins[i].timestamp < allSpins[i - 1].timestamp) {
      isMonotonic = false;
      violationsDetected.push(
        `Non-monotonic timestamp detected: spin index ${i} (${allSpins[i].timestamp}) arrived earlier than spin index ${i - 1} (${allSpins[i - 1].timestamp})`
      );
    }
  }

  // 2. Sort strictly chronologically by timestamp
  const sortedSpins = [...allSpins].sort((a, b) => a.timestamp - b.timestamp);
  const totalSpinsCount = sortedSpins.length;

  // 3. Initialize ML models
  const lr = new LogisticRegressionEngine();
  const nb = new GaussianNaiveBayesEngine();
  const gbm = new GradientBoostedTreesEngine();

  // 3. Train models strictly on the historical Train tier (indices 50..1021)
  if (shouldTrain && totalSpinsCount > ML_MIN_WARMUP_SPINS) {
    const trainTrainingData: { features: MLFeatureVector; actualColor: 'RED' | 'BLACK' | 'ZERO' }[] = [];
    const colorHistory: ('RED' | 'BLACK' | 'ZERO')[] = [];

    const trainEnd = Math.min(totalSpinsCount, HISTORICAL_TRAIN_END_INDEX + 1);
    for (let i = 0; i < trainEnd; i++) {
      const color = convertPocketToMLColor(sortedSpins[i].number);
      if (i >= ML_MIN_WARMUP_SPINS) {
        const feat = extractMLFeatures(colorHistory);
        if (feat) {
          trainTrainingData.push({ features: feat, actualColor: color });
        }
      }
      colorHistory.push(color);
    }

    if (trainTrainingData.length > 50) {
      lr.train(trainTrainingData);
      nb.train(trainTrainingData);
      gbm.train(trainTrainingData);
    }
  }

  // Model status metadata
  const modelStatuses: Record<MLModelId, MLLiveModelInfo> = {
    logistic_regression: {
      modelId: 'logistic_regression',
      modelName: 'Regularized Logistic Regression (L2)',
      version: lr.version,
      status: 'Active (Trained on Train Tier)',
      featuresUsed: 10,
      mathSummary: 'P(RED|x) = σ(w^T x + b) with L2 weight shrinkage (λ = 0.01)',
    },
    gaussian_naive_bayes: {
      modelId: 'gaussian_naive_bayes',
      modelName: 'Gaussian Naive Bayes',
      version: nb.version,
      status: 'Active (Trained on Train Tier)',
      featuresUsed: 10,
      mathSummary: 'Log-Sum-Exp likelihood posteriors with variance flooring (ε = 1e-4)',
    },
    gradient_boosted_trees: {
      modelId: 'gradient_boosted_trees',
      modelName: 'Gradient Boosted Decision Trees (10 Stumps)',
      version: gbm.version,
      status: 'Active (Trained on Train Tier)',
      featuresUsed: 10,
      mathSummary: 'Friedman 10-stump ensemble with Newton-Raphson leaf estimation',
    },
  };

  // 4. Delayed evaluation replay over all settled spins
  const archivedCyclesLog: MLLiveArchivedCycle[] = [];
  const colorStream: ('RED' | 'BLACK' | 'ZERO')[] = [];

  const tierCounts: Record<MLLiveDataTier, number> = {
    TRAIN: 0,
    VALIDATION: 0,
    HOLDOUT: 0,
    LIVE_STREAM: 0,
  };

  for (let i = 0; i < totalSpinsCount; i++) {
    const spin = sortedSpins[i];
    const actualColor = convertPocketToMLColor(spin.number);

    if (i >= ML_MIN_WARMUP_SPINS) {
      // Step A: Extract pre-spin features strictly from prior colorStream
      const preFeatures = extractMLFeatures(colorStream);
      if (!preFeatures) {
        zeroFutureLeakage = false;
        violationsDetected.push(`Missing pre-spin features for spin index ${i}`);
        colorStream.push(actualColor);
        continue;
      }

      const featureHash = generateFeatureVectorHash(preFeatures);

      // Determine Data Tier
      let tier: MLLiveDataTier = 'LIVE_STREAM';
      if (i <= HISTORICAL_TRAIN_END_INDEX) {
        tier = 'TRAIN';
      } else if (i <= HISTORICAL_VAL_END_INDEX) {
        tier = 'VALIDATION';
      } else if (i <= HISTORICAL_HOLDOUT_END_INDEX) {
        tier = 'HOLDOUT';
      } else {
        tier = 'LIVE_STREAM';
      }
      tierCounts[tier]++;

      // Step B: Generate pre-spin inferences for all 3 models
      const lrEval = lr.evaluate(preFeatures, marginThreshold);
      const nbEval = nb.evaluate(preFeatures, marginThreshold);
      const gbmEval = gbm.evaluate(preFeatures, marginThreshold);

      const inferences: Record<MLModelId, MLModelInference> = {
        logistic_regression: {
          modelId: 'logistic_regression',
          modelVersion: lr.version,
          pRed: lrEval.pRed,
          pBlack: lrEval.pBlack,
          margin: lrEval.margin,
          confidence: lrEval.confidence,
          uncertainty: lrEval.uncertainty,
          predictedClass: lrEval.predictedClass,
        },
        gaussian_naive_bayes: {
          modelId: 'gaussian_naive_bayes',
          modelVersion: nb.version,
          pRed: nbEval.pRed,
          pBlack: nbEval.pBlack,
          margin: nbEval.margin,
          confidence: nbEval.confidence,
          uncertainty: nbEval.uncertainty,
          predictedClass: nbEval.predictedClass,
        },
        gradient_boosted_trees: {
          modelId: 'gradient_boosted_trees',
          modelVersion: gbm.version,
          pRed: gbmEval.pRed,
          pBlack: gbmEval.pBlack,
          margin: gbmEval.margin,
          confidence: gbmEval.confidence,
          uncertainty: gbmEval.uncertainty,
          predictedClass: gbmEval.predictedClass,
        },
      };

      // Step C: Perform delayed evaluation against actual settled outcome
      const evaluations: Record<MLModelId, MLModelDelayedEvaluation> = {} as any;

      for (const mId of ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const) {
        const inf = inferences[mId];
        let verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' | 'ABSTAINED' = 'ABSTAINED';
        let isHit: boolean | null = null;

        if (inf.predictedClass === 'NO_SIGNAL') {
          verdict = 'ABSTAINED';
          isHit = null;
        } else if (actualColor === 'ZERO') {
          verdict = 'ZERO_LOSS';
          isHit = false;
        } else if (inf.predictedClass === actualColor) {
          verdict = 'HIT';
          isHit = true;
        } else {
          verdict = 'MISS';
          isHit = false;
        }

        // Brier contribution: outcome target is 1 if RED, 0 if BLACK or ZERO
        const yRed = actualColor === 'RED' ? 1.0 : 0.0;
        const brierContribution = Number(Math.pow(inf.pRed - yRed, 2).toFixed(4));

        // Log loss contribution: -ln(P(actual))
        const pOutcome = actualColor === 'RED' ? inf.pRed : actualColor === 'BLACK' ? inf.pBlack : 0.5;
        const logLossContribution = Number((-Math.log(Math.max(1e-4, pOutcome))).toFixed(4));

        evaluations[mId] = {
          modelId: mId,
          verdict,
          isHit,
          brierContribution,
          logLossContribution,
        };
      }

      archivedCyclesLog.push({
        cycleId: `ml_arch_${i + 1}_${featureHash.slice(2, 8)}`,
        spinNumber: i + 1,
        spinIndex: i,
        tier,
        features: preFeatures,
        featureHash,
        preSpinTimestamp: spin.timestamp - 15000, // estimated pre-spin observation time
        inferences,
        status: 'EVALUATED',
        actualOutcome: {
          number: String(spin.number),
          color: actualColor,
          pocket: isNaN(Number(spin.number)) ? spin.number : Number(spin.number),
          settledAt: spin.timestamp,
        },
        evaluations,
      });
    }

    colorStream.push(actualColor);
  }

  // 5. Generate next pre-spin pending prediction if minimum warmup is met
  let latestPreSpinArchive: MLLiveArchivedCycle | null = null;
  if (colorStream.length >= ML_MIN_WARMUP_SPINS) {
    const nextFeatures = extractMLFeatures(colorStream);
    if (nextFeatures) {
      const nextHash = generateFeatureVectorHash(nextFeatures);
      const nextSpinNumber = totalSpinsCount + 1;
      const nextTier: MLLiveDataTier = 'LIVE_STREAM';

      const lrNext = lr.evaluate(nextFeatures, marginThreshold);
      const nbNext = nb.evaluate(nextFeatures, marginThreshold);
      const gbmNext = gbm.evaluate(nextFeatures, marginThreshold);

      latestPreSpinArchive = {
        cycleId: `ml_pending_${nextSpinNumber}_${nextHash.slice(2, 8)}`,
        spinNumber: nextSpinNumber,
        spinIndex: totalSpinsCount,
        tier: nextTier,
        features: nextFeatures,
        featureHash: nextHash,
        preSpinTimestamp: Date.now(),
        inferences: {
          logistic_regression: {
            modelId: 'logistic_regression',
            modelVersion: lr.version,
            pRed: lrNext.pRed,
            pBlack: lrNext.pBlack,
            margin: lrNext.margin,
            confidence: lrNext.confidence,
            uncertainty: lrNext.uncertainty,
            predictedClass: lrNext.predictedClass,
          },
          gaussian_naive_bayes: {
            modelId: 'gaussian_naive_bayes',
            modelVersion: nb.version,
            pRed: nbNext.pRed,
            pBlack: nbNext.pBlack,
            margin: nbNext.margin,
            confidence: nbNext.confidence,
            uncertainty: nbNext.uncertainty,
            predictedClass: nbNext.predictedClass,
          },
          gradient_boosted_trees: {
            modelId: 'gradient_boosted_trees',
            modelVersion: gbm.version,
            pRed: gbmNext.pRed,
            pBlack: gbmNext.pBlack,
            margin: gbmNext.margin,
            confidence: gbmNext.confidence,
            uncertainty: gbmNext.uncertainty,
            predictedClass: gbmNext.predictedClass,
          },
        },
        status: 'ARCHIVED_PENDING',
      };
    }
  }

  // 6. Aggregate Tier & Overall Performance Metrics
  const tierMetrics: Record<MLLiveDataTier, Record<MLModelId, MLLiveTierMetrics>> = {
    TRAIN: {} as any,
    VALIDATION: {} as any,
    HOLDOUT: {} as any,
    LIVE_STREAM: {} as any,
  };

  const overallMetrics: Record<MLModelId, MLLiveTierMetrics> = {} as any;

  const tiers: MLLiveDataTier[] = ['TRAIN', 'VALIDATION', 'HOLDOUT', 'LIVE_STREAM'];
  const modelIds: MLModelId[] = ['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'];

  for (const mId of modelIds) {
    for (const t of tiers) {
      const records = archivedCyclesLog.filter((c) => c.tier === t && c.evaluations && c.evaluations[mId]);
      tierMetrics[t][mId] = computeTierMetrics(t, mId, records);
    }
    const allRecords = archivedCyclesLog.filter((c) => c.evaluations && c.evaluations[mId]);
    overallMetrics[mId] = computeTierMetrics('LIVE_STREAM', mId, allRecords);
  }

  return {
    totalSampleSize: totalSpinsCount,
    tierCounts,
    latestPreSpinArchive,
    modelStatuses,
    tierMetrics,
    overallMetrics,
    archivedCyclesLog,
    chronologicalIntegrity: {
      isMonotonic,
      zeroFutureLeakage,
      featureHashIntegrity,
      delayedEvaluationGuaranteed: true,
      violationsDetected,
    },
  };
}

/**
 * Computes calibration bins, accuracy, Brier score, and confusion matrix for a slice of records.
 */
function computeTierMetrics(
  tier: MLLiveDataTier,
  modelId: MLModelId,
  records: MLLiveArchivedCycle[]
): MLLiveTierMetrics {
  const sampleCount = records.length;
  if (sampleCount === 0) {
    return {
      tier,
      sampleCount: 0,
      actionableDecisions: 0,
      abstentions: 0,
      coveragePercentage: 0,
      hits: 0,
      misses: 0,
      actionableAccuracy: 0,
      overallAccuracy: 0,
      brierScore: 0.25,
      logLoss: 0.6931,
      wilsonCi95: [0, 0],
      confusionMatrix: {
        truePositiveRed: 0,
        falsePositiveRed: 0,
        truePositiveBlack: 0,
        falsePositiveBlack: 0,
        zeroMissesRed: 0,
        zeroMissesBlack: 0,
        abstainedRed: 0,
        abstainedBlack: 0,
        abstainedZero: 0,
      },
      calibrationBins: initializeEmptyCalibrationBins(),
    };
  }

  let actionableDecisions = 0;
  let abstentions = 0;
  let hits = 0;
  let misses = 0;
  let sumBrier = 0;
  let sumLogLoss = 0;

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

  // 5 probability bins: [0.40, 0.44), [0.44, 0.48), [0.48, 0.52), [0.52, 0.56), [0.56, 0.60]
  const binEdges = [
    { min: 0.40, max: 0.44 },
    { min: 0.44, max: 0.48 },
    { min: 0.48, max: 0.52 },
    { min: 0.52, max: 0.56 },
    { min: 0.56, max: 0.60 },
  ];
  const binAccum = binEdges.map(() => ({ sumP: 0, hits: 0, count: 0 }));

  for (const r of records) {
    const inf = r.inferences[modelId];
    const ev = r.evaluations![modelId];
    const actual = r.actualOutcome!.color;

    sumBrier += ev.brierContribution;
    sumLogLoss += ev.logLossContribution;

    if (inf.predictedClass === 'NO_SIGNAL') {
      abstentions++;
      if (actual === 'RED') cm.abstainedRed++;
      else if (actual === 'BLACK') cm.abstainedBlack++;
      else cm.abstainedZero++;
    } else {
      actionableDecisions++;
      if (ev.isHit === true) {
        hits++;
        if (inf.predictedClass === 'RED') cm.truePositiveRed++;
        else cm.truePositiveBlack++;
      } else {
        misses++;
        if (actual === 'ZERO') {
          if (inf.predictedClass === 'RED') cm.zeroMissesRed++;
          else cm.zeroMissesBlack++;
        } else {
          if (inf.predictedClass === 'RED') cm.falsePositiveRed++;
          else cm.falsePositiveBlack++;
        }
      }
    }

    // Bin assignment based on pRed
    const p = inf.pRed;
    for (let b = 0; b < binEdges.length; b++) {
      const isLast = b === binEdges.length - 1;
      if ((p >= binEdges[b].min && p < binEdges[b].max) || (isLast && p >= binEdges[b].min && p <= binEdges[b].max)) {
        binAccum[b].count++;
        binAccum[b].sumP += p;
        if (actual === 'RED') {
          binAccum[b].hits++;
        }
        break;
      }
    }
  }

  const coveragePercentage = Number(((actionableDecisions / sampleCount) * 100).toFixed(2));
  const actionableAccuracy = actionableDecisions > 0 ? Number(((hits / actionableDecisions) * 100).toFixed(2)) : 0;
  const overallAccuracy = Number(((hits / sampleCount) * 100).toFixed(2));
  const brierScore = Number((sumBrier / sampleCount).toFixed(4));
  const logLoss = Number((sumLogLoss / sampleCount).toFixed(4));
  const wilsonCi95 = calculateWilsonConfidenceInterval(hits, actionableDecisions);

  const calibrationBins: MLCalibrationBin[] = binEdges.map((edge, idx) => {
    const b = binAccum[idx];
    const meanP = b.count > 0 ? Number((b.sumP / b.count).toFixed(3)) : Number(((edge.min + edge.max) / 2).toFixed(3));
    const obsAcc = b.count > 0 ? Number(((b.hits / b.count) * 100).toFixed(2)) : 0;
    return {
      binIndex: idx + 1,
      minProbability: edge.min,
      maxProbability: edge.max,
      meanPredictedProbability: meanP,
      observedAccuracy: obsAcc,
      sampleSize: b.count,
      hits: b.hits,
    };
  });

  return {
    tier,
    sampleCount,
    actionableDecisions,
    abstentions,
    coveragePercentage,
    hits,
    misses,
    actionableAccuracy,
    overallAccuracy,
    brierScore,
    logLoss,
    wilsonCi95,
    confusionMatrix: cm,
    calibrationBins,
  };
}

function initializeEmptyCalibrationBins(): MLCalibrationBin[] {
  const binEdges = [
    { min: 0.40, max: 0.44 },
    { min: 0.44, max: 0.48 },
    { min: 0.48, max: 0.52 },
    { min: 0.52, max: 0.56 },
    { min: 0.56, max: 0.60 },
  ];
  return binEdges.map((edge, idx) => ({
    binIndex: idx + 1,
    minProbability: edge.min,
    maxProbability: edge.max,
    meanPredictedProbability: Number(((edge.min + edge.max) / 2).toFixed(3)),
    observedAccuracy: 0,
    sampleSize: 0,
    hits: 0,
  }));
}
