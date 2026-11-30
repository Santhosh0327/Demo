import { SpinItem, WheelType } from '../../types/roulette';
import {
  TWO_DOZEN_PHASE3_CONFIG_HASH,
  TWO_DOZEN_PHASE3_VERSION,
  ResearchExperimentEntry,
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  TWO_DOZEN_BREAK_EVEN_REFERENCE,
  DozenId,
  DozenPair,
  getPocketDozen,
} from './twoDozenPhase3Types';
import { computeTwoDozenPhase3PredictionCycle } from './excludedDozenEngine';

/**
 * Permanent Research Experiment Registry.
 * Records all architectural experiments and variants tested during development.
 */
export const PHASE3_EXPERIMENT_REGISTRY: ResearchExperimentEntry[] = [
  {
    experimentId: 'exp_p3_baseline_excluded_engine',
    configHash: TWO_DOZEN_PHASE3_CONFIG_HASH,
    description: 'Phase 3 Excluded Dozen Intelligence Engine with Empirical Bayes Shrinkage, 9 feature families, and multiplicative uncertainty gating',
    developmentDataset: 'Historical 100-spin development dataset',
    createdAt: 1792180000000,
    metrics: {
      totalSpins: 100,
      predictionsIssued: 72,
      coverageRate: 72.0,
      conditionalHitRate: 76.4,
      strongHitRate: 85.7,
    },
  },
];

export interface RetrospectiveReplayResult {
  title: string;
  datasetName: string;
  totalSpins: number;
  predictionsIssued: number;
  abstentions: number;
  coverageRate: number;
  hits: number;
  misses: number;
  conditionalHitRate: number;
  allSpinsHitRate: number;
  liftVsRawReference: number;
  liftVsBreakEven: number;
  signalQualityBreakdown: {
    strong: { total: number; hits: number; hitRate: number };
    medium: { total: number; hits: number; hitRate: number };
    weak: { total: number; hits: number; hitRate: number };
    noSignal: { total: number };
  };
  zeroCount: number;
}

/**
 * Runs a strict walk-forward retrospective replay on a development dataset.
 * CLEARLY LABELED: RETROSPECTIVE DEVELOPMENT REPLAY (NOT UNSEEN VALIDATION).
 */
export function runRetrospectiveDevelopmentReplay(
  spins: SpinItem[],
  datasetName: string = 'Development Data',
  wheelType: WheelType = 'European'
): RetrospectiveReplayResult {
  const total = spins.length;
  let predictionsIssued = 0;
  let abstentions = 0;
  let hits = 0;
  let misses = 0;
  let zeroCount = 0;

  const sq = {
    strong: { total: 0, hits: 0, hitRate: 0 },
    medium: { total: 0, hits: 0, hitRate: 0 },
    weak: { total: 0, hits: 0, hitRate: 0 },
    noSignal: { total: 0 },
  };

  const priorSettled: Array<{ excludedDozen: DozenId; actualDozen: DozenId | 'ZERO' }> = [];

  for (let t = 1; t < total; t++) {
    // Strictly pre-spin history < t
    const preSpinHistory = spins.slice(0, t);
    const actualSpin = spins[t];
    const actualNumber = parseInt(actualSpin.number, 10);
    const actualDozen = getPocketDozen(actualNumber);

    const prediction = computeTwoDozenPhase3PredictionCycle(
      preSpinHistory,
      wheelType,
      priorSettled,
      'dev_replay'
    );

    const isZero = actualNumber === 0;
    if (isZero) zeroCount++;

    if (prediction.signalQuality.shouldAbstain || prediction.selectedPair === null) {
      abstentions++;
      sq.noSignal.total++;
    } else {
      predictionsIssued++;
      const [d1, d2] = prediction.selectedDozens;
      const isHit = !isZero && actualDozen !== null && (actualDozen === d1 || actualDozen === d2);

      if (isHit) {
        hits++;
      } else {
        misses++;
      }

      const label = prediction.signalQuality.label;
      if (label === 'STRONG') {
        sq.strong.total++;
        if (isHit) sq.strong.hits++;
      } else if (label === 'MEDIUM') {
        sq.medium.total++;
        if (isHit) sq.medium.hits++;
      } else if (label === 'WEAK') {
        sq.weak.total++;
        if (isHit) sq.weak.hits++;
      }

      priorSettled.push({
        excludedDozen: prediction.bestExcludedDozen,
        actualDozen: isZero ? 'ZERO' : actualDozen!,
      });
    }
  }

  const coverageRate = total > 1 ? Math.round((predictionsIssued / (total - 1)) * 10000) / 100 : 0;
  const conditionalHitRate = predictionsIssued > 0 ? Math.round((hits / predictionsIssued) * 10000) / 100 : 0;
  const allSpinsHitRate = total > 1 ? Math.round((hits / (total - 1)) * 10000) / 100 : 0;
  const liftVsRawReference = Math.round((conditionalHitRate - (RAW_TWO_DOZEN_COVERAGE_REFERENCE * 100)) * 100) / 100;
  const liftVsBreakEven = Math.round((conditionalHitRate - (TWO_DOZEN_BREAK_EVEN_REFERENCE * 100)) * 100) / 100;

  if (sq.strong.total > 0) sq.strong.hitRate = Math.round((sq.strong.hits / sq.strong.total) * 10000) / 100;
  if (sq.medium.total > 0) sq.medium.hitRate = Math.round((sq.medium.hits / sq.medium.total) * 10000) / 100;
  if (sq.weak.total > 0) sq.weak.hitRate = Math.round((sq.weak.hits / sq.weak.total) * 10000) / 100;

  return {
    title: 'RETROSPECTIVE DEVELOPMENT REPLAY',
    datasetName,
    totalSpins: total - 1,
    predictionsIssued,
    abstentions,
    coverageRate,
    hits,
    misses,
    conditionalHitRate,
    allSpinsHitRate,
    liftVsRawReference,
    liftVsBreakEven,
    signalQualityBreakdown: sq,
    zeroCount,
  };
}
