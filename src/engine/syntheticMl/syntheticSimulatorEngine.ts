import {
  SyntheticClass,
  SyntheticModelId,
  ModelInferenceResult,
  StepEvaluationRecord,
  ModelCumulativeMetrics,
  DatasetPartitions,
} from './types';
import {
  generateSyntheticSignalSequence,
  buildDatasetPartitions,
} from './syntheticDataGenerator';
import {
  SyntheticLogisticRegression,
  SyntheticGaussianNaiveBayes,
  SyntheticGradientBoostedTrees,
} from './syntheticMlModels';

export interface SyntheticDemoState {
  isInitialized: boolean;
  isTraining: boolean;
  seed: number;
  totalLength: number;
  partitions: DatasetPartitions | null;
  currentTestIndex: number; // Index into partitions.testSamples
  isPredictionSealed: boolean;
  activeModelId: SyntheticModelId;
  sealedPrediction: {
    t: number;
    testIndex: number;
    selectedInference: ModelInferenceResult;
    allInferences: Record<SyntheticModelId, ModelInferenceResult>;
  } | null;
  lastRevealedEvaluation: StepEvaluationRecord | null;
  evaluationHistory: StepEvaluationRecord[];
  cumulativeMetrics: Record<SyntheticModelId, ModelCumulativeMetrics>;
}

export function createInitialDemoState(seed = 42, totalLength = 600): SyntheticDemoState {
  const initialMetricsForModel = (modelId: SyntheticModelId, modelName: string): ModelCumulativeMetrics => ({
    modelId,
    modelName,
    totalEvaluated: 0,
    hits: 0,
    misses: 0,
    accuracy: 0,
    meanConfidence: 0,
    meanBrier: 0,
    meanLogLoss: 0,
    activeStreak: 0,
  });

  return {
    isInitialized: false,
    isTraining: false,
    seed,
    totalLength,
    partitions: null,
    currentTestIndex: 0,
    isPredictionSealed: false,
    activeModelId: 'logistic_regression',
    sealedPrediction: null,
    lastRevealedEvaluation: null,
    evaluationHistory: [],
    cumulativeMetrics: {
      logistic_regression: initialMetricsForModel('logistic_regression', 'Logistic Regression (L2)'),
      gaussian_naive_bayes: initialMetricsForModel('gaussian_naive_bayes', 'Gaussian Naive Bayes'),
      gradient_boosted_trees: initialMetricsForModel('gradient_boosted_trees', 'Gradient Boosted Trees'),
    },
  };
}

export class SyntheticSimulatorEngine {
  private state: SyntheticDemoState;
  private lrModel = new SyntheticLogisticRegression();
  private nbModel = new SyntheticGaussianNaiveBayes();
  private gbdtModel = new SyntheticGradientBoostedTrees();

  constructor(seed = 42, totalLength = 600) {
    this.state = createInitialDemoState(seed, totalLength);
  }

  public getState(): SyntheticDemoState {
    return this.state;
  }

  public setActiveModel(modelId: SyntheticModelId): void {
    this.state.activeModelId = modelId;
    if (this.state.isPredictionSealed && this.state.sealedPrediction) {
      this.state.sealedPrediction.selectedInference = this.state.sealedPrediction.allInferences[modelId];
    }
  }

  /**
   * Initializes dataset and trains all 3 ML models on strictly the Train partition.
   */
  public initializeAndTrain(seed?: number): SyntheticDemoState {
    const s = seed !== undefined ? seed : this.state.seed;
    this.state = createInitialDemoState(s, this.state.totalLength);
    this.state.isTraining = true;

    // 1. Generate non-gambling sequential telemetry
    const rawSequence = generateSyntheticSignalSequence(this.state.totalLength, s);

    // 2. Build causal partitions (60% Train, 20% Val, 20% Test)
    const partitions = buildDatasetPartitions(rawSequence);
    this.state.partitions = partitions;

    // 3. Extract training matrices
    const XTrain = partitions.trainSamples.map((samp) => samp.normalizedFeatures);
    const yTrain = partitions.trainSamples.map((samp) => samp.target);

    // 4. Train real ML models
    this.lrModel = new SyntheticLogisticRegression();
    this.lrModel.train(XTrain, yTrain);

    this.nbModel = new SyntheticGaussianNaiveBayes();
    this.nbModel.train(XTrain, yTrain);

    this.gbdtModel = new SyntheticGradientBoostedTrees();
    this.gbdtModel.train(XTrain, yTrain);

    this.state.isTraining = false;
    this.state.isInitialized = true;
    this.state.currentTestIndex = 0;

    return this.state;
  }

  /**
   * Generates a sealed pre-observation prediction for the upcoming test observation.
   * Does NOT reveal the true label.
   */
  public generateNextPrediction(): SyntheticDemoState {
    if (!this.state.isInitialized || !this.state.partitions) {
      throw new Error('Engine must be initialized before generating predictions.');
    }

    const { testSamples } = this.state.partitions;
    if (this.state.currentTestIndex >= testSamples.length) {
      throw new Error('All test observations have been completed.');
    }

    const currentSample = testSamples[this.state.currentTestIndex];
    const features = currentSample.normalizedFeatures;

    // Genuine ML inference from each model
    const lrInf = this.lrModel.predict(features);
    const nbInf = this.nbModel.predict(features);
    const gbdtInf = this.gbdtModel.predict(features);

    const allInferences: Record<SyntheticModelId, ModelInferenceResult> = {
      logistic_regression: lrInf,
      gaussian_naive_bayes: nbInf,
      gradient_boosted_trees: gbdtInf,
    };

    const selectedInference = allInferences[this.state.activeModelId];

    this.state.isPredictionSealed = true;
    this.state.sealedPrediction = {
      t: currentSample.t,
      testIndex: this.state.currentTestIndex,
      selectedInference,
      allInferences,
    };

    return this.state;
  }

