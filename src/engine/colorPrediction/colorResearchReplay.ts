import { SpinItem } from '../../types/roulette';
import { computeColorPredictionCycle } from './colorPredictionEngine';
import {
  COLOR_PHASE1_CONFIG_HASH,
  COLOR_PHASE1_VERSION,
  ColorPreSpinSnapshot,
  ColorSettlementRecord,
  getPocketColor,
  RAW_COLOR_REFERENCE,
  RouletteColor,
} from './colorTypes';
import { calculateWilsonConfidenceInterval } from './colorUtils';

export interface ColorReplayResult {
  experimentId: string;
  engineVersion: string;
  configHash: string;
  datasetName: string;
  label: 'RETROSPECTIVE DEVELOPMENT REPLAY';
  totalSpins: number;
  warmupSpins: number;
  evaluatedSpins: number;
  predictionsIssued: number;
  noSignalCount: number;
  coverageRate: number;
  hits: number;
  misses: number;
  hitRate: number;
  rawReference: number;
  liftPp: number;
  wilsonCi95: [number, number];
  redHitRate: number;
  blackHitRate: number;
  zeroCount: number;
  strongHitRate: number;
  mediumHitRate: number;
  weakHitRate: number;
  records: ColorSettlementRecord[];
  createdAt: number;
}

export interface ColorExperimentEntry {
  experimentId: string;
  engineVersion: string;
  configHash: string;
  description: string;
  developmentDataset: string;
  createdAt: number;
  metrics: {
    totalSpins: number;
    predictionsIssued: number;
    coverageRate: number;
    hits: number;
    misses: number;
    hitRate: number;
    liftPp: number;
  };
}

const EXPERIMENT_REGISTRY_STORAGE_KEY = 'color_phase1_experiment_registry';

/**
 * Executes a walk-forward retrospective development replay on historical spins.
 * At each spin T >= warmupCount, the engine sees ONLY spins < T, freezes prediction,
 * then reveals actual outcome T for settlement.
 */
