import React, { useState, useMemo, useEffect } from 'react';
import {
  BrainCircuit,
  Lock,
  Eye,
  Sliders,
  CheckCircle2,
  XCircle,
  AlertCircle,
  MinusCircle,
  ChevronLeft,
  ChevronRight,
  Database,
  Layers,
  FileCheck,
  Play,
  RotateCcw,
  Download,
  ChevronDown,
  ChevronUp,
  Activity,
  Sparkles,
  Flame,
  ShieldCheck,
} from 'lucide-react';

import { useRouletteStore } from '../../store/useRouletteStore';
import {
  parseAndValidateSpinSequence,
  calculateHistoricalCutoffInference,
  evaluateRevealedCutoff,
  calculateCumulativeSimulatorMetrics,
  evaluateSessionHistoricalCutoffs,
  getSealedPreSpinState,
  RevealedCutoffRecord,
  CutoffInferenceResult,
  SealedPreSpinState,
} from '../../engine/mlResearch/historicalSimulatorEngine';
import { convertPocketToMLColor } from '../../engine/mlResearch/mlLiveMonitorEngine';
import { MLModelId } from '../../engine/mlResearch/mlTypes';
import verifiedHistoricalSpins from '../../data/research/historical_spin_sequence.json';

// Pre-packaged offline samples
const SAMPLE_HOLDOUT_100 = verifiedHistoricalSpins.slice(1346, 1446).map((s) => s.pocket).join(', ');
const SAMPLE_VAL_100 = verifiedHistoricalSpins.slice(1022, 1122).map((s) => s.pocket).join(', ');
const SAMPLE_BENCHMARK_1671 = verifiedHistoricalSpins.map((s) => s.pocket).join(', ');

export const ML_RESEARCH_INITIALIZED_STORAGE_KEY = 'ml_research_initialized_sessions';

export interface MLSessionInitMetadata {
  initializedAt: number;
  initialSpinCount: number;
  sessionId: string;
}

export function loadPersistedMLInitSessions(): Record<string, MLSessionInitMetadata> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = localStorage.getItem(ML_RESEARCH_INITIALIZED_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (err) {
    console.warn('[MLResearch] Failed to read initialized sessions from localStorage:', err);
    return {};
  }
}

export function savePersistedMLInitSessions(data: Record<string, MLSessionInitMetadata>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(ML_RESEARCH_INITIALIZED_STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('[MLResearch] Failed to persist initialized sessions to localStorage:', err);
  }
}

const MODEL_DISPLAY_NAMES: Record<MLModelId, string> = {
  logistic_regression: 'Logistic Regression (L2)',
  gaussian_naive_bayes: 'Gaussian Naive Bayes',
  gradient_boosted_trees: 'Gradient Boosted Trees (10 Stumps)',
};

