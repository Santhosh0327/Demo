import Dexie, { Table } from 'dexie';
import {
  CandidatePrediction,
  CandidateSnapshotRecord,
  CanonicalPredictionCycle,
  ConsolidatedEvaluationRecord,
  RouletteSession,
  SpinItem,
  ValidationRun,
} from '../types/roulette';
import { TheoryEvaluationRecord, TheorySnapshotRecord } from '../types/theoryPerformance';
import {
  ColorP2EvaluationRecord,
  ColorP2PredictionCycle,
  ColorP2ValidationRun,
} from '../engine/colorPhase2';
import {
  ColorP3EvaluationRecord,
  ColorP3PredictionCycle,
  ColorP3ValidationRun,
} from '../engine/colorPhase3';

export class RouletteDatabase extends Dexie {
  sessions!: Table<RouletteSession, string>;
  spins!: Table<SpinItem, string>;
  predictions!: Table<CandidatePrediction, string>;
  consolidatedSnapshots!: Table<CandidateSnapshotRecord, string>;
  consolidatedEvaluations!: Table<ConsolidatedEvaluationRecord, string>;
  theorySnapshots!: Table<TheorySnapshotRecord, string>;
  theoryEvaluations!: Table<TheoryEvaluationRecord, string>;
  predictionCycles!: Table<CanonicalPredictionCycle, string>;
  validationRuns!: Table<ValidationRun, string>;
  colorP2ValidationRuns!: Table<ColorP2ValidationRun, string>;
  colorP2PredictionCycles!: Table<ColorP2PredictionCycle, string>;
  colorP2Evaluations!: Table<ColorP2EvaluationRecord, string>;
  colorP3ValidationRuns!: Table<ColorP3ValidationRun, string>;
  colorP3PredictionCycles!: Table<ColorP3PredictionCycle, string>;
  colorP3Evaluations!: Table<ColorP3EvaluationRecord, string>;

  constructor() {
    super('RouletteIntelligenceDB');

    this.version(1).stores({
      sessions: 'id, name, wheelType, createdAt, updatedAt',
      spins: 'id, sessionId, number, timestamp, source',
      predictions: 'id, sessionId, timestamp, spinIndex, resolvedSpinId',
    });

    this.version(2).stores({
      sessions: 'id, name, wheelType, createdAt, updatedAt',
      spins: 'id, sessionId, number, timestamp, source',
      predictions: 'id, sessionId, timestamp, spinIndex, resolvedSpinId',
      consolidatedSnapshots: 'id, sessionId, version, spinCutoffIndex, timestamp',
      consolidatedEvaluations: 'id, sessionId, spinId, snapshotId, timestamp',
    });

    this.version(3).stores({
      sessions: 'id, name, wheelType, isAutoModeActive, createdAt, updatedAt',
      spins: 'id, sessionId, number, timestamp, source',
      predictions: 'id, sessionId, timestamp, spinIndex, resolvedSpinId',
      consolidatedSnapshots: 'id, sessionId, version, spinCutoffIndex, timestamp',
      consolidatedEvaluations: 'id, sessionId, spinId, snapshotId, timestamp',
    });

    this.version(4).stores({
      sessions: 'id, name, wheelType, isAutoModeActive, createdAt, updatedAt',
      spins: 'id, sessionId, number, timestamp, source',
      predictions: 'id, sessionId, timestamp, spinIndex, resolvedSpinId',
      consolidatedSnapshots: 'id, sessionId, version, spinCutoffIndex, timestamp',
      consolidatedEvaluations: 'id, sessionId, spinId, snapshotId, timestamp',
      theorySnapshots: 'id, sessionId, methodId, version, spinCutoffIndex, timestamp',
      theoryEvaluations: 'id, sessionId, methodId, spinId, snapshotId, timestamp',
    });

    this.version(5).stores({
      sessions: 'id, name, wheelType, isAutoModeActive, createdAt, updatedAt',
      spins: 'id, sessionId, number, timestamp, source',
      predictions: 'id, sessionId, timestamp, spinIndex, resolvedSpinId',
      consolidatedSnapshots: 'id, sessionId, version, spinCutoffIndex, timestamp',
      consolidatedEvaluations: 'id, sessionId, spinId, snapshotId, timestamp',
      theorySnapshots: 'id, sessionId, methodId, version, spinCutoffIndex, timestamp',
      theoryEvaluations: 'id, sessionId, methodId, spinId, snapshotId, timestamp',
      predictionCycles: 'cycleId, sessionId, targetSpinIndex, historyCountBeforeSpin, evaluation, createdAt',
      validationRuns: 'id, sessionId, status, startedAt',
    });

    this.version(6).stores({
      sessions: 'id, name, wheelType, isAutoModeActive, createdAt, updatedAt',
      spins: 'id, sessionId, number, timestamp, source',
      predictions: 'id, sessionId, timestamp, spinIndex, resolvedSpinId',
      consolidatedSnapshots: 'id, sessionId, version, spinCutoffIndex, timestamp',
      consolidatedEvaluations: 'id, sessionId, spinId, snapshotId, timestamp',
      theorySnapshots: 'id, sessionId, methodId, version, spinCutoffIndex, timestamp',
      theoryEvaluations: 'id, sessionId, methodId, spinId, snapshotId, timestamp',
      predictionCycles: 'cycleId, sessionId, targetSpinIndex, historyCountBeforeSpin, evaluation, createdAt',
      validationRuns: 'id, sessionId, status, startedAt',
      colorP2ValidationRuns: 'id, status, startedAt, engineVersion, configHash',
      colorP2PredictionCycles: 'id, validationRunId, spinNumber, targetHistoryIndex, createdAt, [validationRunId+spinNumber]',
      colorP2Evaluations: 'id, validationRunId, predictionCycleId, spinNumber, actualPocket, settledAt, [validationRunId+spinNumber]',
    });

    this.version(7).stores({
      sessions: 'id, name, wheelType, isAutoModeActive, createdAt, updatedAt',
      spins: 'id, sessionId, number, timestamp, source',
      predictions: 'id, sessionId, timestamp, spinIndex, resolvedSpinId',
      consolidatedSnapshots: 'id, sessionId, version, spinCutoffIndex, timestamp',
      consolidatedEvaluations: 'id, sessionId, spinId, snapshotId, timestamp',
      theorySnapshots: 'id, sessionId, methodId, version, spinCutoffIndex, timestamp',
      theoryEvaluations: 'id, sessionId, methodId, spinId, snapshotId, timestamp',
      predictionCycles: 'cycleId, sessionId, targetSpinIndex, historyCountBeforeSpin, evaluation, createdAt',
      validationRuns: 'id, sessionId, status, startedAt',
      colorP2ValidationRuns: 'id, status, startedAt, engineVersion, configHash',
      colorP2PredictionCycles: 'id, validationRunId, spinNumber, targetHistoryIndex, createdAt, [validationRunId+spinNumber]',
      colorP2Evaluations: 'id, validationRunId, predictionCycleId, spinNumber, actualPocket, settledAt, [validationRunId+spinNumber]',
      colorP3ValidationRuns: 'id, status, startedAt, engineVersion, configHash',
      colorP3PredictionCycles: 'id, validationRunId, spinNumber, targetHistoryIndex, createdAt, [validationRunId+spinNumber]',
      colorP3Evaluations: 'id, validationRunId, predictionCycleId, spinNumber, actualPocket, settledAt, [validationRunId+spinNumber]',
    });
  }
}


export const db = new RouletteDatabase();


