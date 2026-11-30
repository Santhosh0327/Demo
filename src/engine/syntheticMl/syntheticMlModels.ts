import { SyntheticClass, ModelInferenceResult } from './types';

/**
 * 1. Regularized Logistic Regression Engine
 * Optimized using mini-batch gradient descent with L2 weight decay.
 */
export class SyntheticLogisticRegression {
  public weights: number[] = [];
  public bias = 0;
  public isTrained = false;

  public train(
    X: number[][],
    y: (0 | 1)[],
    epochs = 160,
    learningRate = 0.04,
    l2Lambda = 0.01
  ): void {
    if (X.length === 0 || X.length !== y.length) {
      throw new Error('Invalid training dimensions for Logistic Regression.');
    }

    const numFeatures = X[0].length;
    this.weights = new Array<number>(numFeatures).fill(0);
    this.bias = 0;

    for (let ep = 0; ep < epochs; ep++) {
      for (let i = 0; i < X.length; i++) {
        let z = this.bias;
        for (let j = 0; j < numFeatures; j++) {
          z += this.weights[j] * X[i][j];
        }

        const p = 1.0 / (1.0 + Math.exp(-Math.max(-20, Math.min(20, z))));
        const error = p - y[i];

        // Bias update
        this.bias -= learningRate * error;

        // Weight updates with L2 regularization
        for (let j = 0; j < numFeatures; j++) {
          this.weights[j] -= learningRate * (error * X[i][j] + l2Lambda * this.weights[j]);
        }
      }
    }

    this.isTrained = true;
  }

  public predict(features: number[]): ModelInferenceResult {
    if (!this.isTrained) {
      throw new Error('Logistic Regression model is not trained yet.');
    }

    let z = this.bias;
    for (let j = 0; j < features.length; j++) {
      z += this.weights[j] * features[j];
    }

    const probB = 1.0 / (1.0 + Math.exp(-Math.max(-20, Math.min(20, z))));
    const probA = 1.0 - probB;
    const predictedClass: SyntheticClass = probB >= 0.5 ? 'B' : 'A';
    const confidence = Math.max(probA, probB);

    return {
      modelId: 'logistic_regression',
      modelName: 'Logistic Regression (L2)',
      predictedClass,
      confidence,
      probA,
      probB,
      margin: Math.abs(probB - 0.5),
    };
  }
}

/**
 * 2. Gaussian Naive Bayes Engine
 * Fits empirical class priors, means, and smoothed variances per feature.
 */
export class SyntheticGaussianNaiveBayes {
  public priorA = 0.5;
  public priorB = 0.5;
  public meanA: number[] = [];
  public meanB: number[] = [];
  public varA: number[] = [];
  public varB: number[] = [];
  public isTrained = false;

  public train(X: number[][], y: (0 | 1)[], smoothingEps = 1e-3): void {
    if (X.length === 0 || X.length !== y.length) {
      throw new Error('Invalid training dimensions for Gaussian Naive Bayes.');
    }

    const numFeatures = X[0].length;
    let countA = 0;
    let countB = 0;

    this.meanA = new Array<number>(numFeatures).fill(0);
    this.meanB = new Array<number>(numFeatures).fill(0);

    for (let i = 0; i < X.length; i++) {
      if (y[i] === 1) {
        countB++;
        for (let j = 0; j < numFeatures; j++) this.meanB[j] += X[i][j];
      } else {
        countA++;
        for (let j = 0; j < numFeatures; j++) this.meanA[j] += X[i][j];
      }
    }

    this.priorA = countA / X.length;
    this.priorB = countB / X.length;

    for (let j = 0; j < numFeatures; j++) {
      this.meanA[j] = countA > 0 ? this.meanA[j] / countA : 0;
      this.meanB[j] = countB > 0 ? this.meanB[j] / countB : 0;
    }

    this.varA = new Array<number>(numFeatures).fill(0);
    this.varB = new Array<number>(numFeatures).fill(0);

    for (let i = 0; i < X.length; i++) {
      if (y[i] === 1) {
        for (let j = 0; j < numFeatures; j++) {
          this.varB[j] += Math.pow(X[i][j] - this.meanB[j], 2);
        }
      } else {
        for (let j = 0; j < numFeatures; j++) {
          this.varA[j] += Math.pow(X[i][j] - this.meanA[j], 2);
        }
      }
    }

    for (let j = 0; j < numFeatures; j++) {
      this.varA[j] = (countA > 1 ? this.varA[j] / countA : 1.0) + smoothingEps;
      this.varB[j] = (countB > 1 ? this.varB[j] / countB : 1.0) + smoothingEps;
    }

    this.isTrained = true;
  }

