import {
  SyntheticClass,
  SyntheticRawObservation,
  SyntheticSample,
  NormalizationParams,
  DatasetPartitions,
} from './types';

export const FEATURE_NAMES = [
  'Lag 1 (t-1)',
  'Lag 2 (t-2)',
  'Lag 3 (t-3)',
  'Rolling Mean 5',
  'Rolling Mean 15',
  'Momentum (5-15)',
  'Streak Direction',
  'Alternation Rate',
  'Sensor Telemetry',
  'Cyclical Phase',
];

/**
 * Deterministic pseudo-random number generator (Linear Congruential Generator).
 */
export class SyntheticPRNG {
  private state: number;

  constructor(seed = 123456789) {
    this.state = Math.abs(seed) % 4294967296 || 1;
  }

  public next(): number {
    this.state = (this.state * 1664525 + 1013904223) % 4294967296;
    return this.state / 4294967296;
  }

  public nextGaussian(): number {
    const u1 = Math.max(1e-12, this.next());
    const u2 = this.next();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }
}

/**
 * Generates an isolated synthetic sequential dataset with learnable patterns.
 * Non-gambling domain: abstract binary system telemetry (Class A vs Class B).
 */
export function generateSyntheticSignalSequence(
  length = 600,
  seed = 42
): SyntheticRawObservation[] {
  const prng = new SyntheticPRNG(seed);
  const sequence: SyntheticRawObservation[] = [];

  let z = 0;
  let zPrev = 0;
  let regime: 1 | -1 = 1;

  for (let t = 0; t < length; t++) {
    // Regime switches every ~45 observations
    if (t > 0 && t % 45 === 0) {
      regime = prng.next() > 0.5 ? 1 : -1;
    }

    // Second-order autoregressive process driven by regime bias and Gaussian noise
    const noise = prng.nextGaussian() * 0.35;
    const zNext = 0.52 * z - 0.24 * zPrev + regime * 0.44 + noise;
    zPrev = z;
    z = zNext;

    // Latent Bernoulli probability of Class B (1) vs Class A (0)
    const probB = 1.0 / (1.0 + Math.exp(-2.4 * z));
    const isB = prng.next() < probB;
    const classLabel: SyntheticClass = isB ? 'B' : 'A';
    const binaryTarget: 0 | 1 = isB ? 1 : 0;

    sequence.push({
      t,
      classLabel,
      binaryTarget,
      continuousSignal: z,
    });
  }

  return sequence;
}

/**
 * Extracts 10 strictly causal features for target observation at index t.
 * Uses strictly prior observations [0 ... t-1].
 * ZERO FUTURE-DATA LEAKAGE.
 */
export function extractCausalFeatures(
  rawSequence: SyntheticRawObservation[],
  t: number,
  prng?: SyntheticPRNG
): number[] {
  if (t < 15) {
    throw new Error(`Warmup requirement not met: t=${t} is less than required 15 prior observations.`);
  }

  const prior = rawSequence.slice(0, t);
  const priorY = prior.map((p) => (p.binaryTarget === 1 ? 1 : -1));

  // Lag features
  const lag1 = priorY[priorY.length - 1];
  const lag2 = priorY[priorY.length - 2];
  const lag3 = priorY[priorY.length - 3];

  // Moving averages
  const last5 = priorY.slice(-5);
  const rollingMean5 = last5.reduce((a, b) => a + b, 0) / 5;

  const last15 = priorY.slice(-15);
  const rollingMean15 = last15.reduce((a, b) => a + b, 0) / 15;

  // Momentum differential
  const momentumDiff = rollingMean5 - rollingMean15;

  // Consecutive streak length and direction
  let streak = 1;
  const lastVal = priorY[priorY.length - 1];
  for (let k = priorY.length - 2; k >= 0; k--) {
    if (priorY[k] === lastVal) streak++;
    else break;
  }
  const streakNorm = (Math.min(streak, 6) * lastVal) / 6.0;

  // Alternation frequency over last 8 steps
  let flips = 0;
  const last8 = priorY.slice(-8);
  for (let k = 1; k < last8.length; k++) {
    if (last8[k] !== last8[k - 1]) flips++;
  }
  const alternationRate = flips / (last8.length - 1);

  // Sensor telemetry measurement (lagged signal + small sensor noise)
  const noiseVal = prng ? prng.nextGaussian() * 0.15 : 0;
  const sensorTelemetry = prior[prior.length - 1].continuousSignal + noiseVal;

  // Cyclical phase proxy (harmonic wave)
  const cyclicalPhase = Math.sin((2 * Math.PI * t) / 32);

  return [
    lag1,
    lag2,
    lag3,
    rollingMean5,
    rollingMean15,
    momentumDiff,
    streakNorm,
    alternationRate,
    sensorTelemetry,
    cyclicalPhase,
  ];
}

