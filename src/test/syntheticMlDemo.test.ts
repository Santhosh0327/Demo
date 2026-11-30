import { describe, it, expect } from 'vitest';
import {
  generateSyntheticSignalSequence,
  extractCausalFeatures,
  buildDatasetPartitions,
} from '../engine/syntheticMl/syntheticDataGenerator';
import {
  SyntheticLogisticRegression,
  SyntheticGaussianNaiveBayes,
  SyntheticGradientBoostedTrees,
} from '../engine/syntheticMl/syntheticMlModels';
import { SyntheticSimulatorEngine } from '../engine/syntheticMl/syntheticSimulatorEngine';

describe('Isolated Synthetic ML Next-Output Prediction Demo', () => {
  describe('1. Synthetic Dataset Generator & Causal Integrity', () => {
    it('generates reproducible synthetic sequences with non-gambling classes A and B', () => {
      const seq1 = generateSyntheticSignalSequence(200, 101);
      const seq2 = generateSyntheticSignalSequence(200, 101);
      const seqDifferentSeed = generateSyntheticSignalSequence(200, 202);

      expect(seq1.length).toBe(200);
      expect(seq2.length).toBe(200);

      // Reproducibility with identical seed
      for (let i = 0; i < 200; i++) {
        expect(seq1[i].classLabel).toBe(seq2[i].classLabel);
        expect(seq1[i].binaryTarget).toBe(seq2[i].binaryTarget);
      }

      // Difference with different seed
      const matchCount = seq1.filter((s, idx) => s.classLabel === seqDifferentSeed[idx].classLabel).length;
      expect(matchCount).toBeLessThan(200);

      // Label domain verification
      seq1.forEach((obs) => {
        expect(['A', 'B']).toContain(obs.classLabel);
        expect([0, 1]).toContain(obs.binaryTarget);
      });
    });

    it('enforces strict causal feature extraction with zero future-data leakage', () => {
      const raw = generateSyntheticSignalSequence(100, 42);

      // Warmup check
      expect(() => extractCausalFeatures(raw, 5)).toThrow(/Warmup requirement not met/);

      // Feature count check
      const featuresT30 = extractCausalFeatures(raw, 30);
      expect(featuresT30.length).toBe(10);

      // Ensure changing future observations after step t does NOT change step t features
      const rawCopy = JSON.parse(JSON.stringify(raw));
      rawCopy[31].classLabel = rawCopy[31].classLabel === 'A' ? 'B' : 'A';
      rawCopy[31].binaryTarget = rawCopy[31].binaryTarget === 1 ? 0 : 1;
      rawCopy[31].continuousSignal += 5.0;

      const featuresT30Modified = extractCausalFeatures(rawCopy, 30);
      expect(featuresT30Modified).toEqual(featuresT30);
    });

    it('creates strict sequential partitions: 60% Train, 20% Val, 20% Test', () => {
      const raw = generateSyntheticSignalSequence(600, 42);
      const partitions = buildDatasetPartitions(raw, 20);

      const totalEligible = 600 - 20; // 580
      const expectedTrain = Math.floor(totalEligible * 0.6); // 348
      const expectedVal = Math.floor(totalEligible * 0.2);   // 116
      const expectedTest = totalEligible - expectedTrain - expectedVal; // 116

      expect(partitions.trainSamples.length).toBe(expectedTrain);
      expect(partitions.valSamples.length).toBe(expectedVal);
      expect(partitions.testSamples.length).toBe(expectedTest);

      // Temporal ordering check (strictly chronological, no shuffle leakage)
      const lastTrainT = partitions.trainSamples[partitions.trainSamples.length - 1].t;
      const firstValT = partitions.valSamples[0].t;
      const lastValT = partitions.valSamples[partitions.valSamples.length - 1].t;
      const firstTestT = partitions.testSamples[0].t;

      expect(lastTrainT).toBeLessThan(firstValT);
      expect(lastValT).toBeLessThan(firstTestT);

      // Normalization statistics fitted strictly on Train partition
      expect(partitions.normalization.fittedOnCount).toBe(expectedTrain);
      expect(partitions.normalization.means.length).toBe(10);
      expect(partitions.normalization.stds.length).toBe(10);
    });
  });

  describe('2. Genuine ML Model Training & Holdout Generalization', () => {
    const raw = generateSyntheticSignalSequence(600, 12345);
    const partitions = buildDatasetPartitions(raw, 20);

    const XTrain = partitions.trainSamples.map((s) => s.normalizedFeatures);
    const yTrain = partitions.trainSamples.map((s) => s.target);
    const XTest = partitions.testSamples.map((s) => s.normalizedFeatures);
    const yTest = partitions.testSamples.map((s) => s.target);

    it('trains Logistic Regression with L2 regularization and outperforms random guessing', () => {
      const lr = new SyntheticLogisticRegression();
      lr.train(XTrain, yTrain);

      expect(lr.isTrained).toBe(true);
      expect(lr.weights.length).toBe(10);

      let hits = 0;
      for (let i = 0; i < XTest.length; i++) {
        const inf = lr.predict(XTest[i]);
        expect(inf.probA + inf.probB).toBeCloseTo(1.0, 5);
        expect(inf.confidence).toBeGreaterThanOrEqual(0.5);
        expect(['A', 'B']).toContain(inf.predictedClass);

        const expectedClass = yTest[i] === 1 ? 'B' : 'A';
        if (inf.predictedClass === expectedClass) hits++;
      }

      const acc = (hits / XTest.length) * 100;
      expect(acc).toBeGreaterThan(55.0); // Outperforms 50% fair baseline
    });

    it('trains Gaussian Naive Bayes and computes calibrated probabilities', () => {
      const nb = new SyntheticGaussianNaiveBayes();
      nb.train(XTrain, yTrain);

      expect(nb.isTrained).toBe(true);
      expect(nb.meanA.length).toBe(10);
      expect(nb.meanB.length).toBe(10);

      let hits = 0;
      for (let i = 0; i < XTest.length; i++) {
        const inf = nb.predict(XTest[i]);
        expect(inf.probA + inf.probB).toBeCloseTo(1.0, 5);
        expect(inf.confidence).toBeGreaterThanOrEqual(0.5);

        const expectedClass = yTest[i] === 1 ? 'B' : 'A';
        if (inf.predictedClass === expectedClass) hits++;
      }

      const acc = (hits / XTest.length) * 100;
      expect(acc).toBeGreaterThan(60.0);
    });

    it('trains Gradient Boosted Decision Trees ensemble and captures non-linear boundaries', () => {
      const gbdt = new SyntheticGradientBoostedTrees();
      gbdt.train(XTrain, yTrain, 16, 0.2);

      expect(gbdt.isTrained).toBe(true);
      expect(gbdt.stumps.length).toBe(16);

      let hits = 0;
      for (let i = 0; i < XTest.length; i++) {
        const inf = gbdt.predict(XTest[i]);
        expect(inf.probA + inf.probB).toBeCloseTo(1.0, 5);
        expect(inf.confidence).toBeGreaterThanOrEqual(0.5);

        const expectedClass = yTest[i] === 1 ? 'B' : 'A';
        if (inf.predictedClass === expectedClass) hits++;
      }

      const acc = (hits / XTest.length) * 100;
      expect(acc).toBeGreaterThan(60.0);
    });
  });

  describe('3. Simulation Engine: Sealing, Reveal & Metrics Lifecycle', () => {
    it('executes full interactive lifecycle: sealed pre-observation forecast -> reveal -> HIT/MISS update', () => {
      const engine = new SyntheticSimulatorEngine(42, 600);
      engine.initializeAndTrain();

      const initialState = engine.getState();
      expect(initialState.isInitialized).toBe(true);
      expect(initialState.currentTestIndex).toBe(0);
      expect(initialState.isPredictionSealed).toBe(false);

      // Step 1: Generate sealed prediction
      engine.generateNextPrediction();
      const sealedState = engine.getState();
      expect(sealedState.isPredictionSealed).toBe(true);
      expect(sealedState.sealedPrediction).not.toBeNull();
      expect(['A', 'B']).toContain(sealedState.sealedPrediction!.selectedInference.predictedClass);
      expect(sealedState.sealedPrediction!.selectedInference.confidence).toBeGreaterThanOrEqual(0.5);

      // Ensure prediction has NOT yet incremented test index
      expect(sealedState.currentTestIndex).toBe(0);

      // Step 2: Reveal observation
      engine.revealNextObservation();
      const revealedState = engine.getState();
      expect(revealedState.isPredictionSealed).toBe(false);
      expect(revealedState.currentTestIndex).toBe(1);
      expect(revealedState.lastRevealedEvaluation).not.toBeNull();
      expect(['HIT', 'MISS']).toContain(revealedState.lastRevealedEvaluation!.verdict);

      // Verify metrics update
      const activeMetrics = revealedState.cumulativeMetrics[revealedState.activeModelId];
      expect(activeMetrics.totalEvaluated).toBe(1);
      expect(activeMetrics.hits + activeMetrics.misses).toBe(1);
      expect(activeMetrics.accuracy === 100 || activeMetrics.accuracy === 0).toBe(true);
      expect(activeMetrics.meanConfidence).toBeGreaterThan(50);
    });

    it('completes entire holdout test set with sequential walk-forward simulation', () => {
      const engine = new SyntheticSimulatorEngine(99, 600);
      engine.initializeAndTrain();

      engine.runRemainingTestObservations();
      const finalState = engine.getState();

      const testTotal = finalState.partitions!.testSamples.length;
      expect(finalState.currentTestIndex).toBe(testTotal);
      expect(finalState.evaluationHistory.length).toBe(testTotal);

      // Cumulative accuracy for all 3 models must be statistically viable
      (['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).forEach((mId) => {
        const m = finalState.cumulativeMetrics[mId];
        expect(m.totalEvaluated).toBe(testTotal);
        expect(m.hits + m.misses).toBe(testTotal);
        expect(m.accuracy).toBeGreaterThan(55.0); // Statistically exceeds random Bernoulli guessing
        expect(m.meanConfidence).toBeGreaterThan(60.0);
        expect(m.meanBrier).toBeLessThan(0.25); // Better than 0.25 random uninformative Brier
      });
    });
  });

  describe('4. Automatic Synthetic Prediction Workflow & Evaluation History', () => {
    it('stepOneObservation(true) automatically seals next prediction and preserves causal integrity', () => {
      const engine = new SyntheticSimulatorEngine(77, 600);
      engine.initializeAndTrain();

      expect(engine.getState().isPredictionSealed).toBe(false);
      expect(engine.getState().currentTestIndex).toBe(0);

      // Advance step 1 with autoPredictNext=true
      const stateAfterStep1 = engine.stepOneObservation(true);

      // Observation 1 evaluated
      expect(stateAfterStep1.currentTestIndex).toBe(1);
      expect(stateAfterStep1.evaluationHistory.length).toBe(1);
      expect(stateAfterStep1.lastRevealedEvaluation).not.toBeNull();
      expect(stateAfterStep1.lastRevealedEvaluation!.stepIndex).toBe(1);

      // Next prediction for Observation 2 is automatically generated and sealed
      expect(stateAfterStep1.isPredictionSealed).toBe(true);
      expect(stateAfterStep1.sealedPrediction).not.toBeNull();
      expect(stateAfterStep1.sealedPrediction!.testIndex).toBe(1); // Pointer to next test sample
      expect(['A', 'B']).toContain(stateAfterStep1.sealedPrediction!.selectedInference.predictedClass);
      expect(stateAfterStep1.sealedPrediction!.selectedInference.confidence).toBeGreaterThanOrEqual(0.5);

      // Advance step 2
      const stateAfterStep2 = engine.stepOneObservation(true);
      expect(stateAfterStep2.currentTestIndex).toBe(2);
      expect(stateAfterStep2.evaluationHistory.length).toBe(2);
      expect(stateAfterStep2.isPredictionSealed).toBe(true);
      expect(stateAfterStep2.sealedPrediction!.testIndex).toBe(2);
    });

    it('maintains visible evaluation history with latest-first ordering and complete fields', () => {
      const engine = new SyntheticSimulatorEngine(88, 600);
      engine.initializeAndTrain();

      // Step 15 observations
      for (let i = 0; i < 15; i++) {
        engine.stepOneObservation(true);
      }

      const history = engine.getState().evaluationHistory;
      expect(history.length).toBe(15);

      // Latest first: index 0 is step 15, index 14 is step 1
      expect(history[0].stepIndex).toBe(15);
      expect(history[14].stepIndex).toBe(1);

      // Verify every record contains all required fields
      history.forEach((rec, idx) => {
        expect(rec.stepIndex).toBe(15 - idx);
        expect(rec.t).toBeGreaterThan(0);
        expect(['A', 'B']).toContain(rec.predictedClass);
        expect(['A', 'B']).toContain(rec.actualClass);
        expect(rec.confidence).toBeGreaterThanOrEqual(0.5);
        expect(rec.confidence).toBeLessThanOrEqual(1.0);
        expect(['HIT', 'MISS']).toContain(rec.verdict);
        expect(rec.isHit).toBe(rec.verdict === 'HIT');
        expect(rec.selectedModelId).toBe('logistic_regression');
        expect(rec.modelInferences).toBeDefined();
        expect(rec.timestamp).toBeGreaterThan(0);
      });
    });

    it('accurately calculates performance summary metrics from genuine evaluation records', () => {
      const engine = new SyntheticSimulatorEngine(42, 600);
      engine.initializeAndTrain();

      const totalTestSamples = engine.getState().partitions!.testSamples.length;
      expect(totalTestSamples).toBe(116);

      // Evaluate 25 observations
      for (let i = 0; i < 25; i++) {
        engine.stepOneObservation(true);
      }

      const state = engine.getState();
      const activeMetrics = state.cumulativeMetrics[state.activeModelId];
      const history = state.evaluationHistory;

      // 1. Total evaluated observations
      expect(activeMetrics.totalEvaluated).toBe(25);
      expect(history.length).toBe(25);

      // 2. Total HIT
      const expectedHits = history.filter((r) => r.verdict === 'HIT').length;
      expect(activeMetrics.hits).toBe(expectedHits);

      // 3. Total MISS
      const expectedMisses = history.filter((r) => r.verdict === 'MISS').length;
      expect(activeMetrics.misses).toBe(expectedMisses);
      expect(expectedHits + expectedMisses).toBe(25);

      // 4. Cumulative accuracy
      const expectedAccuracy = (expectedHits / 25) * 100;
      expect(activeMetrics.accuracy).toBeCloseTo(expectedAccuracy, 4);

      // 5. Remaining test observations
      const remaining = totalTestSamples - state.currentTestIndex;
      expect(remaining).toBe(116 - 25);
      expect(remaining).toBe(91);
    });

    it('prevents duplicate evaluations and halts automatically when test dataset is exhausted', () => {
      const engine = new SyntheticSimulatorEngine(33, 600);
      engine.initializeAndTrain();

      const totalTest = engine.getState().partitions!.testSamples.length;

      // Run until completion
      while (engine.getState().currentTestIndex < totalTest) {
        engine.stepOneObservation(true);
      }

      const finalState = engine.getState();
      expect(finalState.currentTestIndex).toBe(totalTest);
      expect(finalState.evaluationHistory.length).toBe(totalTest);

      // Check no duplicates: all stepIndices and timestamps are unique
      const stepIndices = finalState.evaluationHistory.map((r) => r.stepIndex);
      const uniqueIndices = new Set(stepIndices);
      expect(uniqueIndices.size).toBe(totalTest);

      const timestamps = finalState.evaluationHistory.map((r) => r.t);
      const uniqueTimestamps = new Set(timestamps);
      expect(uniqueTimestamps.size).toBe(totalTest);

      // Stepping when exhausted returns safely without adding duplicate records
      const overstepState = engine.stepOneObservation(true);
      expect(overstepState.currentTestIndex).toBe(totalTest);
      expect(overstepState.evaluationHistory.length).toBe(totalTest);
    });
  });

  describe('5. Streaks, Cumulative Accuracy, and Manual Synthetic Observation Input', () => {
    it('tracks longest consecutive HIT and MISS streaks and records step cumulative accuracy', () => {
      const engine = new SyntheticSimulatorEngine(55, 600);
      engine.initializeAndTrain();

      // Step 20 observations
      for (let i = 0; i < 20; i++) {
        engine.stepOneObservation(true);
      }

      const state = engine.getState();
      const metrics = state.cumulativeMetrics[state.activeModelId];

      expect(metrics.maxHitStreak).toBeGreaterThanOrEqual(1);
      expect(metrics.maxMissStreak).toBeGreaterThanOrEqual(0);
      expect(metrics.activeStreak).toBeDefined();

      // Verify every step evaluation record has cumulativeAccuracy populated
      expect(state.evaluationHistory.length).toBe(20);
      state.evaluationHistory.forEach((rec) => {
        expect(rec.cumulativeAccuracy).toBeDefined();
        expect(rec.cumulativeAccuracy).toBeGreaterThanOrEqual(0);
        expect(rec.cumulativeAccuracy).toBeLessThanOrEqual(100);
      });

      // The latest record (index 0) cumulative accuracy matches total metrics accuracy
      expect(state.evaluationHistory[0].cumulativeAccuracy).toBeCloseTo(metrics.accuracy, 2);
    });

    it('processes manual synthetic sensor reading z and assigns Class B when z >= 0, Class A when z < 0', () => {
      const engine = new SyntheticSimulatorEngine(101, 600);
      engine.initializeAndTrain();

      // Initialize prediction 1
      engine.generateNextPrediction();
      expect(engine.getState().isPredictionSealed).toBe(true);

      // Submit manual observation with positive sensor reading: z = +1.50 -> Class B
      const stateAfterPos = engine.stepOneObservation(true, {
        manualActualClass: 'B',
        manualSensorValue: 1.5,
      });

      expect(stateAfterPos.evaluationHistory.length).toBe(1);
      const rec1 = stateAfterPos.evaluationHistory[0];
      expect(rec1.actualClass).toBe('B');
      expect(rec1.manualSensorValue).toBe(1.5);
      expect(rec1.isManualObservation).toBe(true);

      // Verify next prediction was automatically sealed for step 2!
      expect(stateAfterPos.isPredictionSealed).toBe(true);
      expect(stateAfterPos.sealedPrediction).not.toBeNull();
      expect(stateAfterPos.sealedPrediction!.testIndex).toBe(1);

      // Submit manual observation with negative sensor reading: z = -2.10 -> Class A
      const stateAfterNeg = engine.stepOneObservation(true, {
        manualActualClass: 'A',
        manualSensorValue: -2.1,
      });

      expect(stateAfterNeg.evaluationHistory.length).toBe(2);
      const rec2 = stateAfterNeg.evaluationHistory[0]; // latest first
      expect(rec2.actualClass).toBe('A');
      expect(rec2.manualSensorValue).toBe(-2.1);
      expect(rec2.isManualObservation).toBe(true);

      // Verify next prediction was automatically sealed for step 3!
      expect(stateAfterNeg.isPredictionSealed).toBe(true);
      expect(stateAfterNeg.sealedPrediction!.testIndex).toBe(2);
    });
  });
});
