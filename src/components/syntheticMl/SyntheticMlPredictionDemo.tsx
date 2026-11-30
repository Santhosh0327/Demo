import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BrainCircuit,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  RefreshCw,
  Sliders,
  ShieldCheck,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Activity,
  Flame,
  Layers,
  ArrowRight,
  TrendingUp,
  Eye,
  Hash,
  Scale,
  Clock,
  Filter,
} from 'lucide-react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { getPocketColor, EUROPEAN_WHEEL_SEQUENCE } from '../../utils/rouletteRules';
import {
  observeAllRoulettePatterns,
  RoulettePatternObservationResult,
  ObservedPatternSignal,
  RouletteColor,
} from '../../engine/mlResearch/roulettePatternObservationEngine';
import {
  computeModelReliabilityMetrics,
  ModelReliabilityMetrics,
  HistoricalPredictionSample,
} from '../../engine/mlResearch/modelReliabilityMonitor';
import { MetaEnginePrediction } from '../../engine/mlResearch/metaPatternIntelligenceEngine';

export type EvaluationRecordType =
  | 'LIVE_FORWARD'
  | 'RECOMPUTED_REPLAY'
  | 'HISTORICAL_CONTAMINATED'
  | 'UNVERIFIED';

export interface FrozenPredictionSnapshot {
  id: string;
  targetSpinNumber: number;
  spinsUsed: number;
  lastSpinPocket?: string;
  predictedColor: 'RED' | 'BLACK';
  displayPredictedColor?: 'RED' | 'BLACK';
  confidencePercent: number;
  pRed: number;
  pBlack: number;
  marginDelta: number;
  activeModelName: string;
  modelId: ModelChoice;
  timestamp: number;
  frozenAt: string;
  signalsCount: number;
  topPattern: string;
  metaIntelligence?: MetaEnginePrediction;
  rawObservation?: RoulettePatternObservationResult;
}

export interface EvaluatedPredictionRecord {
  id: string;
  evalNumber: number;
  predictionId?: string;
  targetSpinNumber: number;
  spinsUsed: number;
  predictedColor: 'RED' | 'BLACK';
  confidencePercent: number;
  pRed: number;
  pBlack: number;
  actualPocket: string;
  actualColor: 'red' | 'black' | 'green';
  verdict: 'HIT' | 'MISS' | 'ZERO_LOSS';
  modelName: string;
  modelId?: ModelChoice;
  topPattern: string;
  timestamp: number;
  evaluatedAt?: string;
  evaluationType?: EvaluationRecordType;
  brierScore?: number;
  logLoss?: number;
}

export type ModelChoice =
  | 'logistic_regression'
  | 'gaussian_naive_bayes'
  | 'gradient_boosted_trees'
  | 'ensemble'
  | 'bayesian_boost_fusion'
  | 'tri_core_fusion'
  | 'meta_pattern_intelligence';

export const MODEL_NAME_MAP: Record<ModelChoice, string> = {
  logistic_regression: 'Logistic Regression (L2)',
  gaussian_naive_bayes: 'Gaussian Naive Bayes',
  gradient_boosted_trees: 'Gradient Boosted Trees',
  ensemble: 'ML Pattern Ensemble',
  bayesian_boost_fusion: 'Bayesian Boost Fusion',
  tri_core_fusion: 'TriCore Fusion',
  meta_pattern_intelligence: 'Meta Pattern Intelligence',
};

const STORAGE_KEY_EVAL_HISTORY = 'roulette_ml_demo_eval_history';
const STORAGE_KEY_PENDING_SNAPSHOT = 'roulette_ml_demo_pending_snapshot';