  public predict(features: number[]): ModelInferenceResult {
    if (!this.isTrained) {
      throw new Error('Gaussian Naive Bayes model is not trained yet.');
    }

    let logLikA = Math.log(Math.max(1e-6, this.priorA));
    let logLikB = Math.log(Math.max(1e-6, this.priorB));

    for (let j = 0; j < features.length; j++) {
      const x = features[j];

      // Gaussian log-PDF: -0.5*ln(2*pi*var) - (x-mu)^2 / (2*var)
      const termA =
        -0.5 * Math.log(2 * Math.PI * this.varA[j]) -
        Math.pow(x - this.meanA[j], 2) / (2 * this.varA[j]);
      const termB =
        -0.5 * Math.log(2 * Math.PI * this.varB[j]) -
        Math.pow(x - this.meanB[j], 2) / (2 * this.varB[j]);

      logLikA += termA;
      logLikB += termB;
    }

    // Log-sum-exp stabilization
    const maxLog = Math.max(logLikA, logLikB);
    const expA = Math.exp(Math.max(-50, logLikA - maxLog));
    const expB = Math.exp(Math.max(-50, logLikB - maxLog));
    const probB = expB / (expA + expB);
    const probA = 1.0 - probB;

    const predictedClass: SyntheticClass = probB >= 0.5 ? 'B' : 'A';
    const confidence = Math.max(probA, probB);

    return {
      modelId: 'gaussian_naive_bayes',
      modelName: 'Gaussian Naive Bayes',
      predictedClass,
      confidence,
      probA,
      probB,
      margin: Math.abs(probB - 0.5),
    };
  }
}

/**
 * 3. Gradient Boosted Decision Trees (Stumps) Engine
 * Sequential boosting of 1-split decision stumps fitting gradient residuals.
 */
export interface GBDTStump {
  featureIndex: number;
  threshold: number;
  leftValue: number;
  rightValue: number;
}

export class SyntheticGradientBoostedTrees {
  public stumps: GBDTStump[] = [];
  public initialLogOdds = 0;
  public shrinkage = 0.2;
  public isTrained = false;

  public train(
    X: number[][],
    y: (0 | 1)[],
    numStumps = 16,
    shrinkage = 0.2
  ): void {
    if (X.length === 0 || X.length !== y.length) {
      throw new Error('Invalid training dimensions for Gradient Boosted Trees.');
    }

    this.shrinkage = shrinkage;
    this.stumps = [];

    const numSamples = X.length;
    const numFeatures = X[0].length;

    // Initial base prediction: log odds of class 1
    const pMean = Math.max(0.01, Math.min(0.99, y.reduce<number>((a, b) => a + b, 0) / numSamples));
    this.initialLogOdds = Math.log(pMean / (1 - pMean));

    const rawPredictions = new Array<number>(numSamples).fill(this.initialLogOdds);

    for (let m = 0; m < numStumps; m++) {
      const probs = rawPredictions.map((z) => 1.0 / (1.0 + Math.exp(-Math.max(-20, Math.min(20, z)))));
      const residuals = probs.map((p, i) => -(p - y[i]));

      let bestFeat = 0;
      let bestThreshold = 0;
      let bestGain = -Infinity;
      let bestLeftVal = 0;
      let bestRightVal = 0;

      for (let j = 0; j < numFeatures; j++) {
        // Collect candidate thresholds from sample percentiles
        const vals = X.map((row) => row[j]).sort((a, b) => a - b);
        const candidateThresholds: number[] = [];
        for (let q = 1; q <= 9; q++) {
          const idx = Math.floor((vals.length * q) / 10);
          candidateThresholds.push(vals[idx]);
        }

        for (const thresh of candidateThresholds) {
          let leftGradSum = 0;
          let leftHessSum = 0;
          let rightGradSum = 0;
          let rightHessSum = 0;

          for (let i = 0; i < numSamples; i++) {
            const g = -residuals[i];
            const h = probs[i] * (1.0 - probs[i]) + 1e-4;

            if (X[i][j] <= thresh) {
              leftGradSum += g;
              leftHessSum += h;
            } else {
              rightGradSum += g;
              rightHessSum += h;
            }
          }

          const lGain = Math.pow(leftGradSum, 2) / (leftHessSum + 1.0);
          const rGain = Math.pow(rightGradSum, 2) / (rightHessSum + 1.0);
          const totalGain = lGain + rGain;

          if (totalGain > bestGain) {
            bestGain = totalGain;
            bestFeat = j;
            bestThreshold = thresh;
            bestLeftVal = (-leftGradSum / (leftHessSum + 1.0)) * this.shrinkage;
            bestRightVal = (-rightGradSum / (rightHessSum + 1.0)) * this.shrinkage;
          }
        }
      }

      this.stumps.push({
        featureIndex: bestFeat,
        threshold: bestThreshold,
        leftValue: bestLeftVal,
        rightValue: bestRightVal,
      });

      for (let i = 0; i < numSamples; i++) {
        const delta = X[i][bestFeat] <= bestThreshold ? bestLeftVal : bestRightVal;
        rawPredictions[i] += delta;
      }
    }

    this.isTrained = true;
  }

  public predict(features: number[]): ModelInferenceResult {
    if (!this.isTrained) {
      throw new Error('Gradient Boosted Trees model is not trained yet.');
    }

    let rawScore = this.initialLogOdds;
    for (const stump of this.stumps) {
      rawScore += features[stump.featureIndex] <= stump.threshold ? stump.leftValue : stump.rightValue;
    }

    const probB = 1.0 / (1.0 + Math.exp(-Math.max(-20, Math.min(20, rawScore))));
    const probA = 1.0 - probB;
    const predictedClass: SyntheticClass = probB >= 0.5 ? 'B' : 'A';
    const confidence = Math.max(probA, probB);

    return {
      modelId: 'gradient_boosted_trees',
      modelName: 'Gradient Boosted Trees',
      predictedClass,
      confidence,
      probA,
      probB,
      margin: Math.abs(probB - 0.5),
    };
  }
}
