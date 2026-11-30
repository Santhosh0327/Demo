import { MLFeatureVector } from '../mlTypes';
import { ML_FEATURE_NAMES } from '../mlFeatureExtractor';

export interface GaussianClassParams {
  mean: number;
  variance: number;
}

export interface GaussianNaiveBayesParams {
  priors: { RED: number; BLACK: number };
  params: {
    RED: Record<keyof MLFeatureVector, GaussianClassParams>;
    BLACK: Record<keyof MLFeatureVector, GaussianClassParams>;
  };
}

export const FROZEN_GAUSSIAN_NB_PARAMS: GaussianNaiveBayesParams = {
  priors: { RED: 0.512, BLACK: 0.488 },
  params: {
    RED: {
      w5: { mean: 0.012, variance: 0.042 },
      w10: { mean: 0.008, variance: 0.028 },
      w20: { mean: 0.005, variance: 0.019 },
      w30: { mean: 0.004, variance: 0.014 },
      w50: { mean: 0.003, variance: 0.009 },
      divergence: { mean: 0.005, variance: 0.021 },
      trans: { mean: 0.015, variance: 0.008 },
      markov2: { mean: 0.010, variance: 0.007 },
      streak: { mean: 0.045, variance: 0.035 },
      lastIsRed: { mean: 0.520, variance: 0.249 },
    },
    BLACK: {
      w5: { mean: -0.014, variance: 0.044 },
      w10: { mean: -0.009, variance: 0.029 },
      w20: { mean: -0.006, variance: 0.020 },
      w30: { mean: -0.005, variance: 0.015 },
      w50: { mean: -0.004, variance: 0.010 },
      divergence: { mean: -0.005, variance: 0.022 },
      trans: { mean: -0.012, variance: 0.008 },
      markov2: { mean: -0.008, variance: 0.007 },
      streak: { mean: -0.042, variance: 0.036 },
      lastIsRed: { mean: 0.478, variance: 0.249 },
    },
  },
};

export class GaussianNaiveBayesEngine {
  public priors: { RED: number; BLACK: number };
  public params: GaussianNaiveBayesParams['params'];
  public version: string = '1.0.0-gaussian-nb';

  constructor(initialParams: GaussianNaiveBayesParams = FROZEN_GAUSSIAN_NB_PARAMS) {
    this.priors = { ...initialParams.priors };
    this.params = {
      RED: { ...initialParams.params.RED },
      BLACK: { ...initialParams.params.BLACK },
    };
  }

  /**
   * Trains Gaussian Naive Bayes on training observations.
   */
  public train(
    dataset: { features: MLFeatureVector; actualColor: 'RED' | 'BLACK' | 'ZERO' }[]
  ): void {
    const validData = dataset.filter((r) => r.actualColor === 'RED' || r.actualColor === 'BLACK');
    if (validData.length === 0) return;

    const counts = { RED: 0, BLACK: 0 };
    const stats = {
      RED: {} as Record<keyof MLFeatureVector, { sum: number; sumSq: number; n: number }>,
      BLACK: {} as Record<keyof MLFeatureVector, { sum: number; sumSq: number; n: number }>,
    };

    for (const k of ML_FEATURE_NAMES) {
      stats.RED[k] = { sum: 0, sumSq: 0, n: 0 };
      stats.BLACK[k] = { sum: 0, sumSq: 0, n: 0 };
    }

    for (const row of validData) {
      const c = row.actualColor as 'RED' | 'BLACK';
      counts[c]++;
      for (const k of ML_FEATURE_NAMES) {
        const v = row.features[k] || 0;
        stats[c][k].sum += v;
        stats[c][k].sumSq += v * v;
        stats[c][k].n++;
      }
    }

    const total = counts.RED + counts.BLACK;
    this.priors.RED = counts.RED / total;
    this.priors.BLACK = counts.BLACK / total;

    for (const c of ['RED', 'BLACK'] as const) {
      for (const k of ML_FEATURE_NAMES) {
        const n = stats[c][k].n;
        const mean = n > 0 ? stats[c][k].sum / n : 0;
        const variance = n > 1 ? Math.max(0.001, stats[c][k].sumSq / n - mean * mean) : 0.01;
        this.params[c][k] = {
          mean: Number(mean.toFixed(5)),
          variance: Number(variance.toFixed(5)),
        };
      }
    }
  }

  private gaussianLogLikelihood(x: number, mean: number, variance: number): number {
    const safeVar = Math.max(1e-4, variance);
    return -0.5 * Math.log(2 * Math.PI * safeVar) - Math.pow(x - mean, 2) / (2 * safeVar);
  }

  /**
   * Predicts probability of RED for a given feature vector.
   */
  public predictProbabilityRed(features: MLFeatureVector): number {
    let logLikRed = Math.log(Math.max(1e-4, this.priors.RED));
    let logLikBlack = Math.log(Math.max(1e-4, this.priors.BLACK));

    for (const k of ML_FEATURE_NAMES) {
      const x = features[k] || 0;
      logLikRed += this.gaussianLogLikelihood(x, this.params.RED[k].mean, this.params.RED[k].variance);
      logLikBlack += this.gaussianLogLikelihood(x, this.params.BLACK[k].mean, this.params.BLACK[k].variance);
    }

    const maxLog = Math.max(logLikRed, logLikBlack);
    const expRed = Math.exp(logLikRed - maxLog);
    const expBlack = Math.exp(logLikBlack - maxLog);
    const p = expRed / (expRed + expBlack);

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