export function runColorDevelopmentReplay(
  spins: SpinItem[],
  warmupCount: number = 20,
  datasetName: string = 'development_replay_set'
): ColorReplayResult {
  const n = spins.length;
  const warmup = Math.min(n, warmupCount);
  const records: ColorSettlementRecord[] = [];

  let predictionsIssued = 0;
  let noSignalCount = 0;
  let hits = 0;
  let misses = 0;

  let redTotal = 0, redHits = 0;
  let blackTotal = 0, blackHits = 0;
  let zeroCount = 0;

  let strongTotal = 0, strongHits = 0;
  let mediumTotal = 0, mediumHits = 0;
  let weakTotal = 0, weakHits = 0;

  for (let t = warmup; t < n; t++) {
    const historyBeforeSpin = spins.slice(0, t);
    const actualSpin = spins[t];
    const actualNumber = parseInt(actualSpin.number, 10);
    const actualColor = getPocketColor(actualNumber);

    if (actualColor === 'ZERO') zeroCount++;

    const validationSpinNumber = records.length + 1;
    const preSpinSnapshot: ColorPreSpinSnapshot = computeColorPredictionCycle(
      historyBeforeSpin,
      'replay_val_run',
      validationSpinNumber,
      records
    );

    const predicted = preSpinSnapshot.predictedColor;
    const signalLabel = preSpinSnapshot.signalQuality.label;

    let isHit = false;
    let isMiss = false;
    let isNotBet = false;
    let lossCausedByZero = false;

    if (predicted === 'NO_SIGNAL') {
      isNotBet = true;
      noSignalCount++;
    } else {
      predictionsIssued++;
      if (predicted === 'RED') {
        redTotal++;
        if (actualColor === 'RED') {
          isHit = true;
          redHits++;
        } else {
          isMiss = true;
          if (actualColor === 'ZERO') lossCausedByZero = true;
        }
      } else if (predicted === 'BLACK') {
        blackTotal++;
        if (actualColor === 'BLACK') {
          isHit = true;
          blackHits++;
        } else {
          isMiss = true;
          if (actualColor === 'ZERO') lossCausedByZero = true;
        }
      }

      if (signalLabel === 'STRONG') {
        strongTotal++;
        if (isHit) strongHits++;
      } else if (signalLabel === 'MEDIUM') {
        mediumTotal++;
        if (isHit) mediumHits++;
      } else if (signalLabel === 'WEAK') {
        weakTotal++;
        if (isHit) weakHits++;
      }

      if (isHit) hits++;
      else if (isMiss) misses++;
    }

    const record: ColorSettlementRecord = {
      validationRunId: 'replay_val_run',
      validationSpinNumber,
      spinIndex: t + 1,
      historyHash: preSpinSnapshot.historyHash,
      configHash: COLOR_PHASE1_CONFIG_HASH,
      preSpinSnapshot,
      actualNumber,
      actualColor,
      isHit,
      isMiss,
      isNotBet,
      isActionable: preSpinSnapshot.signalQuality.isActionable,
      lossCausedByZero,
      settledAt: Date.now(),
    };

    records.push(record);
  }

  const evaluatedSpins = records.length;
  const coverageRate = evaluatedSpins > 0 ? (predictionsIssued / evaluatedSpins) * 100 : 0;
  const hitRate = predictionsIssued > 0 ? (hits / predictionsIssued) * 100 : 0;
  const rawReference = RAW_COLOR_REFERENCE * 100;
  const liftPp = hitRate - rawReference;
  const wilsonCi95 = calculateWilsonConfidenceInterval(hits, predictionsIssued);

  const experimentId = `exp_color_${Date.now()}`;

  const result: ColorReplayResult = {
    experimentId,
    engineVersion: COLOR_PHASE1_VERSION,
    configHash: COLOR_PHASE1_CONFIG_HASH,
    datasetName,
    label: 'RETROSPECTIVE DEVELOPMENT REPLAY',
    totalSpins: n,
    warmupSpins: warmup,
    evaluatedSpins,
    predictionsIssued,
    noSignalCount,
    coverageRate,
    hits,
    misses,
    hitRate,
    rawReference,
    liftPp,
    wilsonCi95,
    redHitRate: redTotal > 0 ? (redHits / redTotal) * 100 : 0,
    blackHitRate: blackTotal > 0 ? (blackHits / blackTotal) * 100 : 0,
    zeroCount,
    strongHitRate: strongTotal > 0 ? (strongHits / strongTotal) * 100 : 0,
    mediumHitRate: mediumTotal > 0 ? (mediumHits / mediumTotal) * 100 : 0,
    weakHitRate: weakTotal > 0 ? (weakHits / weakTotal) * 100 : 0,
    records,
    createdAt: Date.now(),
  };

  // Register experiment in experiment registry
  registerColorExperiment({
    experimentId,
    engineVersion: COLOR_PHASE1_VERSION,
    configHash: COLOR_PHASE1_CONFIG_HASH,
    description: `Walk-forward replay on ${datasetName} (${evaluatedSpins} spins evaluated, warmup ${warmup})`,
    developmentDataset: datasetName,
    createdAt: Date.now(),
    metrics: {
      totalSpins: n,
      predictionsIssued,
      coverageRate,
      hits,
      misses,
      hitRate,
      liftPp,
    },
  });

  return result;
}

/**
 * Registers an experiment in the persistent registry without cherry-picking.
 */
export function registerColorExperiment(entry: ColorExperimentEntry): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const existingStr = localStorage.getItem(EXPERIMENT_REGISTRY_STORAGE_KEY);
      const registry: ColorExperimentEntry[] = existingStr ? JSON.parse(existingStr) : [];
      registry.push(entry);
      localStorage.setItem(EXPERIMENT_REGISTRY_STORAGE_KEY, JSON.stringify(registry));
    }
  } catch (err) {
    console.error('Failed to register color experiment:', err);
  }
}

export function getColorExperimentRegistry(): ColorExperimentEntry[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const existingStr = localStorage.getItem(EXPERIMENT_REGISTRY_STORAGE_KEY);
      if (existingStr) return JSON.parse(existingStr) as ColorExperimentEntry[];
    }
  } catch (err) {
    console.error('Failed to get color experiment registry:', err);
  }
  return [];
}
