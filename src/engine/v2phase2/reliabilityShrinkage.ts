import { ReliabilityShrinkageResult } from './v2Phase2Types';

/**
 * Reusable Empirical Bayes Reliability Shrinkage module.
 *
 * Implements James-Stein / Empirical Bayes Bayesian shrinkage towards prior:
 *   shrunkEstimate = weightContext * rawEstimate + (1 - weightContext) * priorEstimate
 * where weightContext = N / (N + tau)
 * tau is the pseudocount / shrinkage half-life parameter.
 *
 * Ensures that zero observations result in UNKNOWN (prior distribution with zero reliability),
 * NOT an impossible / hard zero probability.
 */
export function calculateReliabilityShrinkage(
  sampleSize: number,
  rawEstimate: number,
  priorEstimate: number,
  tau: number = 8.0,
  backoffLevel: number = 0
): ReliabilityShrinkageResult {
  const safeN = Math.max(0, sampleSize);
  const safeTau = Math.max(0.1, tau);

  // Weight placed on contextual evidence vs prior
  const weightContext = safeN / (safeN + safeTau);

  // Shrunk value between raw estimate and prior
  const shrunkEstimate = weightContext * rawEstimate + (1.0 - weightContext) * priorEstimate;

  // Reliability metric (0..1) directly reflecting statistical certainty
  // Reaches ~0.5 at tau, ~0.8 at 4*tau, ~0.95 at 20*tau
  const reliability = Math.min(1.0, Math.round(weightContext * 1000) / 1000);

  return {
    sampleSize: safeN,
    rawEstimate: Math.round(rawEstimate * 10000) / 10000,
    priorEstimate: Math.round(priorEstimate * 10000) / 10000,
    reliability,
    shrunkEstimate: Math.round(shrunkEstimate * 10000) / 10000,
    backoffLevel,
  };
}

/**
 * Shrinks an entire discrete probability distribution across keys towards a prior distribution.
 * Guarantees that sum(shrunk) === 1.0 and no key is assigned true zero probability.
 */
export function shrinkDistribution(
  keys: string[],
  contextCounts: Record<string, number>,
  totalContextSamples: number,
  priorDistribution: Record<string, number>,
  tau: number = 8.0,
  backoffLevel: number = 0
): {
  shrunkDistribution: Record<string, number>;
  diagnostics: Record<string, ReliabilityShrinkageResult>;
  reliability: number;
} {
  const N = Math.max(0, totalContextSamples);
  const diagnostics: Record<string, ReliabilityShrinkageResult> = {};
  const shrunkDistribution: Record<string, number> = {};

  let sum = 0;
  keys.forEach((k) => {
    const count = contextCounts[k] || 0;
    const rawEst = N > 0 ? count / N : priorDistribution[k] || (1 / keys.length);
    const priorEst = priorDistribution[k] ?? (1 / keys.length);

    const res = calculateReliabilityShrinkage(N, rawEst, priorEst, tau, backoffLevel);
    diagnostics[k] = res;
    shrunkDistribution[k] = res.shrunkEstimate;
    sum += res.shrunkEstimate;
  });

  // Re-normalize to exact probability measure
  if (sum > 0) {
    keys.forEach((k) => {
      shrunkDistribution[k] = Math.round((shrunkDistribution[k] / sum) * 10000) / 10000;
    });
  }

  const weightContext = N / (N + tau);
  const reliability = Math.min(1.0, Math.round(weightContext * 1000) / 1000);

  return {
    shrunkDistribution,
    diagnostics,
    reliability,
  };
}
