import { MLFeatureVector } from '../mlTypes';
import { ML_FEATURE_NAMES } from '../mlFeatureExtractor';

export interface LogisticRegressionWeights {
  weights: Record<keyof MLFeatureVector, number>;
  bias: number;
}

export const FROZEN_LOGISTIC_REGRESSION_WEIGHTS: LogisticRegressionWeights = {
  bias: 0.0528,
  weights: {
    w5: 0.1284,
    w10: -0.0842,
    w20: 0.0415,
    w30: -0.0612,
    w50: 0.0389,
    divergence: -0.0915,
    trans: 0.1142,
    markov2: -0.0321,
    streak: 0.0718,
    lastIsRed: -0.0245,
  },
};

export class LogisticRegressionEngine {
  public weights: Record<keyof MLFeatureVector, number>;
  public bias: number;
  public version: string = '1.0.0-l2-regularized';

  constructor(initialParams: LogisticRegressionWeights = FROZEN_LOGISTIC_REGRESSION_WEIGHTS) {
    this.bias = initialParams.bias;
    this.weights = { ...initialParams.weights };
  }

  /**
   * Trains Logistic Regression using gradient descent with L2 regularization.
   * Strictly on training observations.
   */
  public train(
    dataset: { features: MLFeatureVector; actualColor: 'RED' | 'BLACK' | 'ZERO' }[],
    l2Lambda: number = 0.05,
    learningRate: number = 0.05,
    epochs: number = 200
  ): void {
    const validData = dataset.filter((r) => r.actualColor === 'RED' || r.actualColor === 'BLACK');
    if (validData.length === 0) return;

    // Initialize weights to 0
    this.bias = 0;
    for (const k of ML_FEATURE_NAMES) {
      this.weights[k] = 0;
    }

    for (let ep = 0; ep < epochs; ep++) {
      for (const row of validData) {
        const y = row.actualColor === 'RED' ? 1.0 : 0.0;
        let logit = this.bias;
        for (const k of ML_FEATURE_NAMES) {
          logit += this.weights[k] * row.features[k];
        }
        const p = 1.0 / (1.0 + Math.exp(-logit));
        const err = p - y;

        this.bias -= learningRate * err;
        for (const k of ML_FEATURE_NAMES) {
          this.weights[k] -= learningRate * (err * row.features[k] + l2Lambda * this.weights[k]);
        }
      }
    }
  }

  /**
   * Predicts probability of RED for a given feature vector.
   * strictly returns a probability in (0, 1).
   */
  public predictProbabilityRed(features: MLFeatureVector): number {
    let logit = this.bias;
    for (const k of ML_FEATURE_NAMES) {
      logit += (this.weights[k] || 0) * (features[k] || 0);
    }
    const p = 1.0 / (1.0 + Math.exp(-logit));
    return Number(Math.max(1e-4, Math.min(1.0 - 1e-4, p)).toFixed(4));
  }

  /**
   * Produces complete prediction output for a feature vector.
   */
  public evaluate(
    features: MLFeatureVector,
    marginThreshold: number = 0.02
  ): {
    pRed: number;
    pBlack: number;
    predictedClass: 'RED' | 'BLACK' | 'NO_SIGNAL';
    confidence: number;
    uncertainty: number;
    margin: number;
  } {
    const pRed = this.predictProbabilityRed(features);
    const pBlack = Number((1.0 - pRed).toFixed(4));
    const margin = Number(Math.abs(pRed - 0.5).toFixed(4));

    let predictedClass: 'RED' | 'BLACK' | 'NO_SIGNAL' = 'NO_SIGNAL';
    if (margin >= marginThreshold) {
      predictedClass = pRed > 0.5 ? 'RED' : 'BLACK';
    }

    const confidence = Number((margin * 2).toFixed(4));
    const uncertainty = Number((1.0 - confidence).toFixed(4));

    return {
      pRed,
      pBlack,
      predictedClass,
      confidence,
      uncertainty,
      margin,
    };
  }
}