export const SyntheticMlPredictionDemo: React.FC = () => {
  const { spins, activeSessionId, sessions, addSpin } = useRouletteStore();

  // Active session details
  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;
  }, [sessions, activeSessionId]);

  // Model selection
  const [activeModel, setActiveModel] = useState<ModelChoice>('logistic_regression');

  // Prediction State (authoritative frozen snapshot)
  const [pendingSnapshot, setPendingSnapshot] = useState<FrozenPredictionSnapshot | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PENDING_SNAPSHOT);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse pending prediction snapshot:', e);
    }
    return null;
  });

  // Pending prediction observation (derived from snapshot or regenerated)
  const [pendingPrediction, setPendingPrediction] = useState<RoulettePatternObservationResult | null>(null);

  // Latest evaluation result for display
  const [latestEvaluation, setLatestEvaluation] = useState<EvaluatedPredictionRecord | null>(null);

  // History ledger of completed evaluations (preserving historical records with migration labeling)
  const [evaluationHistory, setEvaluationHistory] = useState<EvaluatedPredictionRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_EVAL_HISTORY);
      if (saved) {
        const parsed: any[] = JSON.parse(saved);
        return parsed.map((r, i) => ({
          ...r,
          predictionId: r.predictionId || `pred_legacy_${r.evalNumber || i}_${r.timestamp || Date.now()}`,
          evaluationType: (r.evaluationType as EvaluationRecordType) || 'HISTORICAL_CONTAMINATED',
          brierScore:
            r.brierScore ??
            Number(
              Math.pow((r.pRed ?? 0.5) - (r.actualColor === 'red' ? 1 : 0), 2).toFixed(4)
            ),
          logLoss:
            r.logLoss ??
            Number(
              (
                -((r.actualColor === 'red' ? 1 : 0) * Math.log(Math.max(1e-4, r.pRed ?? 0.5)) +
                  (1 - (r.actualColor === 'red' ? 1 : 0)) * Math.log(Math.max(1e-4, 1 - (r.pRed ?? 0.5))))
              ).toFixed(4)
            ),
        }));
      }
    } catch (e) {
      console.warn('Failed to parse saved evaluation history:', e);
    }
    return [];
  });

  // UI state
  const [showPatternDetails, setShowPatternDetails] = useState<boolean>(true);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(false);
  const [lastProcessedSpinIndex, setLastProcessedSpinIndex] = useState<number>(spins.length);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [metricsViewMode, setMetricsViewMode] = useState<'active_model' | 'all_models'>('active_model');
  const [evaluationTypeFilter, setEvaluationTypeFilter] = useState<'ALL' | 'LIVE_FORWARD' | 'RECOMPUTED_REPLAY' | 'HISTORICAL_CONTAMINATED'>('ALL');

  // Persist history ledger
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_EVAL_HISTORY, JSON.stringify(evaluationHistory));
    } catch (e) {
      console.warn('Failed to persist evaluation history:', e);
    }
  }, [evaluationHistory]);

  // Persist pending prediction snapshot
  useEffect(() => {
    try {
      if (pendingSnapshot) {
        localStorage.setItem(STORAGE_KEY_PENDING_SNAPSHOT, JSON.stringify(pendingSnapshot));
      } else {
        localStorage.removeItem(STORAGE_KEY_PENDING_SNAPSHOT);
      }
    } catch (e) {
      console.warn('Failed to persist pending prediction snapshot:', e);
    }
  }, [pendingSnapshot]);

  // Sync pendingPrediction from pendingSnapshot if page was reloaded
  useEffect(() => {
    if (pendingSnapshot && !pendingPrediction) {
      if (pendingSnapshot.rawObservation) {
        setPendingPrediction(pendingSnapshot.rawObservation);
      } else {
        const obs = observeAllRoulettePatterns(spins.slice(0, pendingSnapshot.spinsUsed), pendingSnapshot.modelId);
        setPendingPrediction(obs);
      }
    }
  }, [pendingSnapshot, pendingPrediction, spins]);

  // Model-scoped history: isolates Bayesian Boost Fusion, Meta Intelligence and others
  const filteredHistory = useMemo(() => {
    let list = evaluationHistory;
    if (metricsViewMode === 'active_model') {
      const targetDisplayName = MODEL_NAME_MAP[activeModel];
      list = list.filter(
        (r) => r.modelId === activeModel || r.modelName === targetDisplayName
      );
    }
    if (evaluationTypeFilter !== 'ALL') {
      list = list.filter((r) => r.evaluationType === evaluationTypeFilter);
    }
    return list;
  }, [evaluationHistory, activeModel, metricsViewMode, evaluationTypeFilter]);

  // Causal reliability metrics for the active model (rolling 30 evaluations strictly prior)
  const activeModelReliability = useMemo(() => {
    const targetDisplayName = MODEL_NAME_MAP[activeModel];
    const modelRecords = evaluationHistory.filter(
      (r) => r.modelId === activeModel || r.modelName === targetDisplayName
    );
    const chronological: HistoricalPredictionSample[] = [...modelRecords].reverse().map((r) => ({
      predictedColor: r.predictedColor,
      pRed: r.pRed,
      actualColor: (r.actualColor === 'red' ? 'RED' : r.actualColor === 'black' ? 'BLACK' : 'ZERO') as 'RED' | 'BLACK' | 'ZERO',
    }));
    return computeModelReliabilityMetrics(activeModel, targetDisplayName, chronological, 30);
  }, [evaluationHistory, activeModel]);

  // Track comprehensive dynamic performance statistics (Phase 2 & Phase 6)
  const metrics = useMemo(() => {
    let hits = 0;
    let pureMisses = 0;
    let zeroLosses = 0;
    let brierSum = 0;
    let logLossSum = 0;
    let currentHitStreak = 0;
    let currentMissStreak = 0;
    let maxHitStreak = 0;
    let maxMissStreak = 0;

    // Calibration bins for ECE: [0.50, 0.55), [0.55, 0.60), [0.60, 0.65), [0.65, 1.00]
    const bins = [
      { min: 0.50, max: 0.55, count: 0, hits: 0, confSum: 0 },
      { min: 0.55, max: 0.60, count: 0, hits: 0, confSum: 0 },
      { min: 0.60, max: 0.65, count: 0, hits: 0, confSum: 0 },
      { min: 0.65, max: 1.01, count: 0, hits: 0, confSum: 0 },
    ];

    // Chronological order (earliest to latest)
    const chronological = [...filteredHistory].reverse();

    let minTargetSpin = Infinity;
    let maxTargetSpin = -Infinity;

    for (const rec of chronological) {
      if (rec.targetSpinNumber) {
        if (rec.targetSpinNumber < minTargetSpin) minTargetSpin = rec.targetSpinNumber;
        if (rec.targetSpinNumber > maxTargetSpin) maxTargetSpin = rec.targetSpinNumber;
      }

      if (rec.verdict === 'HIT') {
        hits++;
        currentHitStreak++;
        currentMissStreak = 0;
        if (currentHitStreak > maxHitStreak) maxHitStreak = currentHitStreak;
      } else {
        if (rec.verdict === 'ZERO_LOSS') zeroLosses++;
        else pureMisses++;
        currentMissStreak++;
        currentHitStreak = 0;
        if (currentMissStreak > maxMissStreak) maxMissStreak = currentMissStreak;
      }

      const yRed = rec.actualColor === 'red' ? 1.0 : 0.0;
      const brier = rec.brierScore ?? Math.pow((rec.pRed ?? 0.5) - yRed, 2);
      brierSum += brier;

      const pClamped = Math.max(1e-4, Math.min(1.0 - 1e-4, rec.pRed ?? 0.5));
      const logLoss =
        rec.logLoss ??
        -(yRed * Math.log(pClamped) + (1.0 - yRed) * Math.log(1.0 - pClamped));
      logLossSum += logLoss;

      const confFrac = Math.max(rec.pRed ?? 0.5, 1.0 - (rec.pRed ?? 0.5));
      const bin = bins.find((b) => confFrac >= b.min && confFrac < b.max) || bins[bins.length - 1];
      bin.count++;
      if (rec.verdict === 'HIT') bin.hits++;
      bin.confSum += confFrac;
    }

    const decisiveTotal = hits + pureMisses; // Non-zero denominator
    const overallTotal = hits + pureMisses + zeroLosses; // Overall denominator
    const decisiveAccuracy = decisiveTotal > 0 ? (hits / decisiveTotal) * 100 : 0;
    const overallAccuracy = overallTotal > 0 ? (hits / overallTotal) * 100 : 0;
    const meanBrier = overallTotal > 0 ? brierSum / overallTotal : 0.2500;
    const meanLogLoss = overallTotal > 0 ? logLossSum / overallTotal : 0.6931;

    let ece = 0;
    for (const b of bins) {
      if (b.count > 0) {
        const avgConf = b.confSum / b.count;
        const obsAcc = b.hits / b.count;
        ece += (b.count / Math.max(1, overallTotal)) * Math.abs(avgConf - obsAcc);
      }
    }
    const expectedCalibrationError = Number((ece * 100).toFixed(1));
    const coverage = 100.0;
    const sampleSize = overallTotal;

    let evaluationPeriod = 'No evaluations';
    if (minTargetSpin !== Infinity && maxTargetSpin !== -Infinity) {
      evaluationPeriod = `Target #${minTargetSpin} – #${maxTargetSpin}`;
    }

    let validationStatus = 'NO_DATA';
    if (sampleSize === 0) {
      validationStatus = 'NO_EVALUATIONS_YET';
    } else if (filteredHistory.every((r) => r.evaluationType === 'LIVE_FORWARD')) {
      validationStatus = 'LIVE_FORWARD_TESTING';
    } else if (filteredHistory.every((r) => r.evaluationType === 'RECOMPUTED_REPLAY')) {
      validationStatus = 'RECOMPUTED_HISTORICAL_REPLAY';
    } else if (filteredHistory.some((r) => r.evaluationType === 'HISTORICAL_CONTAMINATED')) {
      validationStatus = 'HISTORICAL_CONTAMINATED_UNVERIFIED';
    } else {
      validationStatus = 'MIXED_EVALUATION_MODES';
    }

    return {
      hits,
      misses: pureMisses + zeroLosses,
      pureMisses,
      zeroLosses,
      decisiveTotal,
      overallTotal,
      decisiveAccuracy,
      accuracy: decisiveAccuracy,
      overallAccuracy,
      meanBrier,
      meanLogLoss,
      expectedCalibrationError,
      coverage,
      sampleSize,
      evaluationPeriod,
      validationStatus,
      currentHitStreak,
      currentMissStreak,
      maxHitStreak,
      maxMissStreak,
    };
  }, [filteredHistory]);

  // Dynamic statistics for Meta Pattern Intelligence Engine specifically
  const metaLiveStats = useMemo(() => {
    const recs = evaluationHistory.filter(
      (r) =>
        (r.modelId === 'meta_pattern_intelligence' || r.modelName === 'Meta Pattern Intelligence Engine') &&
        r.evaluationType === 'LIVE_FORWARD'
    );
    let hits = 0;
    let pureMisses = 0;
    let zeroes = 0;
    let brierSum = 0;
    let logLossSum = 0;
    for (const r of recs) {
      if (r.verdict === 'HIT') hits++;
      else if (r.verdict === 'ZERO_LOSS') zeroes++;
      else pureMisses++;

      const y = r.actualColor === 'red' ? 1.0 : 0.0;
      brierSum += r.brierScore ?? Math.pow(r.pRed - y, 2);
      const pClamped = Math.max(1e-4, Math.min(1.0 - 1e-4, r.pRed));
      logLossSum += r.logLoss ?? -(y * Math.log(pClamped) + (1.0 - y) * Math.log(1.0 - pClamped));
    }
    const decisive = hits + pureMisses;
    const total = decisive + zeroes;
    return {
      hits,
      misses: pureMisses + zeroes,
      decisive,
      total,
      zeroes,
      decisiveAcc: decisive > 0 ? (hits / decisive) * 100 : 0,
      overallAcc: total > 0 ? (hits / total) * 100 : 0,
      brier: total > 0 ? brierSum / total : 0.2500,
      logLoss: total > 0 ? logLossSum / total : 0.6931,
      coverage: 100.0,
    };
  }, [evaluationHistory]);

  const metaReplayStats = useMemo(() => {
    const recs = evaluationHistory.filter(
      (r) =>
        (r.modelId === 'meta_pattern_intelligence' || r.modelName === 'Meta Pattern Intelligence Engine') &&
        (r.evaluationType === 'RECOMPUTED_REPLAY' || r.evaluationType === 'HISTORICAL_CONTAMINATED')
    );
    let hits = 0;
    let pureMisses = 0;
    let zeroes = 0;
    for (const r of recs) {
      if (r.verdict === 'HIT') hits++;
      else if (r.verdict === 'ZERO_LOSS') zeroes++;
      else pureMisses++;
    }
    const decisive = hits + pureMisses;
    const total = decisive + zeroes;
    return {
      hits,
      misses: pureMisses + zeroes,
      decisive,
      total,
      zeroes,
      decisiveAcc: decisive > 0 ? (hits / decisive) * 100 : 0,
      overallAcc: total > 0 ? (hits / total) * 100 : 0,
    };
  }, [evaluationHistory]);

  // Detect when new spins arrive from Enter Results page while a prediction is pending!
  useEffect(() => {
    if (spins.length > lastProcessedSpinIndex) {
      const newSpin = spins[spins.length - 1];
      if (pendingSnapshot && pendingSnapshot.targetSpinNumber === spins.length) {
        // Authoritative Phase 3 & 7: Evaluate the pending frozen snapshot against the new spin!
        evaluateSpinOutcome(newSpin.number, pendingSnapshot);
      }
      setLastProcessedSpinIndex(spins.length);
    } else if (spins.length < lastProcessedSpinIndex) {
      // Spins were undone / cleared
      setLastProcessedSpinIndex(spins.length);
    }
  }, [spins.length, pendingSnapshot, lastProcessedSpinIndex]);

  // 1. Generate Prediction Handler:
  // Observes every possible pattern from past data and produces an immutable frozen forecast (Phase 3 & 7)
  const handleGeneratePrediction = () => {
    try {
      setActionFeedback(null);
      // Run authoritative pattern observation engine on all spins up to this point
      const result = observeAllRoulettePatterns(spins, activeModel);

      // Create frozen immutable snapshot
      const snapshot: FrozenPredictionSnapshot = {
        id: `pred_spin${result.targetSpinNumber}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        targetSpinNumber: result.targetSpinNumber,
        spinsUsed: result.spinsUsed,
        lastSpinPocket: spins.length > 0 ? spins[spins.length - 1].number : undefined,
        predictedColor: result.predictedColor as 'RED' | 'BLACK',
        displayPredictedColor: result.metaIntelligence?.displayPredictedColor || (result.predictedColor as 'RED' | 'BLACK'),
        confidencePercent: result.confidencePercent,
        pRed: result.pRed,
        pBlack: result.pBlack,
        marginDelta: result.marginDelta,
        activeModelName: result.activeModelName,
        modelId: activeModel,
        timestamp: Date.now(),
        frozenAt: new Date().toISOString(),
        signalsCount: result.signals.length,
        topPattern: result.signals[0] ? `${result.signals[0].name}: ${result.signals[0].evidence}` : 'Pattern Consensus',
        metaIntelligence: result.metaIntelligence,
        rawObservation: result,
      };

      setPendingSnapshot(snapshot);
      setPendingPrediction(result);
      setLastProcessedSpinIndex(spins.length);

      try {
        localStorage.setItem(STORAGE_KEY_PENDING_SNAPSHOT, JSON.stringify(snapshot));
      } catch (e) {
        console.warn('Failed to persist pending prediction snapshot:', e);
      }

      setActionFeedback(
        `Prediction sealed & frozen for Target Spin #${result.targetSpinNumber}! Awaiting actual outcome before evaluation.`
      );
    } catch (err: any) {
      console.error('[RouletteML] Generate prediction error:', err);
      setActionFeedback(`Error: ${err.message || 'Failed to generate prediction'}`);
    }
  };

  // 2. Evaluate Spin Outcome:
  // Settles the previously frozen prediction against the actual recorded outcome (Phase 3 & 7)
  const evaluateSpinOutcome = (pocketStr: string, explicitSnapshot?: FrozenPredictionSnapshot) => {
    const targetSnapshot = explicitSnapshot || pendingSnapshot;
    if (!targetSnapshot) return;

    // Prevent duplicate evaluation of the same prediction ID
    if (evaluationHistory.some((r) => r.predictionId === targetSnapshot.id)) {
      console.warn(`[RouletteML] Prediction ${targetSnapshot.id} was already evaluated.`);
      return;
    }

    const actualColor = getPocketColor(pocketStr);
    const predicted = targetSnapshot.predictedColor;

    let verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' = 'MISS';
    if (actualColor === 'green') {
      verdict = 'ZERO_LOSS';
    } else if (
      (actualColor === 'red' && predicted === 'RED') ||
      (actualColor === 'black' && predicted === 'BLACK')
    ) {
      verdict = 'HIT';
    } else {
      verdict = 'MISS';
    }

    // Binary Brier score & log-loss against y = 1 (RED) vs 0 (BLACK or GREEN)
    const yRed = actualColor === 'red' ? 1.0 : 0.0;
    const brierScore = Number(Math.pow(targetSnapshot.pRed - yRed, 2).toFixed(4));
    const pClamped = Math.max(1e-4, Math.min(1.0 - 1e-4, targetSnapshot.pRed));
    const logLoss = Number(
      (-(yRed * Math.log(pClamped) + (1.0 - yRed) * Math.log(1.0 - pClamped))).toFixed(4)
    );

    const newEvalRecord: EvaluatedPredictionRecord = {
      id: `eval_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      evalNumber: evaluationHistory.length + 1,
      predictionId: targetSnapshot.id,
      targetSpinNumber: targetSnapshot.targetSpinNumber,
      spinsUsed: targetSnapshot.spinsUsed,
      predictedColor: targetSnapshot.predictedColor,
      confidencePercent: targetSnapshot.confidencePercent,
      pRed: targetSnapshot.pRed,
      pBlack: targetSnapshot.pBlack,
      actualPocket: pocketStr,
      actualColor,
      verdict,
      modelName: targetSnapshot.activeModelName,
      modelId: targetSnapshot.modelId,
      topPattern: targetSnapshot.topPattern,
      timestamp: Date.now(),
      evaluatedAt: new Date().toISOString(),
      evaluationType: 'LIVE_FORWARD',
      brierScore,
      logLoss,
    };

    setLatestEvaluation(newEvalRecord);
    setEvaluationHistory((prev) => [newEvalRecord, ...prev]);
    setPendingSnapshot(null);
    setPendingPrediction(null);

    try {
      localStorage.removeItem(STORAGE_KEY_PENDING_SNAPSHOT);
    } catch (e) {
      console.warn('Failed to remove pending snapshot:', e);
    }

    // Auto-advance: if enabled, immediately generate next prediction for next spin!
    if (autoAdvance) {
      setTimeout(() => {
        const nextSpins = useRouletteStore.getState().spins;
        const nextResult = observeAllRoulettePatterns(nextSpins, activeModel);
        const nextSnapshot: FrozenPredictionSnapshot = {
          id: `pred_spin${nextResult.targetSpinNumber}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          targetSpinNumber: nextResult.targetSpinNumber,
          spinsUsed: nextResult.spinsUsed,
          lastSpinPocket: nextSpins.length > 0 ? nextSpins[nextSpins.length - 1].number : undefined,
          predictedColor: nextResult.predictedColor as 'RED' | 'BLACK',
          displayPredictedColor: nextResult.metaIntelligence?.displayPredictedColor || (nextResult.predictedColor as 'RED' | 'BLACK'),
          confidencePercent: nextResult.confidencePercent,
          pRed: nextResult.pRed,
          pBlack: nextResult.pBlack,
          marginDelta: nextResult.marginDelta,
          activeModelName: nextResult.activeModelName,
          modelId: activeModel,
          timestamp: Date.now(),
          frozenAt: new Date().toISOString(),
          signalsCount: nextResult.signals.length,
          topPattern: nextResult.signals[0]
            ? `${nextResult.signals[0].name}: ${nextResult.signals[0].evidence}`
            : 'Pattern Consensus',
          metaIntelligence: nextResult.metaIntelligence,
          rawObservation: nextResult,
        };
        setPendingSnapshot(nextSnapshot);
        setPendingPrediction(nextResult);
        try {
          localStorage.setItem(STORAGE_KEY_PENDING_SNAPSHOT, JSON.stringify(nextSnapshot));
        } catch (e) {
          console.warn('Failed to save auto-advance snapshot:', e);
        }
      }, 150);
    }
  };

  // 3. User Gives Actual Result directly on this page (via Keypad or Quick Color buttons):
  // Registers spin into useRouletteStore (syncs with Enter Results) and settles prediction
  const handleGiveActualResult = async (pocketStr: string) => {
    try {
      setActionFeedback(null);
      let snapshot = pendingSnapshot;

      // If no prediction is pending, generate and freeze one first before recording spin
      if (!snapshot) {
        const result = observeAllRoulettePatterns(spins, activeModel);
        snapshot = {
          id: `pred_spin${result.targetSpinNumber}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          targetSpinNumber: result.targetSpinNumber,
          spinsUsed: result.spinsUsed,
          lastSpinPocket: spins.length > 0 ? spins[spins.length - 1].number : undefined,
          predictedColor: result.predictedColor as 'RED' | 'BLACK',
          displayPredictedColor: result.metaIntelligence?.displayPredictedColor || (result.predictedColor as 'RED' | 'BLACK'),
          confidencePercent: result.confidencePercent,
          pRed: result.pRed,
          pBlack: result.pBlack,
          marginDelta: result.marginDelta,
          activeModelName: result.activeModelName,
          modelId: activeModel,
          timestamp: Date.now(),
          frozenAt: new Date().toISOString(),
          signalsCount: result.signals.length,
          topPattern: result.signals[0]
            ? `${result.signals[0].name}: ${result.signals[0].evidence}`
            : 'Pattern Consensus',
          metaIntelligence: result.metaIntelligence,
          rawObservation: result,
        };
        setPendingSnapshot(snapshot);
        setPendingPrediction(result);
        try {
          localStorage.setItem(STORAGE_KEY_PENDING_SNAPSHOT, JSON.stringify(snapshot));
        } catch (e) {
          console.warn('Failed to save snapshot:', e);
        }
      }

      // Add to store (persists in IndexedDB and updates Enter Results history)
      await addSpin(pocketStr, 'manual');

      // Settle this exact frozen prediction
      evaluateSpinOutcome(pocketStr, snapshot);
      setLastProcessedSpinIndex(spins.length + 1);
    } catch (err: any) {
      console.error('[RouletteML] Actual result entry error:', err);
      setActionFeedback(`Entry error: ${err.message || 'Failed to record spin'}`);
    }
  };

  // Reset evaluation ledger (clearing storage cleanly)
  const handleResetLedger = () => {
    setEvaluationHistory([]);
    setLatestEvaluation(null);
    setPendingSnapshot(null);
    setPendingPrediction(null);
    localStorage.removeItem(STORAGE_KEY_EVAL_HISTORY);
    localStorage.removeItem(STORAGE_KEY_PENDING_SNAPSHOT);
    setActionFeedback('Evaluation counters and ledger reset.');
  };

  // Walk-forward simulation across past spins from Enter Results (Phase 6: labeled RECOMPUTED_REPLAY)
  const handleRunWalkForwardOnPastSpins = () => {
    if (spins.length < 2) {
      setActionFeedback('Need at least 2 past spins from Enter Results to run walk-forward replay.');
      return;
    }

    const replayRecords: EvaluatedPredictionRecord[] = [];
    // Start from spin index 1 (using spin 0 as initial history)
    for (let t = 1; t < spins.length; t++) {
      const pastSlice = spins.slice(0, t);
      const actualSpin = spins[t];
      const actualCol = getPocketColor(actualSpin.number);

      const pred = observeAllRoulettePatterns(pastSlice, activeModel);
      let verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' = 'MISS';
      if (actualCol === 'green') {
        verdict = 'ZERO_LOSS';
      } else if (
        (actualCol === 'red' && pred.predictedColor === 'RED') ||
        (actualCol === 'black' && pred.predictedColor === 'BLACK')
      ) {
        verdict = 'HIT';
      } else {
        verdict = 'MISS';
      }

      const topSig = pred.signals[0];
      const yRed = actualCol === 'red' ? 1.0 : 0.0;
      const brierScore = Number(Math.pow(pred.pRed - yRed, 2).toFixed(4));
      const pClamped = Math.max(1e-4, Math.min(1.0 - 1e-4, pred.pRed));
      const logLoss = Number(
        (-(yRed * Math.log(pClamped) + (1.0 - yRed) * Math.log(1.0 - pClamped))).toFixed(4)
      );

      replayRecords.push({
        id: `replay_spin${t + 1}_${actualSpin.timestamp || Date.now()}`,
        evalNumber: t,
        predictionId: `pred_replay_spin${t + 1}`,
        targetSpinNumber: t + 1,
        spinsUsed: t,
        predictedColor: pred.predictedColor,
        confidencePercent: pred.confidencePercent,
        pRed: pred.pRed,
        pBlack: pred.pBlack,
        actualPocket: actualSpin.number,
        actualColor: actualCol,
        verdict,
        modelName: pred.activeModelName,
        modelId: activeModel,
        topPattern: topSig ? `${topSig.name}` : 'Pattern Consensus',
        timestamp: actualSpin.timestamp || Date.now(),
        evaluatedAt: new Date(actualSpin.timestamp || Date.now()).toISOString(),
        evaluationType: 'RECOMPUTED_REPLAY',
        brierScore,
        logLoss,
      });
    }

    // Set records in reverse-chronological order while preserving genuine live forward records (Phase 5)
    const reversed = replayRecords.reverse();
    setEvaluationHistory((prev) => [
      ...prev.filter((r) => r.evaluationType === 'LIVE_FORWARD'),
      ...reversed,
    ]);
    setLatestEvaluation(reversed[0] || null);
    setActionFeedback(
      `Evaluated past ${spins.length} spins in causal replay. Marked transparently as RECOMPUTED_REPLAY.`
    );
  };

  return (
    <div className="space-y-6">
      {/* ── 1. PAST DATA CONNECTION BANNER (SYNCED WITH ENTER RESULTS) ───── */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-lg border border-indigo-500/20">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">Past Data Source</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Connected to Enter Results Page
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Active Session: <strong className="text-white">{activeSession?.name || 'Main Session'}</strong></span>
              <span>•</span>
              <span>Past Spins Loaded: <strong className="text-emerald-400 font-mono">{spins.length} spins</strong></span>
              {spins.length > 0 && (
                <>
                  <span>•</span>
                  <span>Latest: <strong className="text-white font-mono">#{spins[spins.length - 1].number} ({getPocketColor(spins[spins.length - 1].number).toUpperCase()})</strong></span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {spins.length >= 2 && (
            <button
              onClick={handleRunWalkForwardOnPastSpins}
              className="px-3 py-1.5 bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-700/60 text-indigo-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition"
              title="Step through all past spins recorded on Enter Results and evaluate predictions"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Replay Past {spins.length} Spins
            </button>
          )}
          <button
            onClick={() => {
              setPendingPrediction(null);
              setActionFeedback('Synced with Enter Results page.');
            }}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition"
            title="Refresh spin data from store"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync
          </button>
        </div>
      </div>

      {/* ── 2. METRICS & COUNTERS STRIP (TOP BAR MATCHING IMAGE 1) ────────── */}
      {/* Model Scope Filter & Context Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-xs text-slate-400">
          Viewing Model Performance:{' '}
          <strong className="text-indigo-400 font-semibold">
            {metricsViewMode === 'active_model'
              ? `${MODEL_NAME_MAP[activeModel]} (Active Model)`
              : 'All Models Combined (Pooled History)'}
          </strong>
        </div>
        <div className="flex items-center gap-1 bg-slate-900 border border-slate-750 rounded-lg p-0.5 text-xs flex-wrap">
          <button
            onClick={() => setMetricsViewMode('active_model')}
            className={`px-3 py-1 rounded-md font-medium transition ${
              metricsViewMode === 'active_model'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Active Model ({evaluationHistory.filter((r) => r.modelId === activeModel || r.modelName === MODEL_NAME_MAP[activeModel]).length})
          </button>
          <button
            onClick={() => setMetricsViewMode('all_models')}
            className={`px-3 py-1 rounded-md font-medium transition ${
              metricsViewMode === 'all_models'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Models Combined ({evaluationHistory.length})
          </button>
        </div>
      </div>

      {/* Evaluation Partition Filter (Phase 6: Transparent Separation) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <div className="flex items-center gap-1.5 text-slate-400">
          <Filter className="w-3.5 h-3.5 text-indigo-400" />
          <span>Evaluation Partition Filter:</span>
        </div>
        <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[11px] flex-wrap">
          <button
            onClick={() => setEvaluationTypeFilter('ALL')}
            className={`px-2.5 py-0.5 rounded font-medium transition ${
              evaluationTypeFilter === 'ALL'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Partitions ({evaluationHistory.length})
          </button>
          <button
            onClick={() => setEvaluationTypeFilter('LIVE_FORWARD')}
            className={`px-2.5 py-0.5 rounded font-medium transition ${
              evaluationTypeFilter === 'LIVE_FORWARD'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Live Forward Tests ({evaluationHistory.filter((r) => r.evaluationType === 'LIVE_FORWARD').length})
          </button>
          <button
            onClick={() => setEvaluationTypeFilter('RECOMPUTED_REPLAY')}
            className={`px-2.5 py-0.5 rounded font-medium transition ${
              evaluationTypeFilter === 'RECOMPUTED_REPLAY'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Replays ({evaluationHistory.filter((r) => r.evaluationType === 'RECOMPUTED_REPLAY').length})
          </button>
          <button
            onClick={() => setEvaluationTypeFilter('HISTORICAL_CONTAMINATED')}
            className={`px-2.5 py-0.5 rounded font-medium transition ${
              evaluationTypeFilter === 'HISTORICAL_CONTAMINATED'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Legacy Contaminated ({evaluationHistory.filter((r) => r.evaluationType === 'HISTORICAL_CONTAMINATED').length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-3">
        {/* Card 1: Correct Inferences (HITs) */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-emerald-500/40 shadow-lg">
          <span className="text-[11px] text-emerald-400 uppercase font-bold tracking-wider block">
            Correct Inferences (HIT)
          </span>
          <div id="ml-stat-correct-count" className="text-3xl font-mono font-black text-emerald-400 mt-1">
            {metrics.hits}
          </div>
          <span className="text-[10px] text-slate-400 font-mono block mt-1">
            {metrics.decisiveTotal > 0
              ? `${metrics.decisiveAccuracy.toFixed(1)}% Decisive (${metrics.hits}/${metrics.decisiveTotal})`
              : '0 decisive evaluations'}
          </span>
        </div>

        {/* Card 2: Misclassifications (MISSes) */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-rose-500/40 shadow-lg">
          <span className="text-[11px] text-rose-400 uppercase font-bold tracking-wider block">
            Misclassifications (MISS)
          </span>
          <div id="ml-stat-miss-count" className="text-3xl font-mono font-black text-rose-400 mt-1">
            {metrics.misses}
          </div>
          <span className="text-[10px] text-slate-400 font-mono block mt-1">
            {metrics.zeroLosses > 0
              ? `${metrics.pureMisses} Pure Miss + ${metrics.zeroLosses} Zero Loss`
              : `Total Evaluated: ${metrics.overallTotal}`}
          </span>
        </div>

        {/* Card 3: Calibration & Scoring */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-indigo-500/30 shadow-lg">
          <span className="text-[11px] text-indigo-300 uppercase font-bold tracking-wider block">
            Brier Score & Calibration
          </span>
          <div
            id="ml-stat-brier-score"
            className={`text-3xl font-mono font-black mt-1 ${
              metrics.meanBrier <= 0.2500 ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {metrics.meanBrier.toFixed(4)}
          </div>
          <span className="text-[10px] text-slate-400 font-mono block mt-1">
            Log-Loss: {metrics.meanLogLoss.toFixed(4)} | ECE: {metrics.expectedCalibrationError}%
          </span>
        </div>

        {/* Card 4: Evaluation Scope & Validation Status */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-purple-500/30 shadow-lg">
          <span className="text-[11px] text-purple-300 uppercase font-bold tracking-wider block">
            Scope & Validation Status
          </span>
          <div className="text-xl font-mono font-bold text-slate-200 mt-2 truncate">
            {metrics.sampleSize} Evaluated
          </div>
          <span className="text-[10px] text-slate-400 font-mono block mt-1 truncate" title={metrics.evaluationPeriod}>
            {metrics.evaluationPeriod} • Cov: {metrics.coverage}%
          </span>
        </div>
      </div>

      {/* Dynamic Telemetry Strip (Phase 2 & Phase 6) */}
      <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-3 font-mono">
        <div className="flex items-center gap-3 flex-wrap text-[11px]">
          <span>
            Decisive Acc: <strong className="text-emerald-400 font-bold">{metrics.decisiveAccuracy.toFixed(1)}%</strong> ({metrics.hits}/{metrics.decisiveTotal})
          </span>
          <span className="text-slate-600">•</span>
          <span>
            Overall Acc: <strong className="text-slate-300 font-bold">{metrics.overallAccuracy.toFixed(1)}%</strong> ({metrics.hits}/{metrics.overallTotal})
          </span>
          <span className="text-slate-600">•</span>
          <span>
            Brier: <strong className={metrics.meanBrier <= 0.2500 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>{metrics.meanBrier.toFixed(4)}</strong>
          </span>
          <span className="text-slate-600">•</span>
          <span>
            LogLoss: <strong className="text-slate-300 font-bold">{metrics.meanLogLoss.toFixed(4)}</strong>
          </span>
          <span className="text-slate-600">•</span>
          <span>
            ECE: <strong className="text-slate-300 font-bold">{metrics.expectedCalibrationError}%</strong>
          </span>
        </div>
        <div className="flex items-center gap-2 font-sans">
          <span
            className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${
              metrics.validationStatus === 'LIVE_FORWARD_TESTING'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : metrics.validationStatus === 'RECOMPUTED_HISTORICAL_REPLAY'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            }`}
          >
            {metrics.validationStatus.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      {/* Action feedback / error message */}
      {actionFeedback && (
        <div className="p-3 bg-indigo-950/50 border border-indigo-700/50 rounded-lg flex items-center justify-between text-xs text-indigo-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
          <button
            onClick={() => setActionFeedback(null)}
            className="px-2 py-0.5 text-slate-400 hover:text-white text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── 3. MAIN PREDICTION & VERIFICATION CONTAINER ───────────────────── */}
      <div className="bg-slate-900 border-2 border-indigo-500/40 rounded-xl p-5 shadow-2xl text-slate-100 space-y-6">
        {/* Top Header & Model Selectors */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/40">
              <BrainCircuit className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-white tracking-tight">
                  ROULETTE ML COLOR PREDICTION & PATTERN VERIFICATION
                </h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  FAIR & OBJECTIVE
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Target Spin: <strong className="text-indigo-300 font-mono">#{spins.length + 1}</strong> • Past Spins Observed: <strong className="text-emerald-400 font-mono">{spins.length}</strong> • Prior: <strong className="text-slate-300">50% Neutral Baseline</strong>
              </p>
            </div>
          </div>

          {/* Model Selector Tabs */}
          <div className="flex items-center border border-slate-700 bg-slate-950 rounded-lg p-0.5 text-xs overflow-x-auto max-w-full">
            {(
              [
                { id: 'logistic_regression', label: 'Logistic Reg (L2)' },
                { id: 'gaussian_naive_bayes', label: 'Naive Bayes' },
                { id: 'gradient_boosted_trees', label: 'GBDT (Trees)' },
                { id: 'ensemble', label: 'Pattern Ensemble' },
                { id: 'bayesian_boost_fusion', label: 'Bayesian Boost Fusion' },
                { id: 'tri_core_fusion', label: 'TriCore Fusion' },
                { id: 'meta_pattern_intelligence', label: 'Meta Pattern Intelligence' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setActiveModel(m.id);
                  if (pendingPrediction) {
                    const updated = observeAllRoulettePatterns(spins, m.id);
                    setPendingPrediction(updated);
                  }
                }}
                className={`px-3 py-1.5 rounded-md font-semibold transition whitespace-nowrap ${
                  activeModel === m.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── 4. TWO CARDS: EXPECTED NEXT COLOR PREDICTION & LATEST EVALUATION ─ */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* LEFT CARD: EXPECTED NEXT COLOR PREDICTION */}
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-5 flex flex-col justify-between min-h-[260px] shadow-inner">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
                EXPECTED NEXT COLOR PREDICTION
              </span>
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {pendingPrediction ? pendingPrediction.activeModelName : 'Ready'}
              </span>
            </div>

            {pendingPrediction ? (
              <div className="py-4 space-y-4">
                {/* Predicted Class Card (RED or BLACK) */}
                <div
                  id="ml-prediction-card"
                  className={`p-5 rounded-xl border-2 flex items-center justify-between shadow-2xl transition-all ${
                    pendingPrediction.predictedColor === 'RED'
                      ? 'bg-red-950/80 border-red-500 text-red-100 shadow-red-950/60'
                      : 'bg-slate-950 border-cyan-500 text-cyan-100 shadow-cyan-950/40'
                  }`}
                >
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-widest block opacity-75">
                      Predicted Color Outcome
                    </span>
                    <div id="ml-predicted-color" className="text-4xl font-black tracking-tight flex items-center gap-2 mt-1">
                      {pendingPrediction.predictedColor === 'RED' ? 'CLASS RED' : 'CLASS BLACK'}
                    </div>
                    <span className="text-xs font-medium opacity-90 block mt-1">
                      Target Spin #{pendingPrediction.targetSpinNumber} (Using {pendingPrediction.spinsUsed} past spins)
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold tracking-widest block opacity-75">
                      Calibrated Confidence
                    </span>
                    <div id="ml-prediction-confidence" className="text-3xl font-mono font-black mt-1">
                      {pendingPrediction.confidencePercent.toFixed(1)}%
                    </div>
                    <span className="text-[11px] font-mono opacity-80 block mt-1">
                      Margin: {(pendingPrediction.marginDelta * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Probability Split Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono font-bold">
                    <span className="text-red-400">P(RED): {(pendingPrediction.pRed * 100).toFixed(1)}%</span>
                    <span className="text-cyan-400">P(BLACK): {(pendingPrediction.pBlack * 100).toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
                    <div
                      className="bg-red-500 transition-all duration-300"
                      style={{ width: `${pendingPrediction.pRed * 100}%` }}
                    />
                    <div
                      className="bg-cyan-500 transition-all duration-300"
                      style={{ width: `${pendingPrediction.pBlack * 100}%` }}
                    />
                  </div>
                </div>

                {/* Primary Pattern Observed summary */}
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-indigo-300">Observed Pattern Signal: </strong>
                    <span>{pendingPrediction.summaryReason}</span>
                  </div>
                </div>

                {/* 1. Model Reliability & Calibration Status Banner */}
                {activeModelReliability && (
                  <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                        <Activity className="w-3.5 h-3.5 text-indigo-400" />
                        Model Reliability ({activeModelReliability.modelName})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 ${
                          activeModelReliability.status === 'HEALTHY'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : activeModelReliability.status === 'DEGRADED'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-slate-700/30 text-slate-400 border-slate-700'
                        }`}
                      >
                        {activeModelReliability.status === 'HEALTHY' && <CheckCircle2 className="w-3 h-3" />}
                        {activeModelReliability.status === 'DEGRADED' && <AlertCircle className="w-3 h-3" />}
                        {activeModelReliability.status === 'WARMUP' && <RotateCcw className="w-3 h-3" />}
                        {activeModelReliability.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5 text-center font-mono">
                      <div className="p-1.5 rounded bg-slate-950/70 border border-slate-800">
                        <span className="text-[10px] text-slate-500 block">Rolling Acc (30)</span>
                        <strong className="text-slate-200">{activeModelReliability.rollingDecisiveAccuracy.toFixed(1)}%</strong>
                      </div>
                      <div className="p-1.5 rounded bg-slate-950/70 border border-slate-800">
                        <span className="text-[10px] text-slate-500 block">Brier Score</span>
                        <strong className={activeModelReliability.rollingBrierScore <= 0.2500 ? 'text-emerald-400' : 'text-amber-400'}>
                          {activeModelReliability.rollingBrierScore.toFixed(4)}
                        </strong>
                      </div>
                      <div className="p-1.5 rounded bg-slate-950/70 border border-slate-800">
                        <span className="text-[10px] text-slate-500 block">Calibration Gap</span>
                        <strong className={activeModelReliability.expectedCalibrationError < 8.0 ? 'text-emerald-400' : 'text-amber-400'}>
                          {activeModelReliability.expectedCalibrationError.toFixed(1)}%
                        </strong>
                      </div>
                      <div className="p-1.5 rounded bg-slate-950/70 border border-slate-800">
                        <span className="text-[10px] text-slate-500 block">Evaluated N</span>
                        <strong className="text-slate-200">{activeModelReliability.sampleSize}</strong>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400 font-sans">{activeModelReliability.statusReason}</div>
                  </div>
                )}

                {/* 2. Statistical Pattern Stability & Change Monitor Panel */}
                {pendingPrediction.patternChange && (
                  <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800/90 space-y-2 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                        <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                        Statistical Pattern Stability (Last {pendingPrediction.patternChange.windowSize} Spins)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          pendingPrediction.patternChange.classification === 'RANDOM_VARIATION'
                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                            : pendingPrediction.patternChange.classification === 'MILD_DRIFT'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                        }`}
                      >
                        {pendingPrediction.patternChange.classification.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-300 font-sans space-y-1">
                      <p>{pendingPrediction.patternChange.explanation}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/60 font-mono">
                        <span>Distribution: {pendingPrediction.patternChange.redCount}R / {pendingPrediction.patternChange.blackCount}B / {pendingPrediction.patternChange.zeroCount}Z ({pendingPrediction.patternChange.redPercentage}% R)</span>
                        <span className="font-sans font-semibold text-slate-300">{pendingPrediction.patternChange.agreementSummary}</span>
                      </div>
                      <p className="text-[10px] text-slate-500 italic pt-0.5">{pendingPrediction.patternChange.limitations}</p>
                    </div>
                  </div>
                )}

                {/* 3. Adaptive Weighting Experiment Telemetry */}
                {pendingPrediction.adaptiveExperiment && (
                  <div className="p-2.5 rounded-lg bg-indigo-950/20 border border-indigo-500/20 text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-indigo-300 flex items-center gap-1">
                        <Scale className="w-3 h-3 text-indigo-400" />
                        Brier-Regularized Adaptive Weights (Experimental)
                      </span>
                      <span className="text-[10px] font-mono text-indigo-400">
                        Adaptive Favor: <strong>{pendingPrediction.adaptiveExperiment.adaptiveFavors}</strong> ({(pendingPrediction.adaptiveExperiment.confidencePercent).toFixed(1)}%)
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 font-mono text-[10px] text-center">
                      {Object.entries(pendingPrediction.adaptiveExperiment.weights).map(([mId, w]) => (
                        <div key={`adapt-${mId}`} className="p-1 rounded bg-slate-900/80 border border-slate-800/80">
                          <span className="block text-slate-400 truncate">{mId.replace(/_/g, ' ')}</span>
                          <span className="font-bold text-slate-200">{(w * 100).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TriCore Fusion Meta-Analysis Panel */}
                {activeModel === 'tri_core_fusion' && pendingPrediction.triCoreAnalysis && (
                  <div className="p-3 rounded-lg bg-indigo-950/40 border border-indigo-500/30 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-indigo-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                        <Layers className="w-3.5 h-3.5 text-indigo-400" />
                        TriCore Engine Integration (33.3% GBDT + 33.3% Ensemble + 33.3% Boost)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          pendingPrediction.triCoreAnalysis.agreementType === 'UNANIMOUS'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        }`}
                      >
                        {pendingPrediction.triCoreAnalysis.agreementSummary}
                      </span>
                    </div>

                    {/* Component Engines Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono">
                      {pendingPrediction.triCoreAnalysis.engines.map((eng) => (
                        <div
                          key={`tricore-eng-${eng.name}`}
                          className="p-2 rounded bg-slate-900/90 border border-slate-800 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between font-sans">
                            <span className="font-bold text-slate-200 truncate">{eng.name}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                                eng.favors === 'RED' ? 'bg-red-500/20 text-red-300' : 'bg-cyan-500/20 text-cyan-300'
                              }`}
                            >
                              {eng.favors}
                            </span>
                          </div>
                          <div className="text-slate-400">
                            P(R): <span className="text-red-400">{(eng.pRed * 100).toFixed(1)}%</span> | P(B):{' '}
                            <span className="text-cyan-400">{(eng.pBlack * 100).toFixed(1)}%</span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-sans">
                            Margin: {eng.marginPercent.toFixed(1)}% • Weight: 33.3%
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Conviction & Signal Context Notes */}
                    <div className="text-[11px] text-slate-400 pt-1 border-t border-indigo-900/60 flex items-center justify-between flex-wrap gap-1 font-sans">
                      <span>
                        Strongest Conviction:{' '}
                        <strong className="text-indigo-300">
                          {pendingPrediction.triCoreAnalysis.strongestEngine.name} (
                          {pendingPrediction.triCoreAnalysis.strongestEngine.marginPercent.toFixed(1)}% margin)
                        </strong>
                      </span>
                      <span className="text-slate-500 text-[10px]">
                        Context: {pendingPrediction.triCoreAnalysis.supportingSignalsCount} supporting,{' '}
                        {pendingPrediction.triCoreAnalysis.conflictingSignalsCount} conflicting pattern signals
                      </span>
                    </div>
                  </div>
                )}

                {/* Meta Pattern Intelligence Panel */}
                {activeModel === 'meta_pattern_intelligence' && pendingPrediction.metaIntelligence && (
                  <div className="p-3.5 rounded-lg bg-purple-950/30 border border-purple-500/30 space-y-3 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-purple-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                        <BrainCircuit className="w-4 h-4 text-purple-400" />
                        Meta Pattern Intelligence Engine
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            pendingPrediction.metaIntelligence.state === 'VALIDATED'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : pendingPrediction.metaIntelligence.state === 'INSUFFICIENT_EVIDENCE'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : pendingPrediction.metaIntelligence.state === 'UNSTABLE_CONTEXT'
                              ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                              : 'bg-slate-700/50 text-slate-300 border-slate-600'
                          }`}
                        >
                          STATE: {pendingPrediction.metaIntelligence.state}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-purple-900/50 text-purple-200 border border-purple-500/30">
                          Evidence: {pendingPrediction.metaIntelligence.evidenceScore}/100
                        </span>
                      </div>
                    </div>

                    {/* State Rationale & Target Status */}
                    <div className="text-[11px] text-slate-300 bg-slate-900/80 p-2 rounded border border-purple-900/40 space-y-1">
                      <div className="flex items-start gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                        <span>{pendingPrediction.metaIntelligence.stateReason}</span>
                      </div>
                      <div className="text-[10px] text-purple-300/80 pl-5">
                        Target Analysis: {pendingPrediction.metaIntelligence.researchTargetStatus}
                      </div>
                    </div>

                    {/* Pattern Context Observations Grid (Descriptive) */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                        <Eye className="w-3 h-3 text-slate-400" />
                        Sequential Pattern Observations (Descriptive, Non-Manufactured)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                        <div className="p-2 rounded bg-slate-900/70 border border-slate-800">
                          <span className="text-[10px] text-slate-500 block">Regime</span>
                          <span className="font-bold text-slate-200">{pendingPrediction.metaIntelligence.context.regime}</span>
                        </div>
                        <div className="p-2 rounded bg-slate-900/70 border border-slate-800">
                          <span className="text-[10px] text-slate-500 block">Active Streak</span>
                          <span
                            className={`font-bold ${
                              pendingPrediction.metaIntelligence.context.streakColor === 'RED'
                                ? 'text-red-400'
                                : pendingPrediction.metaIntelligence.context.streakColor === 'BLACK'
                                ? 'text-cyan-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {pendingPrediction.metaIntelligence.context.streakLength} {pendingPrediction.metaIntelligence.context.streakColor}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-slate-900/70 border border-slate-800">
                          <span className="text-[10px] text-slate-500 block">Alternation Rate</span>
                          <span className="font-bold text-slate-200">{pendingPrediction.metaIntelligence.context.alternationRate}%</span>
                        </div>
                        <div className="p-2 rounded bg-slate-900/70 border border-slate-800">
                          <span className="text-[10px] text-slate-500 block">Binomial Z-Score</span>
                          <span className="font-bold text-slate-200">
                            {pendingPrediction.metaIntelligence.context.binomialZScore} (p={pendingPrediction.metaIntelligence.context.binomialPValue})
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Model Consensus & Component Stacking Breakdown */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Scale className="w-3 h-3 text-slate-400" />
                          Regularized Stacking (Independent Sources Only)
                        </span>
                        <span className="text-[10px] text-slate-400 font-normal">
                          Consensus: {Math.round(pendingPrediction.metaIntelligence.context.modelAgreementRatio * 100)}% ({pendingPrediction.metaIntelligence.context.majorityFavors})
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                        {pendingPrediction.metaIntelligence.components
                          .filter((c) => !c.isEnsembleDerived)
                          .map((comp) => (
                            <div
                              key={`meta-comp-${comp.modelId}`}
                              className="p-2 rounded bg-slate-900/90 border border-slate-800 space-y-0.5"
                            >
                              <div className="flex items-center justify-between font-sans">
                                <span className="font-bold text-slate-300 text-[10px] truncate">
                                  {comp.modelName.replace(' (Calibrated)', '')}
                                </span>
                                <span
                                  className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                    comp.favors === 'RED' ? 'bg-red-500/20 text-red-300' : 'bg-cyan-500/20 text-cyan-300'
                                  }`}
                                >
                                  {comp.favors}
                                </span>
                              </div>
                              <div className="text-slate-400 text-[10px]">
                                P(R): <span className="text-red-400">{(comp.pRed * 100).toFixed(1)}%</span>
                              </div>
                              <div className="text-[9px] text-purple-300 font-sans">
                                Weight: {(comp.weight * 100).toFixed(1)}% (Brier: {comp.priorBrier.toFixed(4)})
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Dynamic Live Forward & Replay Telemetry (Phase 2 & Phase 6: Strictly Calculated) */}
                    <div className="pt-2.5 border-t border-purple-900/50 space-y-2 font-sans text-[11px]">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-bold text-slate-300 flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-amber-400" />
                          Audit Status:
                          <span className="text-amber-400 font-bold">UNVALIDATED (Certification Rejected)</span>
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Zero Full-Dataset Fallback Leakage | Neutral Prior: 0.2500
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono">
                        <div className="p-2 rounded bg-slate-900/90 border border-purple-950">
                          <span className="text-slate-500 block text-[9px] uppercase font-semibold">Live Forward Hits</span>
                          <span className="text-purple-200 font-bold text-xs">
                            {metaLiveStats.decisive > 0
                              ? `${metaLiveStats.hits} / ${metaLiveStats.decisive} (${metaLiveStats.decisiveAcc.toFixed(1)}%)`
                              : '0 live spins'}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-slate-900/90 border border-purple-950">
                          <span className="text-slate-500 block text-[9px] uppercase font-semibold">Live Brier Score</span>
                          <span
                            className={`font-bold text-xs ${
                              metaLiveStats.total > 0 && metaLiveStats.brier <= 0.2500
                                ? 'text-emerald-400'
                                : 'text-purple-200'
                            }`}
                          >
                            {metaLiveStats.total > 0 ? metaLiveStats.brier.toFixed(4) : '0.2500 (Prior)'}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-slate-900/90 border border-purple-950">
                          <span className="text-slate-500 block text-[9px] uppercase font-semibold">Live Log Loss</span>
                          <span className="text-purple-200 font-bold text-xs">
                            {metaLiveStats.total > 0 ? metaLiveStats.logLoss.toFixed(4) : '0.6931 (Prior)'}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-slate-900/90 border border-purple-950">
                          <span className="text-slate-500 block text-[9px] uppercase font-semibold">Live Sample / Zeroes</span>
                          <span className="text-purple-200 font-bold text-xs">
                            {metaLiveStats.total} total ({metaLiveStats.zeroes} zero)
                          </span>
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-purple-950/80">
                        <span>
                          Retrospective Replay Output:{' '}
                          <strong className="text-purple-300 font-mono">
                            {metaReplayStats.decisive > 0
                              ? `${metaReplayStats.decisiveAcc.toFixed(1)}% decisive (${metaReplayStats.hits}/${metaReplayStats.decisive})`
                              : 'Replay not run yet'}
                          </strong>
                        </span>
                        <span className="text-slate-500">
                          Historical Holdout Contaminated | Forward Testing Active
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center mx-auto text-slate-400">
                  <Eye className="w-6 h-6 text-indigo-400" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-200">Awaiting Prediction Generation</h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                    Click <strong>"Generate Prediction"</strong> below to observe all sequential patterns from past spins and generate the next color prediction.
                  </p>
                </div>
              </div>
            )}

            <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-800/60 flex items-center justify-between">
              <span>Zero-lookahead causal guarantee</span>
              <span>Baseline: 50/50 Laplace smooth</span>
            </div>
          </div>

          {/* RIGHT CARD: LATEST EVALUATION RESULT */}
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-5 flex flex-col justify-between min-h-[260px] shadow-inner">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
                LATEST EVALUATION RESULT
              </span>
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                {latestEvaluation ? `Eval #${latestEvaluation.evalNumber}` : 'No result yet'}
              </span>
            </div>

            {latestEvaluation ? (
              <div className="py-4 space-y-4">
                {/* Huge Verdict Banner: HIT, MISS, or ZERO */}
                <div
                  id="ml-latest-verdict-card"
                  className={`p-4 rounded-xl border-2 flex items-center justify-between ${
                    latestEvaluation.verdict === 'HIT'
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-100 shadow-lg shadow-emerald-950/60'
                      : latestEvaluation.verdict === 'ZERO_LOSS'
                      ? 'bg-amber-950/70 border-amber-500 text-amber-100 shadow-lg shadow-amber-950/60'
                      : 'bg-rose-950/70 border-rose-500 text-rose-100 shadow-lg shadow-rose-950/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {latestEvaluation.verdict === 'HIT' ? (
                      <CheckCircle2 className="w-10 h-10 text-emerald-400 shrink-0" />
                    ) : latestEvaluation.verdict === 'ZERO_LOSS' ? (
                      <AlertCircle className="w-10 h-10 text-amber-400 shrink-0" />
                    ) : (
                      <XCircle className="w-10 h-10 text-rose-400 shrink-0" />
                    )}
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider block opacity-75">
                        Outcome Verdict
                      </span>
                      <div id="ml-latest-verdict-text" className="text-3xl font-black tracking-tight">
                        {latestEvaluation.verdict === 'HIT'
                          ? 'HIT (CORRECT)'
                          : latestEvaluation.verdict === 'ZERO_LOSS'
                          ? 'ZERO (GREEN)'
                          : 'MISS (MISCLASSIFIED)'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold tracking-wider block opacity-75">
                      Actual Pocket
                    </span>
                    <div id="ml-latest-actual-pocket" className="text-2xl font-black font-mono">
                      #{latestEvaluation.actualPocket} ({latestEvaluation.actualColor.toUpperCase()})
                    </div>
                  </div>
                </div>

                {/* Prediction vs Actual comparison details */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Predicted</span>
                    <div className="text-base font-bold font-mono mt-0.5 text-white flex items-center gap-1.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          latestEvaluation.predictedColor === 'RED' ? 'bg-red-500' : 'bg-slate-300'
                        }`}
                      />
                      {latestEvaluation.predictedColor} ({latestEvaluation.confidencePercent.toFixed(1)}%)
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Actual Outcome</span>
                    <div className="text-base font-bold font-mono mt-0.5 text-white flex items-center gap-1.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          latestEvaluation.actualColor === 'red'
                            ? 'bg-red-500'
                            : latestEvaluation.actualColor === 'black'
                            ? 'bg-slate-300'
                            : 'bg-emerald-500'
                        }`}
                      />
                      Pocket {latestEvaluation.actualPocket} ({latestEvaluation.actualColor.toUpperCase()})
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-300 bg-slate-900/60 p-2 rounded border border-slate-800">
                  <strong className="text-slate-200">Deciding Pattern: </strong>
                  <span className="text-slate-400">{latestEvaluation.topPattern}</span>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center mx-auto text-slate-400">
                  <Activity className="w-6 h-6 text-slate-400" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-200">No Observation Evaluated Yet</h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                    Generate a prediction above, then give the actual result using the quick keypad below (or via Enter Results page) to test HIT or MISS.
                  </p>
                </div>
              </div>
            )}

            <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-800/60 flex items-center justify-between">
              <span>Cumulative Accuracy: {metrics.accuracy.toFixed(1)}%</span>
              <span>{metrics.hits} Hits / {metrics.misses} Misses</span>
            </div>
          </div>
        </div>

        {/* ── 5. PREDICTION & OBSERVATION CONTROLS ───────────────────────────── */}
        <div className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                id="btn-generate-prediction"
                onClick={handleGeneratePrediction}
                className="px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-600/30 active:scale-95 transition flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {pendingPrediction ? 'Re-Generate Prediction' : 'Generate Prediction'}
              </button>

              <button
                onClick={() => setAutoAdvance(!autoAdvance)}
                className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition ${
                  autoAdvance
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
                title="Automatically generate next prediction as soon as actual outcome is entered"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${autoAdvance ? 'animate-spin' : ''}`} />
                Auto-Advance: {autoAdvance ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleResetLedger}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition"
                title="Reset evaluation counters and history ledger"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Counters
              </button>
            </div>
          </div>

          {/* ── 6. RECORD ACTUAL OUTCOME KEYPAD (DIRECT RESULT ENTRY) ──────── */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs uppercase font-bold tracking-wider text-slate-300 flex items-center gap-2">
                  <ArrowRight className="w-4 h-4 text-emerald-400" />
                  Give Actual Result (Check HIT or MISS)
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Click the actual outcome below. It will record the spin, update Enter Results, and immediately evaluate the prediction:
                </p>
              </div>

              {pendingPrediction && (
                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 animate-pulse">
                  Target Spin #{pendingPrediction.targetSpinNumber} awaiting outcome
                </span>
              )}
            </div>

            {/* Quick Color Buttons: RED, BLACK, ZERO */}
            <div className="grid grid-cols-3 gap-3">
              <button
                onClick={() => handleGiveActualResult('1')} // Pocket 1 is Red
                className="py-2.5 px-4 bg-red-600/30 hover:bg-red-600/50 border border-red-500/70 text-red-200 font-bold text-sm rounded-lg shadow transition active:scale-95 flex items-center justify-center gap-2"
              >
                <span className="w-3 h-3 rounded-full bg-red-500" />
                Actual Result: RED (e.g. #1)
              </button>

              <button
                onClick={() => handleGiveActualResult('2')} // Pocket 2 is Black
                className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-sm rounded-lg shadow transition active:scale-95 flex items-center justify-center gap-2"
              >
                <span className="w-3 h-3 rounded-full bg-slate-400" />
                Actual Result: BLACK (e.g. #2)
              </button>

              <button
                onClick={() => handleGiveActualResult('0')} // Pocket 0 is Green
                className="py-2.5 px-4 bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/70 text-emerald-200 font-bold text-sm rounded-lg shadow transition active:scale-95 flex items-center justify-center gap-2"
              >
                <span className="w-3 h-3 rounded-full bg-emerald-500" />
                Actual Result: ZERO (0)
              </button>
            </div>

            {/* Compact 0-36 Roulette Keypad (matching Enter Results page style) */}
            <div className="pt-2 border-t border-slate-800/80">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block mb-2">
                Or select exact pocket number (0 - 36):
              </span>

              {/* Pocket 0 Green */}
              <div className="flex justify-center mb-1.5">
                <button
                  onClick={() => handleGiveActualResult('0')}
                  className="w-16 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow transition active:scale-95"
                >
                  0
                </button>
              </div>

              {/* Pockets 1 - 36 in 3 rows */}
              <div className="grid grid-cols-12 gap-1 max-w-full overflow-x-auto pb-1">
                {Array.from({ length: 36 }, (_, i) => {
                  const numStr = (i + 1).toString();
                  const color = getPocketColor(numStr);
                  const isRed = color === 'red';
                  return (
                    <button
                      key={`pocket-btn-${numStr}`}
                      onClick={() => handleGiveActualResult(numStr)}
                      className={`h-8 rounded font-mono font-bold text-xs transition active:scale-95 border ${
                        isRed
                          ? 'bg-red-600/80 hover:bg-red-500 text-white border-red-500/80'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-100 border-slate-700'
                      }`}
                    >
                      {numStr}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* ── 7. OBSERVED PATTERNS & STATISTICAL EVIDENCE SECTION ─────────── */}
        <div className="border border-slate-800 bg-slate-950 rounded-xl overflow-hidden">
          <button
            onClick={() => setShowPatternDetails(!showPatternDetails)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-900/60 transition"
          >
            <div className="flex items-center gap-2.5">
              <Sliders className="w-4 h-4 text-indigo-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Observed Patterns & Empirical Signals ({pendingPrediction ? pendingPrediction.signals.length : '0'} Signals Detected)
              </span>
              <span className="text-[11px] text-slate-400 font-normal">
                (Fair mathematical analysis of streak, alternation, Markov, and physics)
              </span>
            </div>
            {showPatternDetails ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {showPatternDetails && (
            <div className="p-4 border-t border-slate-800 space-y-3 bg-slate-950/70">
              {pendingPrediction && pendingPrediction.signals.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {pendingPrediction.signals.map((sig) => (
                    <div
                      key={`sig-${sig.id}`}
                      className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-200 truncate">{sig.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            sig.favors === 'RED'
                              ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                              : sig.favors === 'BLACK'
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          Favors {sig.favors}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{sig.description}</p>
                      <div className="text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/80 truncate">
                        {sig.evidence}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-4">
                  {spins.length === 0
                    ? 'No past spins recorded yet. Add past spins via Enter Results page or the quick keypad above.'
                    : 'Click "Generate Prediction" above to inspect all sequential patterns in the past spins.'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* ── 8. COMPLETED EVALUATIONS HISTORY LEDGER ──────────────────────── */}
        <div className="border border-slate-800 bg-slate-950 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Hash className="w-4 h-4 text-indigo-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Evaluation History Ledger ({filteredHistory.length} of {evaluationHistory.length} Recorded)
              </span>
            </div>
            <div className="text-xs font-mono text-slate-400 flex items-center gap-2">
              <span>{metricsViewMode === 'active_model' ? `${MODEL_NAME_MAP[activeModel]}: ` : 'Combined: '}</span>
              <span>
                Decisive: <strong className="text-emerald-400">{metrics.decisiveAccuracy.toFixed(1)}%</strong> ({metrics.hits}/{metrics.decisiveTotal})
              </span>
              <span>•</span>
              <span>
                Overall: <strong className="text-slate-300">{metrics.overallAccuracy.toFixed(1)}%</strong> ({metrics.hits}/{metrics.overallTotal})
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredHistory.length > 0 ? (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-900/60 text-slate-400 text-[10px] uppercase font-semibold border-b border-slate-800">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Partition Type</th>
                    <th className="py-2.5 px-3">Model</th>
                    <th className="py-2.5 px-3">Target Spin</th>
                    <th className="py-2.5 px-3">Past Spins</th>
                    <th className="py-2.5 px-3">Predicted</th>
                    <th className="py-2.5 px-3">Confidence</th>
                    <th className="py-2.5 px-3">Actual Pocket</th>
                    <th className="py-2.5 px-3">Verdict</th>
                    <th className="py-2.5 px-3">Brier Score</th>
                    <th className="py-2.5 px-3">Observed Pattern</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {filteredHistory.map((rec) => (
                    <tr key={`eval-row-${rec.id}`} className="hover:bg-slate-900/40 transition">
                      <td className="py-2.5 px-3 text-slate-400">#{rec.evalNumber}</td>
                      <td className="py-2.5 px-3 font-sans">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                            rec.evaluationType === 'LIVE_FORWARD'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : rec.evaluationType === 'RECOMPUTED_REPLAY'
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : rec.evaluationType === 'HISTORICAL_CONTAMINATED'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {rec.evaluationType ? rec.evaluationType.replace(/_/g, ' ') : 'HISTORICAL'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-sans font-semibold text-slate-300 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 border border-slate-700 text-indigo-300">
                          {rec.modelName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-200">Spin #{rec.targetSpinNumber}</td>
                      <td className="py-2.5 px-3 text-slate-400">{rec.spinsUsed} spins</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rec.predictedColor === 'RED'
                              ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                              : 'bg-slate-800 text-slate-200 border border-slate-700'
                          }`}
                        >
                          {rec.predictedColor}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">{rec.confidencePercent.toFixed(1)}%</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rec.actualColor === 'red'
                              ? 'bg-red-600/30 text-red-300 border border-red-500/40'
                              : rec.actualColor === 'black'
                              ? 'bg-slate-950 text-slate-300 border border-slate-700'
                              : 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          Pocket {rec.actualPocket} ({rec.actualColor.toUpperCase()})
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rec.verdict === 'HIT'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                              : rec.verdict === 'ZERO_LOSS'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                          }`}
                        >
                          {rec.verdict === 'HIT' ? 'HIT' : rec.verdict === 'ZERO_LOSS' ? 'ZERO' : 'MISS'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 font-mono">
                        {rec.brierScore !== undefined ? rec.brierScore.toFixed(4) : '0.2500'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 text-[11px] font-sans truncate max-w-xs" title={rec.topPattern}>
                        {rec.topPattern}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No evaluations recorded yet. Enter a prediction and reveal the actual result to build your ledger.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