/**
 * Builds the complete dataset partitions with strict sequential splits:
 * 60% Train, 20% Validation, 20% Test.
 * Normalization parameters (z-score) are fitted ONLY on Train partition.
 */
export function buildDatasetPartitions(
  rawSequence: SyntheticRawObservation[],
  warmupCount = 20
): DatasetPartitions {
  const prng = new SyntheticPRNG(987654321);
  const totalCount = rawSequence.length;
  const eligibleObservations: { t: number; rawFeatures: number[]; target: 0 | 1; classLabel: SyntheticClass }[] = [];

  for (let t = warmupCount; t < totalCount; t++) {
    const rawFeatures = extractCausalFeatures(rawSequence, t, prng);
    eligibleObservations.push({
      t,
      rawFeatures,
      target: rawSequence[t].binaryTarget,
      classLabel: rawSequence[t].classLabel,
    });
  }

  const eligibleCount = eligibleObservations.length;
  const trainCount = Math.floor(eligibleCount * 0.6);
  const valCount = Math.floor(eligibleCount * 0.2);

  const rawTrain = eligibleObservations.slice(0, trainCount);
  const rawVal = eligibleObservations.slice(trainCount, trainCount + valCount);
  const rawTest = eligibleObservations.slice(trainCount + valCount);

  // Fit normalization statistics ONLY on the Train partition
  const numFeatures = rawTrain[0].rawFeatures.length;
  const means = new Array<number>(numFeatures).fill(0);
  const stds = new Array<number>(numFeatures).fill(0);

  for (const s of rawTrain) {
    for (let j = 0; j < numFeatures; j++) {
      means[j] += s.rawFeatures[j];
    }
  }
  for (let j = 0; j < numFeatures; j++) {
    means[j] /= rawTrain.length;
  }

  for (const s of rawTrain) {
    for (let j = 0; j < numFeatures; j++) {
      stds[j] += Math.pow(s.rawFeatures[j] - means[j], 2);
    }
  }
  for (let j = 0; j < numFeatures; j++) {
    stds[j] = Math.sqrt(stds[j] / rawTrain.length) || 1.0;
  }

  const normalization: NormalizationParams = {
    means,
    stds,
    fittedOnCount: rawTrain.length,
  };

  const normalizeVector = (raw: number[]) =>
    raw.map((val, idx) => (val - normalization.means[idx]) / normalization.stds[idx]);

  const trainSamples: SyntheticSample[] = rawTrain.map((s) => ({
    t: s.t,
    rawFeatures: s.rawFeatures,
    normalizedFeatures: normalizeVector(s.rawFeatures),
    target: s.target,
    classLabel: s.classLabel,
  }));

  const valSamples: SyntheticSample[] = rawVal.map((s) => ({
    t: s.t,
    rawFeatures: s.rawFeatures,
    normalizedFeatures: normalizeVector(s.rawFeatures),
    target: s.target,
    classLabel: s.classLabel,
  }));

  const testSamples: SyntheticSample[] = rawTest.map((s) => ({
    t: s.t,
    rawFeatures: s.rawFeatures,
    normalizedFeatures: normalizeVector(s.rawFeatures),
    target: s.target,
    classLabel: s.classLabel,
  }));

  return {
    totalCount,
    warmupCount,
    trainSamples,
    valSamples,
    testSamples,
    normalization,
  };
}
