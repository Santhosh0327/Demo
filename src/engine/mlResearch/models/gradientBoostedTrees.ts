import { MLFeatureVector } from '../mlTypes';
import { ML_FEATURE_NAMES } from '../mlFeatureExtractor';

export interface DecisionStump {
  featureKey: keyof MLFeatureVector;
  splitThreshold: number;
  leftVal: number;
  rightVal: number;
}

export const FROZEN_GBM_STUMPS: DecisionStump[] = [
  { featureKey: 'trans', splitThreshold: 0.02, leftVal: -0.065, rightVal: 0.082 },
  { featureKey: 'w10', splitThreshold: -0.05, leftVal: 0.054, rightVal: -0.048 },
  { featureKey: 'divergence', splitThreshold: 0.01, leftVal: -0.042, rightVal: 0.051 },
  { featureKey: 'streak', splitThreshold: 0.1, leftVal: -0.038, rightVal: 0.045 },
  { featureKey: 'markov2', splitThreshold: -0.01, leftVal: 0.035, rightVal: -0.041 },
  { featureKey: 'w5', splitThreshold: 0.03, leftVal: -0.032, rightVal: 0.039 },
  { featureKey: 'trans', splitThreshold: -0.02, leftVal: -0.045, rightVal: 0.028 },
  { featureKey: 'w50', splitThreshold: 0.01, leftVal: 0.025, rightVal: -0.031 },
  { featureKey: 'divergence', splitThreshold: -0.04, leftVal: 0.030, rightVal: -0.026 },
  { featureKey: 'streak', splitThreshold: -0.1, leftVal: -0.035, rightVal: 0.022 },
];

export class GradientBoostedTreesEngine {
  public stumps: DecisionStump[];
  public version: string = '1.0.0-gbm-10stumps';

  constructor(initialStumps: DecisionStump[] = FROZEN_GBM_STUMPS) {
    this.stumps = [...initialStumps];
  }

  /**
   * Trains Gradient Boosted Stumps sequentially on binary outcomes.
   */
  public train(
    dataset: { features: MLFeatureVector; actualColor: 'RED' | 'BLACK' | 'ZERO' }[],
    numStumps: number = 10,
    learningRate: number = 0.1
  ): void {
    const validData = dataset.filter((r) => r.actualColor === 'RED' || r.actualColor === 'BLACK');
    const n = validData.length;
    if (n < 10) return;

    const y = validData.map((r) => (r.actualColor === 'RED' ? 1.0 : 0.0));
    const f = new Array(n).fill(0.0);
    this.stumps = [];

    for (let s = 0; s < numStumps; s++) {
      // Calculate pseudo-residuals: r_i = y_i - p_i
      const p = f.map((val) => 1.0 / (1.0 + Math.exp(-val)));
      const residuals = y.map((target, idx) => target - p[idx]);

      let bestKey: keyof MLFeatureVector = ML_FEATURE_NAMES[0];
      let bestSplit = 0.0;
      let bestGain = -Infinity;
      let bestLeftVal = 0.0;
      let bestRightVal = 0.0;

      for (const k of ML_FEATURE_NAMES) {
        const vals = validData.map((row) => row.features[k] || 0);
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);

        for (let step = 1; step <= 5; step++) {
          const threshold = minV + (maxV - minV) * (step / 6);
          let leftSum = 0;
          let leftHessian = 0;
          let leftCount = 0;
          let rightSum = 0;
          let rightHessian = 0;
          let rightCount = 0;

          for (let i = 0; i < n; i++) {
            const h = p[i] * (1.0 - p[i]);
            if (vals[i] <= threshold) {
              leftSum += residuals[i];
              leftHessian += h;
              leftCount++;
            } else {
              rightSum += residuals[i];
              rightHessian += h;
              rightCount++;
            }
          }

          if (leftCount > 5 && rightCount > 5) {
            const gain = (leftSum * leftSum) / leftCount + (rightSum * rightSum) / rightCount;
            if (gain > bestGain) {
              bestGain = gain;
              bestKey = k;
              bestSplit = threshold;
              bestLeftVal = leftSum / Math.max(leftHessian, 1e-4);
              bestRightVal = rightSum / Math.max(rightHessian, 1e-4);
            }
          }
        }
      }

      const scaledLeft = Number((bestLeftVal * learningRate).toFixed(4));
      const scaledRight = Number((bestRightVal * learningRate).toFixed(4));

      this.stumps.push({
        featureKey: bestKey,
        splitThreshold: Number(bestSplit.toFixed(4)),
        leftVal: scaledLeft,
        rightVal: scaledRight,
      });

      for (let i = 0; i < n; i++) {
        f[i] += (validData[i].features[bestKey] || 0) <= bestSplit ? scaledLeft : scaledRight;
      }
    }
  }

  /**
   * Predicts probability of RED by summing stump leaves through sigmoid.
   */
  public predictProbabilityRed(features: MLFeatureVector): number {
    let logit = 0.0;
    for (const st of this.stumps) {
      const val = features[st.featureKey] || 0;
      logit += val <= st.splitThreshold ? st.leftVal : st.rightVal;
    }
    const p = 1.0 / (1.0 + Math.exp(-logit));
    return Number(Math.max(1e-4, Math.min(1.0 - 1e-4, p)).toFixed(4));
  }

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