  /**
   * Reveals the actual simulated observation, evaluates HIT/MISS, and updates cumulative metrics.
   * Can accept optional manual actual class / sensor reading override.
   */
  public revealNextObservation(options?: {
    manualActualClass?: SyntheticClass;
    manualSensorValue?: number;
  }): SyntheticDemoState {
    if (!this.state.isPredictionSealed || !this.state.sealedPrediction || !this.state.partitions) {
      throw new Error('Cannot reveal observation without a sealed prediction.');
    }

    const { testSamples } = this.state.partitions;
    const currentSample = testSamples[this.state.currentTestIndex];
    const actualClass = options?.manualActualClass ?? currentSample.classLabel;
    const selectedInf = this.state.sealedPrediction.selectedInference;

    const isHit = selectedInf.predictedClass === actualClass;
    const verdict: 'HIT' | 'MISS' = isHit ? 'HIT' : 'MISS';
    const targetBinary: 0 | 1 = actualClass === 'B' ? 1 : 0;

    const activeM = this.state.cumulativeMetrics[this.state.activeModelId];
    const newEvaluated = activeM.totalEvaluated + 1;
    const activeHits = activeM.hits + (selectedInf.predictedClass === actualClass ? 1 : 0);
    const stepCumulativeAccuracy = (activeHits / newEvaluated) * 100;

    const stepRecord: StepEvaluationRecord = {
      stepIndex: this.state.currentTestIndex + 1,
      t: currentSample.t,
      predictedClass: selectedInf.predictedClass,
      actualClass,
      confidence: selectedInf.confidence,
      verdict,
      isHit,
      selectedModelId: this.state.activeModelId,
      modelInferences: this.state.sealedPrediction.allInferences,
      timestamp: Date.now(),
      cumulativeAccuracy: stepCumulativeAccuracy,
      manualSensorValue: options?.manualSensorValue,
      isManualObservation: !!options?.manualActualClass,
    };

    // Update cumulative metrics for all 3 models
    (['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).forEach((mId) => {
      const inf = this.state.sealedPrediction!.allInferences[mId];
      const modelHit = inf.predictedClass === actualClass;
      const brierError = Math.pow(inf.probB - targetBinary, 2);
      const logLoss = -(
        targetBinary * Math.log(Math.max(1e-6, inf.probB)) +
        (1 - targetBinary) * Math.log(Math.max(1e-6, inf.probA))
      );

      const m = this.state.cumulativeMetrics[mId];
      const prevTotal = m.totalEvaluated;
      const newTotal = prevTotal + 1;

      m.totalEvaluated = newTotal;
      if (modelHit) {
        m.hits += 1;
        m.activeStreak = m.activeStreak >= 0 ? m.activeStreak + 1 : 1;
        m.maxHitStreak = Math.max(m.maxHitStreak || 0, m.activeStreak);
      } else {
        m.misses += 1;
        m.activeStreak = m.activeStreak <= 0 ? m.activeStreak - 1 : -1;
        m.maxMissStreak = Math.max(m.maxMissStreak || 0, Math.abs(m.activeStreak));
      }
      m.accuracy = (m.hits / newTotal) * 100;
      m.meanConfidence = (m.meanConfidence * prevTotal + inf.confidence * 100) / newTotal;
      m.meanBrier = (m.meanBrier * prevTotal + brierError) / newTotal;
      m.meanLogLoss = (m.meanLogLoss * prevTotal + logLoss) / newTotal;
    });

    this.state.lastRevealedEvaluation = stepRecord;
    this.state.evaluationHistory.unshift(stepRecord);

    // Advance pointer and reset sealed flag
    this.state.currentTestIndex += 1;
    this.state.isPredictionSealed = false;
    this.state.sealedPrediction = null;

    return this.state;
  }

  /**
   * Advances one observation step:
   * 1. Ensures prediction is sealed (generates if needed).
   * 2. Reveals observation and evaluates verdict/metrics.
   * 3. Automatically generates and seals the next prediction if autoPredictNext is true
   *    and more observations remain in the holdout test set.
   * Prevents duplicate evaluations and guarantees causal integrity.
   */
  public stepOneObservation(
    autoPredictNext = true,
    options?: { manualActualClass?: SyntheticClass; manualSensorValue?: number }
  ): SyntheticDemoState {
    if (!this.state.isInitialized || !this.state.partitions) {
      throw new Error('Engine must be initialized before stepping.');
    }

    const totalAvailable = this.state.partitions.testSamples.length;
    if (this.state.currentTestIndex >= totalAvailable) {
      return this.state;
    }

    // Ensure pre-observation prediction is sealed
    if (!this.state.isPredictionSealed) {
      this.generateNextPrediction();
    }

    // Reveal and score observation
    this.revealNextObservation(options);

    // Automatically seal next prediction if requested and observations remain
    if (autoPredictNext && this.state.currentTestIndex < totalAvailable) {
      this.generateNextPrediction();
    }

    return this.state;
  }

  /**
   * Runs sequential walk-forward simulation for remaining test observations.
   */
  public runRemainingTestObservations(maxSteps?: number): SyntheticDemoState {
    if (!this.state.isInitialized || !this.state.partitions) return this.state;

    const totalAvailable = this.state.partitions.testSamples.length;
    let stepsRun = 0;
    const limit = maxSteps || (totalAvailable - this.state.currentTestIndex);

    while (this.state.currentTestIndex < totalAvailable && stepsRun < limit) {
      if (!this.state.isPredictionSealed) {
        this.generateNextPrediction();
      }
      this.revealNextObservation();
      stepsRun++;
    }

    return this.state;
  }
}