export const MLHistoricalResearchPanel: React.FC = () => {
  // ── 1. SINGLE SOURCE OF TRUTH (useRouletteStore) ──────────────────────────
  const { spins, sessions, activeSessionId } = useRouletteStore();

  // Mode: Live Session Sync (default) or Offline Sandbox
  const [activeMode, setActiveMode] = useState<'session_sync' | 'manual_sandbox'>('session_sync');

  // Active Model Selection
  const [activeModelId, setActiveModelId] = useState<MLModelId>('logistic_regression');

  // Collapsible Advanced Technical Details section (default: collapsed for simplicity)
  const [showAdvancedDetails, setShowAdvancedDetails] = useState<boolean>(false);

  // Active Session Resolution
  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) || null;
  }, [sessions, activeSessionId]);

  // ── 2. CHRONOLOGICAL VERIFICATION & DATA INTEGRITY AUDIT ──────────────────
  const sessionSpinAnalysis = useMemo(() => {
    let isMonotonic = true;
    let duplicateCount = 0;
    const seenIds = new Set<string>();

    for (let i = 0; i < spins.length; i++) {
      const s = spins[i];
      if (s.id && seenIds.has(s.id)) {
        duplicateCount++;
      }
      if (s.id) seenIds.add(s.id);

      if (i > 0 && s.timestamp < spins[i - 1].timestamp) {
        isMonotonic = false;
      }
    }

    // Sort strictly chronologically by timestamp to guarantee zero sequence inversion
    const sortedSpins = [...spins].sort((a, b) => a.timestamp - b.timestamp);

    const validPockets: number[] = [];
    for (const s of sortedSpins) {
      const num = parseInt(s.number, 10);
      if (!isNaN(num) && num >= 0 && num <= 36) {
        validPockets.push(num);
      }
    }

    return {
      validPockets,
      isMonotonic,
      duplicateCount,
      totalRawSpins: spins.length,
      validSpinsCount: validPockets.length,
    };
  }, [spins]);

  const sessionNumbers: number[] = sessionSpinAnalysis.validPockets;

  // Decision margin threshold for all model evaluations (default: 2.0%)
  const [marginThreshold, setMarginThreshold] = useState<number>(0.02);

  // ── 3. PERSISTENT ML RESEARCH INITIALIZATION ────────────────────────────────
  const [initializedSessionIds, setInitializedSessionIds] = useState<
    Record<string, MLSessionInitMetadata>
  >(() => loadPersistedMLInitSessions());
  const [initError, setInitError] = useState<string | null>(null);

  // Model loading & runtime health state
  const [modelState, setModelState] = useState<'READY' | 'LOADING' | 'ERROR'>('READY');

  const currentSessionKey = activeSessionId || 'default_session';

  // Automatically verify and restore session initialization
  const activeSessionInitRecord = useMemo(() => {
    const record = initializedSessionIds[currentSessionKey];
    if (!record) return null;
    if (record.sessionId && record.sessionId !== currentSessionKey) {
      return null;
    }
    return record;
  }, [initializedSessionIds, currentSessionKey]);

  // Active status: automatically active if session has >= 50 spins, or if persisted
  const isSessionInitialized = useMemo(() => {
    if (sessionSpinAnalysis.validSpinsCount >= 50) return true;
    return !!activeSessionInitRecord;
  }, [sessionSpinAnalysis.validSpinsCount, activeSessionInitRecord]);

  // Multi-tab storage synchronization listener
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === ML_RESEARCH_INITIALIZED_STORAGE_KEY && e.newValue) {
        try {
          setInitializedSessionIds(JSON.parse(e.newValue));
        } catch (err) {
          console.warn('[MLResearch] Failed to sync storage event:', err);
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleInitializeResearch = () => {
    setInitError(null);
    if (sessionNumbers.length < 50) {
      setInitError(
        `At least 50 historical observations are required for rolling feature warmup before ML models can be initialized. Currently recorded: ${sessionNumbers.length} / 50 spins.`
      );
      return;
    }

    try {
      const updated: Record<string, MLSessionInitMetadata> = {
        ...initializedSessionIds,
        [currentSessionKey]: {
          initializedAt: Date.now(),
          initialSpinCount: sessionNumbers.length,
          sessionId: currentSessionKey,
        },
      };
      setInitializedSessionIds(updated);
      savePersistedMLInitSessions(updated);
      setModelState('READY');
    } catch (e: any) {
      setModelState('ERROR');
      setInitError(`Initialization error: ${e?.message || 'Failed to save session state'}`);
    }
  };

  const handleForceReinitialize = () => {
    const updated = { ...initializedSessionIds };
    delete updated[currentSessionKey];
    setInitializedSessionIds(updated);
    savePersistedMLInitSessions(updated);
    setInitError(null);
  };

  // ── 4. FROZEN PRE-SPIN PREDICTION FOR UPCOMING SPIN #(N+1) ─────────────────
  // Strictly causal: computed using only data available before the next spin (0 ... N-1)
  const sealedUpcomingState: SealedPreSpinState = useMemo(() => {
    return getSealedPreSpinState(sessionNumbers, marginThreshold);
  }, [sessionNumbers, marginThreshold]);

  // Selected active model's pre-spin forecast for upcoming spin
  const upcomingInference = useMemo(() => {
    if (!sealedUpcomingState.isReady || !sealedUpcomingState.inferences) return null;
    return sealedUpcomingState.inferences[activeModelId];
  }, [sealedUpcomingState, activeModelId]);

  // ── 5. AUTOMATIC HISTORICAL EVALUATIONS IN SESSION SYNC ─────────────────────
  // Automatically recalculates whenever spins change (add, import, correct, undo)
  const sessionEvaluationHistory: RevealedCutoffRecord[] = useMemo(() => {
    if (sessionNumbers.length < 51) {
      return [];
    }
    try {
      return evaluateSessionHistoricalCutoffs(sessionNumbers, marginThreshold);
    } catch (err: any) {
      console.error('[MLResearch] Historical cutoff calculation error:', err);
      setModelState('ERROR');
      setInitError(`Inference computation error: ${err?.message || 'Unknown error'}`);
      return [];
    }
  }, [sessionNumbers, marginThreshold]);

  // Cumulative metrics derived reactively
  const sessionCumulativeMetrics = useMemo(() => {
    return calculateCumulativeSimulatorMetrics(sessionEvaluationHistory);
  }, [sessionEvaluationHistory]);

  const activeModelMetrics = sessionCumulativeMetrics.models[activeModelId];

  // Calculate longest consecutive HIT and MISS streaks across completed evaluations
  const streakStats = useMemo(() => {
    if (sessionEvaluationHistory.length === 0) {
      return { maxHitStreak: 0, maxMissStreak: 0, currentHitStreak: 0, currentMissStreak: 0 };
    }
    let maxHit = 0;
    let maxMiss = 0;
    let curHit = 0;
    let curMiss = 0;

    for (const rec of sessionEvaluationHistory) {
      const ev = rec.evaluations[activeModelId];
      if (ev.verdict === 'HIT') {
        curHit += 1;
        curMiss = 0;
        if (curHit > maxHit) maxHit = curHit;
      } else if (ev.verdict === 'MISS' || ev.verdict === 'ZERO_LOSS') {
        curMiss += 1;
        curHit = 0;
        if (curMiss > maxMiss) maxMiss = curMiss;
      } else {
        curHit = 0;
        curMiss = 0;
      }
    }

    return {
      maxHitStreak: maxHit,
      maxMissStreak: maxMiss,
      currentHitStreak: curHit,
      currentMissStreak: curMiss,
    };
  }, [sessionEvaluationHistory, activeModelId]);

  // ── 6. LATEST EVALUATION & HISTORICAL SCRUBBER ─────────────────────────────
  // Defaults to latest completed historical evaluation (cutoff sessionNumbers.length - 1)
  const [selectedCutoffOverride, setSelectedCutoffOverride] = useState<number | null>(null);

  const sessionCutoffIndex = useMemo(() => {
    const maxCutoff = sessionNumbers.length - 1;
    if (
      selectedCutoffOverride !== null &&
      selectedCutoffOverride >= 50 &&
      selectedCutoffOverride <= maxCutoff
    ) {
      return selectedCutoffOverride;
    }
    return Math.max(50, maxCutoff);
  }, [selectedCutoffOverride, sessionNumbers.length]);

  const setSessionCutoffIndex = (val: number | ((prev: number) => number)) => {
    if (typeof val === 'function') {
      setSelectedCutoffOverride(val(sessionCutoffIndex));
    } else {
      setSelectedCutoffOverride(val);
    }
  };

  // Selected cutoff evaluation record
  const selectedSessionRecord: RevealedCutoffRecord | null = useMemo(() => {
    if (sessionEvaluationHistory.length === 0) return null;
    return (
      sessionEvaluationHistory.find((r) => r.cutoffIndex === sessionCutoffIndex) ||
      sessionEvaluationHistory[sessionEvaluationHistory.length - 1]
    );
  }, [sessionEvaluationHistory, sessionCutoffIndex]);

  // Pre-spin inference calculation for inspected cutoff
  const selectedCutoffInference: CutoffInferenceResult | null = useMemo(() => {
    if (
      sessionNumbers.length < 51 ||
      sessionCutoffIndex < 50 ||
      sessionCutoffIndex >= sessionNumbers.length
    ) {
      return null;
    }
    try {
      return calculateHistoricalCutoffInference(sessionNumbers, sessionCutoffIndex, marginThreshold);
    } catch {
      return null;
    }
  }, [sessionNumbers, sessionCutoffIndex, marginThreshold]);

  // ── 7. OFFLINE TESTING SANDBOX STATE ──────────────────────────────────────
  const [sandboxText, setSandboxText] = useState<string>(SAMPLE_HOLDOUT_100);
  const [isSandboxGenerating, setIsSandboxGenerating] = useState<boolean>(false);
  const [hasSandboxGenerated, setHasSandboxGenerated] = useState<boolean>(false);
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [sandboxCutoffIndex, setSandboxCutoffIndex] = useState<number>(50);
  const [sandboxRevealed, setSandboxRevealed] = useState<boolean>(false);
  const [sandboxRevealRecord, setSandboxRevealRecord] = useState<RevealedCutoffRecord | null>(null);
  const [sandboxHistory, setSandboxHistory] = useState<RevealedCutoffRecord[]>([]);

  const sandboxParse = useMemo(() => {
    return parseAndValidateSpinSequence(sandboxText);
  }, [sandboxText]);

  useEffect(() => {
    if (sandboxParse.validSpins.length >= 51) {
      if (sandboxCutoffIndex < 50) setSandboxCutoffIndex(50);
      else if (sandboxCutoffIndex >= sandboxParse.validSpins.length) {
        setSandboxCutoffIndex(sandboxParse.validSpins.length - 1);
      }
    }
  }, [sandboxParse.validSpins.length, sandboxCutoffIndex]);

  const handleSandboxGenerate = () => {
    setSandboxError(null);
    if (sandboxParse.validSpins.length < 51) {
      setSandboxError(
        `Sandbox requires at least 51 spins (50 warmup + 1 target observation). Currently parsed: ${sandboxParse.validSpins.length}`
      );
      return;
    }
    setIsSandboxGenerating(true);
    setTimeout(() => {
      setIsSandboxGenerating(false);
      setHasSandboxGenerated(true);
      setSandboxRevealed(false);
      setSandboxRevealRecord(null);
    }, 200);
  };

  const sandboxCutoffInference = useMemo(() => {
    if (
      !hasSandboxGenerated ||
      !sandboxParse.isValid ||
      sandboxCutoffIndex < 50 ||
      sandboxCutoffIndex >= sandboxParse.validSpins.length
    ) {
      return null;
    }
    try {
      return calculateHistoricalCutoffInference(
        sandboxParse.validSpins,
        sandboxCutoffIndex,
        marginThreshold
      );
    } catch {
      return null;
    }
  }, [hasSandboxGenerated, sandboxParse, sandboxCutoffIndex, marginThreshold]);

  const handleSandboxReveal = () => {
    if (!sandboxCutoffInference) return;
    const record = evaluateRevealedCutoff(sandboxCutoffInference);
    setSandboxRevealed(true);
    setSandboxRevealRecord(record);
    setSandboxHistory((prev) => {
      const exists = prev.some(
        (r) => r.cutoffIndex === record.cutoffIndex && r.featureHash === record.featureHash
      );
      if (exists) return prev;
      return [record, ...prev];
    });
  };

  // ── CSV EXPORT HELPER ─────────────────────────────────────────────────────
  const exportHistoryToCSV = (records: RevealedCutoffRecord[], filename: string) => {
    if (records.length === 0) return;
    const header = [
      'cutoff_index',
      'spin_number',
      'actual_pocket',
      'actual_color',
      'lr_verdict',
      'lr_p_red',
      'lr_brier',
      'nb_verdict',
      'nb_p_red',
      'nb_brier',
      'gbdt_verdict',
      'gbdt_p_red',
      'gbdt_brier',
      'feature_hash',
      'timestamp',
    ].join(',');

    const rows = records.map((r) =>
      [
        r.cutoffIndex,
        r.spinNumber,
        r.actualPocket,
        r.actualColor,
        r.evaluations.logistic_regression.verdict,
        r.evaluations.logistic_regression.brierError,
        r.evaluations.gaussian_naive_bayes.verdict,
        r.evaluations.gaussian_naive_bayes.brierError,
        r.evaluations.gradient_boosted_trees.verdict,
        r.evaluations.gradient_boosted_trees.brierError,
        `"${r.featureHash}"`,
        r.timestamp,
      ].join(',')
    );

    const csvContent = [header, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  // ── VISUAL STYLING HELPERS ────────────────────────────────────────────────
  const getOutcomeBadgeClass = (color: 'RED' | 'BLACK' | 'ZERO' | string) => {
    switch (color) {
      case 'RED':
        return 'bg-red-600/30 text-red-300 border border-red-500/60 font-black';
      case 'BLACK':
        return 'bg-slate-950 text-slate-100 border border-slate-700 font-black';
      case 'ZERO':
      default:
        return 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/60 font-bold';
    }
  };

  const getPredictedCardStyle = (predictedClass: string) => {
    switch (predictedClass) {
      case 'RED':
        return 'bg-red-950/85 text-red-200 border-2 border-red-500 shadow-2xl shadow-red-950/80';
      case 'BLACK':
        return 'bg-slate-950 text-slate-100 border-2 border-slate-700 shadow-2xl shadow-black/80';
      case 'NO_SIGNAL':
      default:
        return 'bg-slate-900/90 text-slate-400 border border-slate-700 font-semibold';
    }
  };

  const getPredictedClassBadgeClass = (predictedClass: string) => {
    switch (predictedClass) {
      case 'RED':
        return 'bg-red-600/30 text-red-300 border-2 border-red-500/70 font-black shadow-md shadow-red-950/40';
      case 'BLACK':
        return 'bg-slate-950 text-slate-100 border-2 border-slate-700 font-black shadow-md shadow-slate-950/60';
      case 'NO_SIGNAL':
      default:
        return 'bg-slate-800/80 text-slate-400 border border-slate-700 font-semibold';
    }
  };

  const renderVerdictProminent = (verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' | 'ABSTAINED') => {
    switch (verdict) {
      case 'HIT':
        return (
          <span id="ml-latest-verdict" className="inline-flex items-center gap-1.5 text-base font-black text-emerald-400 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>HIT</span>
          </span>
        );
      case 'MISS':
        return (
          <span id="ml-latest-verdict" className="inline-flex items-center gap-1.5 text-base font-black text-rose-400 px-3 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30">
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>MISS</span>
          </span>
        );
      case 'ZERO_LOSS':
        return (
          <span id="ml-latest-verdict" className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-300 px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-500/30">
            <AlertCircle className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span>ZERO (MISS)</span>
          </span>
        );
      case 'ABSTAINED':
      default:
        return (
          <span id="ml-latest-verdict" className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700">
            <MinusCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>NO SIGNAL</span>
          </span>
        );
    }
  };

  return (
    <div className="bg-slate-900 border-2 border-indigo-500/50 rounded-xl p-5 shadow-2xl text-slate-100 mb-6 relative">
      {/* ── TOP BANNER (Matching Color Phase-3 Header) ──────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/40">
            <BrainCircuit className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-slate-100">
                ML Color Probability Prediction Engine
              </h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                v1.0 (PRO)
              </span>
              <span className="px-2 py-0.5 text-xs font-mono font-bold rounded bg-indigo-950 text-indigo-300 border border-indigo-500/50">
                ACTUAL HISTORICAL SPINS
              </span>
              <span className="px-2 py-0.5 text-xs font-mono rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                STORE SYNCED
              </span>
              {sessionSpinAnalysis.isMonotonic && (
                <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  CHRONOLOGICAL INTEGRITY VERIFIED
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Session:{' '}
                <strong className="font-mono text-slate-300">
                  {activeSession?.name || 'Main Session'} ({currentSessionKey})
                </strong>
              </span>
              <span>•</span>
              <span>
                Historical Spins: <strong className="text-indigo-300 font-mono">{sessionNumbers.length} spins</strong>
              </span>
              <span>•</span>
              <span>
                Look-Ahead Invariant:{' '}
                <strong className="text-emerald-400 font-mono">Strictly T-1 Causal</strong>
              </span>
              <span>•</span>
              <span>
                Model Health: <strong className="text-blue-400 font-mono">{modelState}</strong>
              </span>
            </p>
          </div>
        </div>

        {/* Header Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Model Selector Tabs */}
          <div className="flex items-center border border-slate-700 bg-slate-950 rounded-lg p-0.5 text-xs">
            {(
              [
                { id: 'logistic_regression', label: 'Logistic Reg (L2)' },
                { id: 'gaussian_naive_bayes', label: 'Naive Bayes' },
                { id: 'gradient_boosted_trees', label: 'GBDT (Trees)' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                id={`ml-btn-model-${m.id}`}
                onClick={() => setActiveModelId(m.id)}
                className={`px-2.5 py-1.5 rounded-md font-semibold transition ${
                  activeModelId === m.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {sessionEvaluationHistory.length > 0 && (
            <button
              onClick={() =>
                exportHistoryToCSV(
                  sessionEvaluationHistory,
                  `ml_session_evaluations_${currentSessionKey}_${Date.now()}.csv`
                )
              }
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium transition"
              title="Export historical evaluation CSV"
            >
              <Download className="w-3.5 h-3.5 text-indigo-400" /> CSV Export
            </button>
          )}

          {/* Mode Switcher */}
          <div className="flex items-center border border-slate-700 rounded-lg overflow-hidden text-xs">
            <button
              onClick={() => setActiveMode('session_sync')}
              className={`px-3 py-1.5 font-medium transition ${
                activeMode === 'session_sync'
                  ? 'bg-indigo-600/40 text-indigo-200 border-b-2 border-indigo-400'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Live Sync
            </button>
            <button
              onClick={() => setActiveMode('manual_sandbox')}
              className={`px-3 py-1.5 font-medium transition ${
                activeMode === 'manual_sandbox'
                  ? 'bg-indigo-600/40 text-indigo-200 border-b-2 border-indigo-400'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Sandbox
            </button>
          </div>
        </div>
      </div>

      {/* ── METRIC COUNTERS STRIP (8 Cards with Streaks) ───────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 my-4">
        {/* Card 1: Target Spin */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold block">Target Spin</span>
          <div id="ml-next-target-spin" className="text-xl font-mono font-black text-indigo-400">
            #{sealedUpcomingState.isReady ? sealedUpcomingState.upcomingSpinNumber : sessionNumbers.length + 1}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">Upcoming Spin</span>
        </div>

        {/* Card 2: Spins Used */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold block">Spins Used</span>
          <div id="ml-next-spins-used" className="text-xl font-mono font-bold text-slate-200">
            {sessionNumbers.length}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">Pre-Spin History</span>
        </div>

        {/* Card 3: Completed Evaluations */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold block">Evaluations</span>
          <div className="text-xl font-mono font-bold text-slate-200">
            {sessionEvaluationHistory.length}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">Walk-Forward</span>
        </div>

        {/* Card 4: Active Model Accuracy */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-indigo-500/30">
          <span className="text-[11px] text-indigo-300 uppercase font-semibold truncate block">
            {MODEL_DISPLAY_NAMES[activeModelId]}
          </span>
          <div id="ml-stat-accuracy" className="text-xl font-mono font-black text-indigo-300">
            {activeModelMetrics ? `${activeModelMetrics.accuracy.toFixed(1)}%` : '0.0%'}
          </div>
          <span className="text-[10px] text-slate-400 font-mono">Cumulative Acc</span>
        </div>

        {/* Card 5: Total HIT */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-emerald-500/30">
          <span className="text-[11px] text-emerald-400 uppercase font-semibold block">Total HIT</span>
          <div id="ml-stat-total-hit" className="text-xl font-mono font-black text-emerald-400">
            {activeModelMetrics ? activeModelMetrics.hits : 0}
          </div>
          <span className="text-[10px] text-emerald-400/80 font-mono">Correct Inferences</span>
        </div>

        {/* Card 6: Total MISS */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-rose-500/30">
          <span className="text-[11px] text-rose-400 uppercase font-semibold block">Total MISS</span>
          <div id="ml-stat-total-miss" className="text-xl font-mono font-black text-rose-400">
            {activeModelMetrics ? activeModelMetrics.misses : 0}
          </div>
          <span className="text-[10px] text-rose-400/80 font-mono">Misclassifications</span>
        </div>

        {/* Card 7: Longest HIT Streak */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-emerald-500/40">
          <span className="text-[11px] text-emerald-300 uppercase font-semibold block flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-emerald-400" />
            Longest HIT Streak
          </span>
          <div id="ml-stat-hit-streak" className="text-xl font-mono font-black text-emerald-400">
            {streakStats.maxHitStreak}
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            Current: <strong className="text-emerald-300">{streakStats.currentHitStreak}</strong> in a row
          </span>
        </div>

        {/* Card 8: Longest MISS Streak */}
        <div className="bg-slate-800/80 p-3 rounded-lg border border-rose-500/40">
          <span className="text-[11px] text-rose-300 uppercase font-semibold block">
            Longest MISS Streak
          </span>
          <div id="ml-stat-miss-streak" className="text-xl font-mono font-black text-rose-400">
            {streakStats.maxMissStreak}
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            Current: <strong className="text-rose-300">{streakStats.currentMissStreak}</strong> in a row
          </span>
        </div>
      </div>

      {/* Error notification if any */}
      {initError && (
        <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{initError}</span>
        </div>
      )}

      {/* ── LIVE SESSION SYNC VIEW ─────────────────────────────────────────── */}
      {activeMode === 'session_sync' && (
        <div className="space-y-5">
          {/* REQUIREMENT 13: CLEAR STATUS WHEN INSUFFICIENT DATA EXISTS (< 50 SPINS) */}
          {sessionNumbers.length < 50 && (
            <div className="p-8 rounded-xl bg-slate-950/80 border border-dashed border-amber-500/40 text-center space-y-3">
              <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-amber-300">
                Awaiting 50-Spin Warmup Window ({sessionNumbers.length} / 50 Spins Recorded)
              </h3>
              <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                Statistical feature extraction requires at least 50 observations for multi-window color shares
                (w5, w10, w20, w30, w50), 1st- and 2nd-order Markov transition matrices, and streak dynamics.
                Enter <strong className="text-amber-300 font-bold">{50 - sessionNumbers.length} more spin(s)</strong> to
                generate the first pre-spin prediction.
              </p>
              {/* Warmup Progress Bar */}
              <div className="max-w-md mx-auto pt-2 space-y-1.5">
                <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden border border-slate-700">
                  <div
                    className="bg-indigo-500 h-2.5 transition-all duration-300"
                    style={{ width: `${Math.min(100, (sessionNumbers.length / 50) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] font-mono text-slate-500">
                  <span>0 spins</span>
                  <span>{((sessionNumbers.length / 50) * 100).toFixed(0)}% Warmup Complete</span>
                  <span>50 spins</span>
                </div>
              </div>
            </div>
          )}

          {/* MAIN PREDICTION & EVALUATION INTERFACE (WHEN >= 50 SPINS EXIST) */}
          {sessionNumbers.length >= 50 && (
            <div className="space-y-5">
              {/* ── 1. PROMINENT SPLIT: NEXT PREDICTION (LEFT) + LATEST EVALUATION (RIGHT) ── */}
              <div className="bg-indigo-950/40 border border-indigo-500/50 rounded-xl p-5 shadow-inner space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-indigo-500/20">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-indigo-400" />
                    <div>
                      <span className="text-sm font-bold text-indigo-200 uppercase tracking-wide block">
                        Live Roulette ML Color Probability Prediction
                      </span>
                      <span className="text-xs text-slate-400 font-mono">
                        Target Spin #{sealedUpcomingState.upcomingSpinNumber} • Pre-Spin Cutoff #{sessionNumbers.length} (Strictly T-1)
                      </span>
                    </div>
                  </div>

                  {/* Status Badges */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-[11px] font-mono font-bold text-indigo-300">
                      Active Model: {MODEL_DISPLAY_NAMES[activeModelId]}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-[11px] font-mono font-bold text-emerald-400 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Automatic Real-Time Updating Active
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                  {/* ── LEFT COLUMN: PROMINENT NEXT PRE-SPIN COLOR PREDICTION (Spin #N+1) ── */}
                  <div className="md:col-span-6 bg-slate-900/95 border border-indigo-500/40 rounded-xl p-6 text-center flex flex-col justify-between space-y-4 shadow-lg">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-indigo-400" />
                        Next Pre-Spin Prediction (Spin #{sealedUpcomingState.upcomingSpinNumber})
                      </span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-semibold">
                        {MODEL_DISPLAY_NAMES[activeModelId]}
                      </span>
                    </div>

                    {upcomingInference ? (
                      <div className="space-y-4 my-auto py-2">
                        {/* Class RED in large RED card, Class BLACK in large BLACK card */}
                        <div
                          id="ml-next-predicted-card"
                          className={`text-4xl font-black py-6 px-8 rounded-2xl tracking-wider inline-block min-w-[240px] transition-all transform scale-100 ${getPredictedCardStyle(
                            upcomingInference.predictedClass
                          )}`}
                        >
                          {upcomingInference.predictedClass === 'NO_SIGNAL'
                            ? 'NO SIGNAL'
                            : `CLASS ${upcomingInference.predictedClass}`}
                        </div>

                        {/* Probabilities & Confidence below predicted class */}
                        <div className="space-y-2.5 pt-2 max-w-sm mx-auto">
                          <div className="flex justify-between items-center text-xs font-mono">
                            <span className="text-slate-400">Calibrated Class Confidence:</span>
                            <strong id="ml-next-confidence" className="text-lg font-bold text-indigo-300">
                              {(Math.max(upcomingInference.pRed, upcomingInference.pBlack) * 100).toFixed(1)}%
                            </strong>
                          </div>

                          {/* Dual Probability Visual Progress Bar */}
                          <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden flex border border-slate-700">
                            <div
                              className="bg-red-500 h-3 transition-all"
                              style={{ width: `${upcomingInference.pRed * 100}%` }}
                              title={`P(RED): ${(upcomingInference.pRed * 100).toFixed(1)}%`}
                            />
                            <div
                              className="bg-slate-950 border-l border-slate-700 h-3 transition-all"
                              style={{ width: `${upcomingInference.pBlack * 100}%` }}
                              title={`P(BLACK): ${(upcomingInference.pBlack * 100).toFixed(1)}%`}
                            />
                          </div>

                          <div className="flex justify-between text-xs font-mono">
                            <span id="ml-next-p-red">
                              P(RED): <strong className="text-red-400 font-bold">{(upcomingInference.pRed * 100).toFixed(1)}%</strong>
                            </span>
                            <span id="ml-next-p-black">
                              P(BLACK): <strong className="text-slate-200 font-bold">{(upcomingInference.pBlack * 100).toFixed(1)}%</strong>
                            </span>
                          </div>

                          <div className="flex justify-between text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-800">
                            <span>Decision Margin: <strong>{(upcomingInference.margin * 100).toFixed(2)}%</strong></span>
                            <span>Threshold: <strong>{(marginThreshold * 100).toFixed(1)}%</strong></span>
                          </div>

                          <div className="pt-2 text-[11px] font-mono text-emerald-400 bg-slate-950/60 p-2 rounded-lg border border-slate-800 text-left space-y-0.5">
                            <div className="flex justify-between">
                              <span className="text-slate-400">Pre-Spin History:</span>
                              <strong className="text-slate-200">{sealedUpcomingState.warmupCount} spins (#1..#{sessionNumbers.length})</strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">Feature Hash:</span>
                              <strong className="text-indigo-300">{sealedUpcomingState.featureHash}</strong>
                            </div>
                            <div className="text-[10px] text-slate-400 pt-1 text-center">
                              Snapshot frozen for Spin #{sealedUpcomingState.upcomingSpinNumber}. Will evaluate upon entry.
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="py-8 px-4 bg-slate-950/60 rounded-xl border border-dashed border-slate-700 text-center space-y-2 my-auto">
                        <Activity className="w-8 h-8 text-slate-500 mx-auto" />
                        <div className="text-sm font-bold text-slate-300">Computing Next Pre-Spin Forecast...</div>
                      </div>
                    )}
                  </div>

                  {/* ── RIGHT COLUMN: LATEST EVALUATION RESULT (Spin #N) ── */}
                  <div className="md:col-span-6 bg-slate-900/95 border border-slate-800 rounded-xl p-6 text-center flex flex-col justify-between space-y-4 shadow-lg">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">
                        Latest Historical Evaluation (Spin #{selectedSessionRecord ? selectedSessionRecord.spinNumber : sessionNumbers.length})
                      </span>
                      {selectedSessionRecord && (
                        <span className="text-[11px] font-mono text-slate-400">
                          Cutoff #{selectedSessionRecord.cutoffIndex}
                        </span>
                      )}
                    </div>

                    {selectedSessionRecord && selectedCutoffInference ? (
                      <div className="space-y-4 my-auto py-2">
                        {/* Comparison: Predicted vs Actual */}
                        <div className="flex items-center justify-center gap-4">
                          <div className="text-center">
                            <span className="text-[10px] text-slate-400 uppercase block font-mono">Pre-Spin Prediction</span>
                            <div
                              className={`inline-block px-4 py-2 rounded-xl text-sm font-black mt-1 ${getPredictedCardStyle(
                                selectedCutoffInference.inferences[activeModelId].predictedClass
                              )}`}
                            >
                              CLASS {selectedCutoffInference.inferences[activeModelId].predictedClass}
                            </div>
                          </div>

                          <span className="text-slate-600 font-bold text-xl">vs</span>

                          <div className="text-center">
                            <span className="text-[10px] text-slate-400 uppercase block font-mono">Actual Outcome</span>
                            <div
                              id="ml-latest-actual"
                              className={`inline-block px-4 py-2 rounded-xl text-sm font-black mt-1 ${getOutcomeBadgeClass(
                                selectedSessionRecord.actualColor
                              )}`}
                            >
                              Pocket {selectedSessionRecord.actualPocket} ({selectedSessionRecord.actualColor})
                            </div>
                          </div>
                        </div>

                        {/* Prominent HIT or MISS Badge */}
                        <div className="pt-2">
                          <div className="flex items-center justify-center">
                            {renderVerdictProminent(selectedSessionRecord.evaluations[activeModelId].verdict)}
                          </div>
                          <span className="text-xs font-mono text-slate-400 block mt-2">
                            Model Confidence: <strong>{(Math.max(selectedCutoffInference.inferences[activeModelId].pRed, selectedCutoffInference.inferences[activeModelId].pBlack) * 100).toFixed(1)}%</strong>
                            {' • '}
                            Brier Error: <strong>{selectedSessionRecord.evaluations[activeModelId].brierError.toFixed(4)}</strong>
                          </span>
                        </div>

                        {/* Historical Scrubber Controls */}
                        <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
                          <button
                            onClick={() => setSessionCutoffIndex((prev) => Math.max(50, prev - 1))}
                            disabled={sessionCutoffIndex <= 50}
                            className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 border border-slate-700"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" /> Prev Spin
                          </button>

                          <span className="text-[11px] font-mono text-slate-400">
                            Inspecting Spin #{selectedSessionRecord.spinNumber} of {sessionNumbers.length}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                setSessionCutoffIndex((prev) =>
                                  Math.min(sessionNumbers.length - 1, prev + 1)
                                )
                              }
                              disabled={sessionCutoffIndex >= sessionNumbers.length - 1}
                              className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 border border-slate-700"
                            >
                              Next Spin <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setSelectedCutoffOverride(null)}
                              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-indigo-600/40 text-indigo-200 border border-indigo-500/40 hover:bg-indigo-600/60"
                            >
                              Latest
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="py-8 px-4 bg-slate-950/60 rounded-xl border border-dashed border-slate-700 text-center my-auto">
                        <Eye className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                        <span className="text-xs text-slate-400 block font-medium">Awaiting first completed evaluation</span>
                        <span className="text-[11px] text-slate-500 block mt-1">
                          Record Spin #{sessionNumbers.length + 1} to evaluate the active prediction
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* ── 3-MODEL COMPARISON ROW FOR UPCOMING SPIN #(N+1) ── */}
                {sealedUpcomingState.isReady && sealedUpcomingState.inferences && (
                  <div className="pt-2 border-t border-indigo-500/20 space-y-2">
                    <span className="text-xs uppercase font-bold text-indigo-300 tracking-wider block">
                      3-Model Next-Spin Probability Comparison (Spin #{sealedUpcomingState.upcomingSpinNumber})
                    </span>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).map(
                        (mId) => {
                          const inf = sealedUpcomingState.inferences![mId];
                          const mAcc = sessionCumulativeMetrics.models[mId].accuracy;
                          const isCurrentActive = activeModelId === mId;

                          return (
                            <div
                              key={mId}
                              onClick={() => setActiveModelId(mId)}
                              className={`p-3 rounded-xl border cursor-pointer transition-all ${
                                isCurrentActive
                                  ? 'bg-slate-900 border-indigo-500 shadow-lg shadow-indigo-950/50'
                                  : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                                <span className="text-xs font-bold text-slate-200">{inf.modelName}</span>
                                <span className="text-[10px] font-mono text-emerald-400 font-bold">
                                  Acc: {mAcc.toFixed(1)}%
                                </span>
                              </div>
                              <div className="pt-2 flex items-center justify-between">
                                <span
                                  className={`px-3 py-1 rounded-lg text-xs font-black ${getPredictedClassBadgeClass(
                                    inf.predictedClass
                                  )}`}
                                >
                                  {inf.predictedClass}
                                </span>
                                <div className="text-right text-[11px] font-mono">
                                  <div className="text-slate-300">
                                    <span className="text-red-400">{(inf.pRed * 100).toFixed(1)}% R</span> /{' '}
                                    <span className="text-slate-200">{(inf.pBlack * 100).toFixed(1)}% B</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    Conf: {(Math.max(inf.pRed, inf.pBlack) * 100).toFixed(1)}%
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* ── RECENT COMPLETED HISTORICAL EVALUATIONS LEDGER ────────────── */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <FileCheck className="w-4 h-4 text-indigo-400" />
                    Completed Evaluation Ledger ({sessionEvaluationHistory.length} Cutoffs Verified)
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Latest evaluations first • Click any row to inspect historical pre-spin cutoff
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-800/80 text-[10px] text-slate-300 uppercase font-mono border-b border-slate-700">
                      <tr>
                        <th className="py-2.5 px-3">Cutoff</th>
                        <th className="py-2.5 px-3">Target Spin</th>
                        <th className="py-2.5 px-3">Actual Outcome</th>
                        <th className="py-2.5 px-3 text-center">Predicted Class</th>
                        <th className="py-2.5 px-3 text-center">Verdict</th>
                        <th className="py-2.5 px-3 text-center">Confidence</th>
                        <th className="py-2.5 px-3 text-center">Model Name</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {sessionEvaluationHistory
                        .slice()
                        .reverse()
                        .slice(0, 10)
                        .map((rec) => {
                          const ev = rec.evaluations[activeModelId];
                          const isSelected = sessionCutoffIndex === rec.cutoffIndex;
                          return (
                            <tr
                              key={rec.id}
                              onClick={() => setSessionCutoffIndex(rec.cutoffIndex)}
                              className={`hover:bg-slate-800/40 cursor-pointer transition-colors ${
                                isSelected ? 'bg-indigo-950/60 font-semibold' : ''
                              }`}
                            >
                              <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                                #{rec.cutoffIndex}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-200">
                                Spin #{rec.spinNumber}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${getOutcomeBadgeClass(
                                    rec.actualColor
                                  )}`}
                                >
                                  Pocket {rec.actualPocket} ({rec.actualColor})
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${getPredictedClassBadgeClass(
                                    ev.predictedClass
                                  )}`}
                                >
                                  {ev.predictedClass}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {ev.verdict === 'HIT' ? (
                                  <span className="text-emerald-400 font-bold text-[11px]">HIT</span>
                                ) : ev.verdict === 'MISS' ? (
                                  <span className="text-rose-400 font-bold text-[11px]">MISS</span>
                                ) : ev.verdict === 'ZERO_LOSS' ? (
                                  <span className="text-purple-400 font-bold text-[11px]">ZERO (MISS)</span>
                                ) : (
                                  <span className="text-slate-400 text-[11px]">ABSTAIN</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center text-slate-300">
                                Brier: {ev.brierError.toFixed(4)}
                              </td>
                              <td className="py-2.5 px-3 text-center text-slate-400 text-[11px]">
                                {MODEL_DISPLAY_NAMES[activeModelId]}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ── COLLAPSIBLE ADVANCED DETAILS & CALIBRATION METRICS SECTION ─ */}
              <div className="pt-2">
                <button
                  onClick={() => setShowAdvancedDetails((prev) => !prev)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-bold text-indigo-300 flex items-center justify-between transition shadow-sm"
                >
                  <span className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-indigo-400" />
                    <span>
                      Advanced Technical Details, 10 Feature Values, Probabilities &amp; Calibration Metrics
                    </span>
                  </span>
                  <span className="text-slate-400 flex items-center gap-1 font-mono text-[11px]">
                    {showAdvancedDetails ? (
                      <>
                        <span>Hide Details</span>
                        <ChevronUp className="w-4 h-4 text-indigo-400" />
                      </>
                    ) : (
                      <>
                        <span>Show Details</span>
                        <ChevronDown className="w-4 h-4 text-indigo-400" />
                      </>
                    )}
                  </span>
                </button>

                {/* Collapsible Content */}
                {showAdvancedDetails && (
                  <div className="mt-3 p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-4">
                    {/* Probabilities & Brier / LogLoss Details for Selected Cutoff */}
                    {selectedCutoffInference && selectedSessionRecord && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-slate-300 font-semibold uppercase tracking-wider">
                          <span>
                            Inspected Cutoff #{selectedCutoffInference.cutoffIndex} (Spin #{selectedCutoffInference.targetSpinNumber}): Detailed Probabilities &amp; Loss
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            Threshold: {(marginThreshold * 100).toFixed(1)}%
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {(
                            [
                              'logistic_regression',
                              'gaussian_naive_bayes',
                              'gradient_boosted_trees',
                            ] as const
                          ).map((mId) => {
                            const inf = selectedCutoffInference.inferences[mId];
                            const evalRec = selectedSessionRecord.evaluations[mId];
                            const mStats = sessionCumulativeMetrics.models[mId];

                            return (
                              <div
                                key={mId}
                                className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2 text-xs font-mono"
                              >
                                <div className="flex items-center justify-between font-bold text-slate-200">
                                  <span>{inf.modelName}</span>
                                  <span className="text-[10px] text-slate-400">
                                    Brier: {evalRec.brierError.toFixed(4)}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-center p-2 rounded bg-slate-950">
                                  <div>
                                    <span className="text-[10px] text-red-400 block font-semibold">
                                      P(RED)
                                    </span>
                                    <span className="text-sm font-bold text-red-300">
                                      {(inf.pRed * 100).toFixed(2)}%
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-slate-400 block font-semibold">
                                      P(BLACK)
                                    </span>
                                    <span className="text-sm font-bold text-slate-200">
                                      {(inf.pBlack * 100).toFixed(2)}%
                                    </span>
                                  </div>
                                </div>

                                <div className="text-[10px] text-slate-400 space-y-0.5 pt-1 border-t border-slate-800">
                                  <div className="flex justify-between">
                                    <span>Mean Brier:</span>
                                    <strong className="text-slate-200">{mStats.meanBrier.toFixed(4)}</strong>
                                  </div>
                                  <div className="flex justify-between">
                                    <span>Mean Log Loss:</span>
                                    <strong className="text-slate-200">{mStats.meanLogLoss.toFixed(4)}</strong>
                                  </div>
                                  <div className="flex justify-between">
                                    <span>Wilson 95% CI:</span>
                                    <strong className="text-indigo-300">
                                      [{mStats.wilsonCi95[0]}%, {mStats.wilsonCi95[1]}%]
                                    </strong>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 10-Feature Vector Display for Upcoming Spin */}
                    {sealedUpcomingState.isReady && sealedUpcomingState.features && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-800">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span className="font-semibold uppercase tracking-wider flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-indigo-400" />
                            10 Pre-Spin Extracted Features (Spins 0 to {sessionNumbers.length - 1} Preceding Spin #{sealedUpcomingState.upcomingSpinNumber})
                          </span>
                          <span className="font-mono text-[10px]">
                            Hash: <code className="text-indigo-300">{sealedUpcomingState.featureHash}</code>
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-1.5">
                          {Object.entries(sealedUpcomingState.features).map(([key, val]) => (
                            <div
                              key={key}
                              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-center"
                            >
                              <span className="text-[9px] font-mono uppercase text-slate-400 block truncate">
                                {key}
                              </span>
                              <span
                                className={`text-xs font-mono font-bold block mt-0.5 ${
                                  val > 0.05
                                    ? 'text-red-400'
                                    : val < -0.05
                                    ? 'text-slate-300'
                                    : 'text-slate-400'
                                }`}
                              >
                                {val > 0 ? `+${val.toFixed(3)}` : val.toFixed(3)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Margin Threshold Calibration Slider */}
                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span className="font-semibold uppercase tracking-wider">
                          Decision Margin Threshold (|P - 50%|):
                        </span>
                        <span className="font-mono text-indigo-300 font-bold">
                          {(marginThreshold * 100).toFixed(1)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.0}
                        max={0.1}
                        step={0.005}
                        value={marginThreshold}
                        onChange={(e) => setMarginThreshold(parseFloat(e.target.value))}
                        className="w-full accent-indigo-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                      />
                    </div>

                    {/* Reference Model Benchmark Calibration Cards */}
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                        Offline Model Calibration Benchmark Parameters
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1 text-xs">
                          <div className="font-bold text-slate-200">Logistic Regression (v1.0 L2)</div>
                          <p className="text-[10px] text-slate-400">
                            Benchmark spins 50–1021. Holdout Acc: <strong className="text-emerald-400">50.15%</strong> (Brier: 0.2532, LogLoss: 0.6997).
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1 text-xs">
                          <div className="font-bold text-slate-200">Gaussian Naive Bayes (v1.0 PDF)</div>
                          <p className="text-[10px] text-slate-400">
                            Benchmark spins 50–1021. Holdout Acc: <strong className="text-emerald-400">50.81%</strong> (Brier: 0.2539, LogLoss: 0.7013).
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1 text-xs">
                          <div className="font-bold text-slate-200">Gradient Boosted Trees (10 Stumps)</div>
                          <p className="text-[10px] text-slate-400">
                            Benchmark spins 50–1021. Holdout Acc: <strong className="text-emerald-400">51.72%</strong> (Brier: 0.2498, LogLoss: 0.6928).
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── OPTIONAL OFFLINE TESTING SANDBOX MODE ──────────────────────────── */}
      {activeMode === 'manual_sandbox' && (
        <div className="space-y-4 pt-2 border-t border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Database className="w-3.5 h-3.5 text-indigo-400" />
                Offline Historical Spin Sequence (Comma-Separated 0 to 36)
              </label>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Isolated sandbox for offline research verification. Does not affect live session records.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => {
                  setSandboxText(SAMPLE_HOLDOUT_100);
                  setHasSandboxGenerated(false);
                }}
                className="px-2.5 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
              >
                Holdout (100)
              </button>
              <button
                onClick={() => {
                  setSandboxText(SAMPLE_VAL_100);
                  setHasSandboxGenerated(false);
                }}
                className="px-2.5 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
              >
                Validation (100)
              </button>
              <button
                onClick={() => {
                  setSandboxText(SAMPLE_BENCHMARK_1671);
                  setHasSandboxGenerated(false);
                }}
                className="px-2.5 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
              >
                Benchmark (1,671)
              </button>
            </div>
          </div>

          <textarea
            rows={3}
            value={sandboxText}
            onChange={(e) => {
              setSandboxText(e.target.value);
              setHasSandboxGenerated(false);
            }}
            placeholder="e.g. 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27..."
            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-300">
                Parsed Valid Spins:{' '}
                <strong
                  className={
                    sandboxParse.validSpins.length >= 51
                      ? 'text-emerald-400 font-mono'
                      : 'text-amber-400 font-mono'
                  }
                >
                  {sandboxParse.validSpins.length}
                </strong>
              </span>
              <span className="text-slate-500">•</span>
              <span className="text-red-400 font-mono">Red: {sandboxParse.redCount}</span>
              <span className="text-slate-400 font-mono">Black: {sandboxParse.blackCount}</span>
              <span className="text-emerald-400 font-mono">Zero: {sandboxParse.zeroCount}</span>
            </div>

            <button
              onClick={handleSandboxGenerate}
              disabled={isSandboxGenerating || sandboxParse.validSpins.length < 51}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-lg transition shadow-lg shadow-indigo-600/30 flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Generate Offline Predictions</span>
            </button>
          </div>

          {sandboxError && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{sandboxError}</span>
            </div>
          )}

          {hasSandboxGenerated && sandboxCutoffInference && (
            <div className="p-4 rounded-xl bg-indigo-950/40 border border-indigo-500/40 space-y-4 shadow-inner">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-500/20">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-400" />
                  <span className="text-xs font-bold text-indigo-200 uppercase tracking-wide">
                    Sandbox Pre-Spin Prediction for Spin #{sandboxCutoffInference.targetSpinNumber}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSandboxCutoffIndex((p) => Math.max(50, p - 1))}
                    disabled={sandboxCutoffIndex <= 50}
                    className="px-2 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 border border-slate-700"
                  >
                    Prev
                  </button>
                  <span className="text-xs font-mono text-slate-400">
                    Cutoff #{sandboxCutoffIndex} / {sandboxParse.validSpins.length - 1}
                  </span>
                  <button
                    onClick={() =>
                      setSandboxCutoffIndex((p) =>
                        Math.min(sandboxParse.validSpins.length - 1, p + 1)
                      )
                    }
                    disabled={sandboxCutoffIndex >= sandboxParse.validSpins.length - 1}
                    className="px-2 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 border border-slate-700"
                  >
                    Next
                  </button>
                  {!sandboxRevealed ? (
                    <button
                      onClick={handleSandboxReveal}
                      className="px-3 py-1 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition"
                    >
                      Reveal Outcome
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30">
                      Outcome Revealed
                    </span>
                  )}
                </div>
              </div>

              {/* Sandbox Model Inferences */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).map(
                  (mId) => {
                    const inf = sandboxCutoffInference.inferences[mId];
                    const rev = sandboxRevealRecord?.evaluations[mId];
                    return (
                      <div
                        key={mId}
                        className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2 text-xs"
                      >
                        <div className="font-bold text-slate-200">{inf.modelName}</div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Prediction:</span>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${getPredictedClassBadgeClass(
                              inf.predictedClass
                            )}`}
                          >
                            {inf.predictedClass}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px] font-mono text-slate-400">
                          <span>P(RED): {(inf.pRed * 100).toFixed(1)}%</span>
                          <span>P(BLACK): {(inf.pBlack * 100).toFixed(1)}%</span>
                        </div>
                        {rev && (
                          <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                            <span className="text-slate-400">Verdict:</span>
                            {renderVerdictProminent(rev.verdict)}
                          </div>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
