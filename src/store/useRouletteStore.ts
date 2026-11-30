import { create } from 'zustand';
import { db } from '../db';
import {
  AlgorithmWeights,
  CandidatePrediction,
  CandidateSnapshotRecord,
  CandidateUpdateStatus,
  CanonicalPredictionCycle,
  ConsolidatedEvaluationRecord,
  ConsolidatedPerformanceStats,
  EvaluationTargetFilter,
  PnlConfig,
  PredictionEngineState,
  RouletteSession,
  SpinItem,
  ValidationRun,
  WheelType,
} from '../types/roulette';
import { DEFAULT_WEIGHTS, generateCandidatePrediction } from '../utils/candidateEngine';
import { resolvePrediction } from '../utils/tracking';
import { isValidRouletteNumber } from '../utils/casinoScores';
import {
  computeCandidateSnapshot,
  evaluateSpinAgainstSnapshot,
  recomputeSessionHistory,
  calculateSetRetentionRate,
  calculateStreakDistribution,
  calculateAgreementDistribution,
} from '../utils/candidateTracker';
import { CandidateMethodId } from '../utils/candidateEngineLab';
import { recomputeTheorySessionHistory } from '../utils/theoryTracker';
import {
  TheoryEvaluationRecord,
  TheoryPerformanceStats,
  TheorySnapshotRecord,
} from '../types/theoryPerformance';
import { DEFAULT_PNL_CONFIG, UNCONFIGURED_PNL_CONFIG, computePnlSummaryStats } from '../utils/pnlCalculator';
import {
  computeCanonicalPredictionCycle,
  settleCanonicalPredictionCycle,
  convertCycleToEvaluationRecord,
} from '../utils/canonicalEngine';
import {
  BlindValidationRun,
  createNewBlindValidationRun,
  freezePreSpinValidationSnapshot,
  settleBlindValidationSpin,
  loadBlindValidationRun,
  saveBlindValidationRun,
  exportValidationRunAsJson,
  exportValidationRunAsCsv,
} from '../engine/v2/blindValidation';
import {
  Phase2BlindValidationRun,
  createNewPhase2ValidationRun,
  freezePhase2PreSpinSnapshot,
  settlePhase2ValidationSpin,
  loadPhase2ValidationRun,
  savePhase2ValidationRun,
  exportPhase2ValidationAsJson,
  exportPhase2ValidationAsCsv,
  exportTwoDozenValidationAsCsv,
} from '../engine/v2phase2/phase2BlindValidation';
import {
  TwoDozenPhase3ValidationRun,
  createNewTwoDozenPhase3ValidationRun,
  freezeTwoDozenPhase3PreSpinSnapshot,
  settleTwoDozenPhase3Spin,
  loadTwoDozenPhase3ValidationRun,
  saveTwoDozenPhase3ValidationRun,
  exportTwoDozenPhase3ValidationAsJson,
  exportTwoDozenPhase3ValidationAsCsv,
  exportTwoDozenPhase3SummaryMarkdown,
} from '../engine/twoDozenPhase3';
import {
  ColorValidationRun,
  createNewColorValidationRun,
  freezeColorPreSpinSnapshot,
  settleColorSpin,
  loadColorValidationRun,
  saveColorValidationRun,
  exportColorValidationAsJson,
  exportColorValidationAsCsv,
  exportColorSummaryMarkdown,
  undoColorValidationSettlement,
} from '../engine/colorPrediction';
import {
  ColorP2IntegrityReport,
  ColorP2ValidationRun,
  archiveColorP2RunAsDiagnostic,
  createNewColorPhase2ValidationRun,
  freezeColorPhase2PreSpinCycle,
  settleColorPhase2Spin,
  undoColorPhase2Settlement,
  loadColorPhase2ValidationRun,
  saveColorPhase2ValidationRun,
  loadColorPhase2DiagnosticRun,
  saveColorPhase2DiagnosticRun,
  verifyColorPhase2Integrity,
  exportColorPhase2ValidationAsJson,
  exportColorPhase2ValidationAsCsv,
  exportColorPhase2SummaryMarkdown,
} from '../engine/colorPhase2';
import {
  ColorP3IntegrityReport,
  ColorP3ValidationRun,
  createNewColorPhase3ValidationRun,
  freezeColorPhase3PreSpinCycle,
  settleColorPhase3Spin,
  undoColorPhase3Settlement,
  loadColorPhase3ValidationRun,
  saveColorPhase3ValidationRun,
  verifyColorPhase3Integrity,
  exportColorPhase3ValidationAsJson,
  exportColorPhase3ValidationAsCsv,
  exportColorPhase3SummaryMarkdown,
} from '../engine/colorPhase3';

interface RouletteStore {
  sessions: RouletteSession[];
  activeSessionId: string | null;
  wheelType: WheelType;
  spins: SpinItem[];
  predictions: CandidatePrediction[];
  currentPrediction: CandidatePrediction | null;
  algorithmWeights: AlgorithmWeights;
  windowSize: number;
  isLoading: boolean;
  sidebarOpen: boolean;
  toast: { text: string; type: 'success' | 'error' | 'info' } | null;
  lastSpinTimestamp: number;

  // Candidate Tracker & Activation Lifecycle State
  isAutoModeActive: boolean;
  engineState: PredictionEngineState;
  candidateUpdateStatus: CandidateUpdateStatus;
  latestSnapshot: CandidateSnapshotRecord | null;
  previousSnapshot: CandidateSnapshotRecord | null;
  evaluations: ConsolidatedEvaluationRecord[];
  performanceStats: ConsolidatedPerformanceStats;
  evaluationTargetFilter: EvaluationTargetFilter;
  pnlConfig: PnlConfig;

  // Canonical Single Source of Truth Cycles & Validation Runs
  canonicalCycles: CanonicalPredictionCycle[];
  currentCanonicalCycle: CanonicalPredictionCycle | null;
  activeValidationRun: ValidationRun | null;
  researchReplayCycles: CanonicalPredictionCycle[];

  // Blind Validation System V1 vs V2
  blindValidationRun: BlindValidationRun | null;
  startBlindValidationRun: () => void;
  stopBlindValidationRun: () => void;
  exportBlindValidationRun: (format: 'json' | 'csv') => void;

  // Phase 2 + Two-Dozen Blind Validation System
  phase2ValidationRun: Phase2BlindValidationRun | null;
  startPhase2ValidationRun: () => void;
  stopPhase2ValidationRun: () => void;
  exportPhase2Validation: (format: 'json' | 'csv' | 'twodozen_csv') => void;

  // Two-Dozen Phase 3 Blind Validation System
  twoDozenPhase3Run: TwoDozenPhase3ValidationRun | null;
  startTwoDozenPhase3Run: () => void;
  stopTwoDozenPhase3Run: () => void;
  exportTwoDozenPhase3Validation: (format: 'json' | 'csv' | 'summary_md') => void;

  // Color Prediction Phase 1 Blind Validation System
  colorValidationRun: ColorValidationRun | null;
  startColorValidationRun: () => void;
  stopColorValidationRun: () => void;
  exportColorValidation: (format: 'json' | 'csv' | 'summary_md') => void;

  // Color Phase-2 Blind Validation System
  colorP2ValidationRun: ColorP2ValidationRun | null;
  diagnosticColorP2Run: ColorP2ValidationRun | null;
  startColorP2ValidationRun: () => void;
  stopColorP2ValidationRun: () => void;
  exportColorP2Validation: (format: 'json' | 'csv' | 'summary_md') => void;
  verifyColorP2Integrity: () => ColorP2IntegrityReport | null;

  // Color Phase-3 Research Engine & Blind Validation System
  colorP3ValidationRun: ColorP3ValidationRun | null;
  startColorP3ValidationRun: () => void;
  stopColorP3ValidationRun: () => void;
  exportColorP3Validation: (format: 'json' | 'csv' | 'summary_md') => void;
  verifyColorP3Integrity: () => ColorP3IntegrityReport | null;

  // Spin Processing Lock & Sequential Transaction Queue
  isProcessingSpin: boolean;
  processingMessage: string | null;
  settledSpinKeys: Set<string>;
  systemIntegrityPanelOpen: boolean;

  // Theory-Wise Performance State
  theorySnapshots: Record<CandidateMethodId, TheorySnapshotRecord[]>;
  theoryEvaluations: Record<CandidateMethodId, TheoryEvaluationRecord[]>;
  theoryStats: Record<CandidateMethodId, TheoryPerformanceStats>;

  // Actions
  initializeStore: () => Promise<void>;
  createSession: (name: string, wheelType?: WheelType) => Promise<string>;
  selectSession: (sessionId: string) => Promise<void>;
  renameSession: (sessionId: string, newName: string) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  setWheelType: (wheelType: WheelType) => Promise<void>;
  activatePredictions: () => Promise<boolean>;
  addSpin: (numberStr: string, source?: SpinItem['source']) => Promise<void>;
  processConfirmedSpin: (numberStr: string, source?: SpinItem['source']) => Promise<void>;
  undoLastSpin: () => Promise<void>;
  updateSpin: (spinId: string, newNumber: string) => Promise<void>;
  deleteSpin: (spinId: string) => Promise<void>;
  importSpinsBatch: (numbers: string[], source?: SpinItem['source']) => Promise<void>;
  clearSessionSpins: (resetPnlConfig?: boolean) => Promise<void>;
  updateWeights: (newWeights: Partial<AlgorithmWeights>) => void;
  setWindowSize: (size: number) => void;
  setEvaluationTargetFilter: (filter: EvaluationTargetFilter) => Promise<void>;
  updatePnlConfig: (config: Partial<PnlConfig>) => Promise<void>;
  startValidationRun: (name?: string) => Promise<boolean>;
  stopValidationRun: () => Promise<void>;
  runResearchReplay: () => Promise<CanonicalPredictionCycle[]>;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSystemIntegrityPanel: () => void;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  clearToast: () => void;
}

const INITIAL_THEORY_DATA = recomputeTheorySessionHistory('default', [], 'European', false, 0, DEFAULT_PNL_CONFIG);

const DEFAULT_STATS: ConsolidatedPerformanceStats = {
  latestSpinNumber: null,
  latestResult: 'NOT_EVALUATED',
  currentStreak: 0,
  longestStreak: 0,
  totalEvaluatedSpins: 0,
  totalHits: 0,
  totalMisses: 0,
  totalUnverified: 0,
  hitRatePercentage: 0,
  observedHitRate: 0,
  candidateCoverage: 18 / 37,
  maxDrawdown: 0,
  runningPeak: 0,
  setRetentionRate: 1.0,
  streakDistribution: { miss1Count: 0, miss2Count: 0, miss3Count: 0, miss4Count: 0, miss5PlusCount: 0 },
  agreementDistribution: {},
  latestEvaluatedVersion: null,
  latestEvaluatedSetSize: 0,
  latestEvaluatedFilter: null,
  missSetPerformance: {
    totalHits: 0,
    totalAvoided: 0,
    totalEvaluatedSpins: 0,
    hitRatePercentage: 0,
    latestIsMissHit: false,
  },
  pnlSummary: computePnlSummaryStats([], DEFAULT_PNL_CONFIG),
  preSpinSnapshot: null,
  predictionCycle: null,
};

export const useRouletteStore = create<RouletteStore>((set, get) => ({
  sessions: [],
  activeSessionId: null,
  wheelType: 'European',
  spins: [],
  predictions: [],
  currentPrediction: null,
  algorithmWeights: { ...DEFAULT_WEIGHTS },
  windowSize: 50,
  isLoading: true,
  sidebarOpen: true,
  toast: null,
  lastSpinTimestamp: 0,

  // Canonical Single Source of Truth Cycles & Validation Runs
  canonicalCycles: [],
  currentCanonicalCycle: null,
  activeValidationRun: null,
  researchReplayCycles: [],
  blindValidationRun: null,
  phase2ValidationRun: null,
  twoDozenPhase3Run: null,
  colorValidationRun: null,
  colorP2ValidationRun: null,
  diagnosticColorP2Run: null,
  colorP3ValidationRun: null,

  // Spin Processing Lock & Queue State Defaults
  isProcessingSpin: false,
  processingMessage: null,
  settledSpinKeys: new Set<string>(),
  systemIntegrityPanelOpen: false,

  // Candidate Tracker & Activation defaults
  isAutoModeActive: false,
  engineState: 'NOT_STARTED',
  candidateUpdateStatus: 'WAITING_FOR_RESULT',
  latestSnapshot: null,
  previousSnapshot: null,
  evaluations: [],
  performanceStats: {
    ...DEFAULT_STATS,
    observedHitRate: 0,
    candidateCoverage: 18 / 37,
    maxDrawdown: 0,
    runningPeak: 10000,
    setRetentionRate: 1.0,
    streakDistribution: { miss1Count: 0, miss2Count: 0, miss3Count: 0, miss4Count: 0, miss5PlusCount: 0 },
    agreementDistribution: {},
  },
  evaluationTargetFilter: 'top18',
  pnlConfig: DEFAULT_PNL_CONFIG,

  // Theory Performance State Defaults
  theorySnapshots: INITIAL_THEORY_DATA.theorySnapshots,
  theoryEvaluations: INITIAL_THEORY_DATA.theoryEvaluations,
  theoryStats: INITIAL_THEORY_DATA.theoryStats,

  initializeStore: async () => {
    set({ isLoading: true });
    try {
      let sessions = await db.sessions.toArray();
      if (sessions.length === 0) {
        const defaultSession: RouletteSession = {
          id: 'session_default',
          name: 'Main Session',
          wheelType: 'European',
          isAutoModeActive: false,
          pnlConfig: DEFAULT_PNL_CONFIG,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await db.sessions.put(defaultSession);
        sessions = [defaultSession];
      }

      const activeSession = sessions[0];
      const activePnlConfig = activeSession.pnlConfig || DEFAULT_PNL_CONFIG;
      const spins = await db.spins.where('sessionId').equals(activeSession.id).sortBy('timestamp');
      const predictions = await db.predictions.where('sessionId').equals(activeSession.id).sortBy('timestamp');

      const isAutoActive = !!activeSession.isAutoModeActive;
      const cutoff = activeSession.activationCutoffIndex ?? 0;

      // Load canonical cycles & validation run cleanly from DB without overwriting
      let canonicalCycles = await db.predictionCycles
        .where('sessionId')
        .equals(activeSession.id)
        .sortBy('targetSpinIndex');

      let activeValidationRun =
        (await db.validationRuns
          .where('sessionId')
          .equals(activeSession.id)
          .filter((r) => r.status === 'ACTIVE')
          .first()) || null;

      if (canonicalCycles.length === 0 && spins.length > 0) {
        const generatedCycles: CanonicalPredictionCycle[] = [];
        let prevC: CanonicalPredictionCycle | null = null;
        for (let i = 0; i < spins.length; i++) {
          const sliceSpins = spins.slice(0, i);
          let c = computeCanonicalPredictionCycle(
            activeSession.id,
            sliceSpins,
            activeSession.wheelType,
            get().algorithmWeights,
            prevC
          );
          c = settleCanonicalPredictionCycle(c, spins[i], i + 1, spins);
          // Explicitly mark migrated old historical records as UNVERIFIABLE / RESEARCH REPLAY
          c.evaluation = 'UNVERIFIABLE';
          c.integrityStatus = 'UNVERIFIABLE';
          c.isResearchReplay = true;
          generatedCycles.push(c);
          prevC = c;
        }
        if (generatedCycles.length > 0) {
          await db.predictionCycles.bulkPut(generatedCycles);
          canonicalCycles = generatedCycles;
        }
      }

      const currentCanonicalCycle = computeCanonicalPredictionCycle(
        activeSession.id,
        spins,
        activeSession.wheelType,
        get().algorithmWeights,
        canonicalCycles.length > 0 ? canonicalCycles[canonicalCycles.length - 1] : null
      );

      const recomputed = recomputeSessionHistory(
        activeSession.id,
        spins,
        activeSession.wheelType,
        get().evaluationTargetFilter,
        isAutoActive,
        cutoff,
        activePnlConfig
      );

      const recomputedTheory = recomputeTheorySessionHistory(
        activeSession.id,
        spins,
        activeSession.wheelType,
        isAutoActive,
        cutoff,
        activePnlConfig
      );

      // Single source of truth evaluations mapped directly from canonical cycles
      const canonicalEvals: ConsolidatedEvaluationRecord[] = canonicalCycles
        .filter((c) => c.evaluation === 'HIT' || c.evaluation === 'MISS' || c.evaluation === 'UNVERIFIABLE' || c.evaluation === 'INTEGRITY_ERROR')
        .map((c, idx) => convertCycleToEvaluationRecord(c, spins[idx]));

      let activeColorP2Run = loadColorPhase2ValidationRun();
      let diagnosticColorP2Run = loadColorPhase2DiagnosticRun();
      try {
        const dbRuns = await db.colorP2ValidationRuns.toArray();
        const activeDbRun = dbRuns.find((r) => r.status === 'ACTIVE');
        const diagnosticDbRun = dbRuns.find((r) => r.status === 'PRE_FIX_DIAGNOSTIC');
        if (diagnosticDbRun && !diagnosticColorP2Run) {
          diagnosticColorP2Run = diagnosticDbRun;
        }
        if (activeDbRun) {
          activeColorP2Run = activeDbRun;
        }
      } catch (e) {
        console.warn('[ColorPhase2] Dexie error loading runs:', e);
      }

      if (activeColorP2Run && (activeColorP2Run.status === 'PRE_FIX_DIAGNOSTIC' || activeColorP2Run.id === 'val_color_p2_1792244716501_po16ek')) {
        activeColorP2Run.status = 'PRE_FIX_DIAGNOSTIC';
        saveColorPhase2DiagnosticRun(activeColorP2Run);
        try {
          await db.colorP2ValidationRuns.put(activeColorP2Run);
        } catch (e) {}
        if (!diagnosticColorP2Run) diagnosticColorP2Run = activeColorP2Run;
        activeColorP2Run = null;
      }

      if (activeColorP2Run) {
        try {
          const cycles = await db.colorP2PredictionCycles.where('validationRunId').equals(activeColorP2Run.id).sortBy('spinNumber');
          const evals = await db.colorP2Evaluations.where('validationRunId').equals(activeColorP2Run.id).sortBy('spinNumber');
          if (cycles.length > 0) activeColorP2Run.predictionCycles = cycles;
          if (evals.length > 0) activeColorP2Run.evaluations = evals;
          activeColorP2Run.totalOpportunities = activeColorP2Run.evaluations.length;

          const nextSpinNumber = activeColorP2Run.evaluations.length + 1;
          const pending = cycles.find((c) => c.spinNumber === nextSpinNumber);
          if (pending) {
            activeColorP2Run.pendingCycle = pending;
          } else if (activeColorP2Run.status === 'ACTIVE') {
            const initialCycle = freezeColorPhase2PreSpinCycle(activeColorP2Run, spins);
            try {
              await db.colorP2PredictionCycles.put(initialCycle);
            } catch (e) {}
            activeColorP2Run.pendingCycle = initialCycle;
          }
        } catch (e) {
          console.warn('[ColorPhase2] Error hydrating cycles/evals:', e);
        }

        if (activeColorP2Run.evaluations.length >= 200 && activeColorP2Run.status === 'ACTIVE') {
          activeColorP2Run.status = 'COMPLETED';
          activeColorP2Run.endedAt = activeColorP2Run.endedAt || Date.now();
          saveColorPhase2ValidationRun(activeColorP2Run);
          try {
            await db.colorP2ValidationRuns.put(activeColorP2Run);
          } catch (e) {}
        }
      }

      let activeColorP3Run = loadColorPhase3ValidationRun();
      try {
        const dbP3Runs = await db.colorP3ValidationRuns.toArray();
        const activeDbP3Run = dbP3Runs.find((r) => r.status === 'ACTIVE');
        if (activeDbP3Run) {
          activeColorP3Run = activeDbP3Run;
        }
      } catch (e) {
        console.warn('[ColorPhase3] Dexie error loading runs:', e);
      }

      if (!activeColorP3Run) {
        activeColorP3Run = createNewColorPhase3ValidationRun(spins);
        const initialCycle = freezeColorPhase3PreSpinCycle(activeColorP3Run, spins);
        saveColorPhase3ValidationRun(activeColorP3Run);
        try {
          await db.colorP3ValidationRuns.put(activeColorP3Run);
          await db.colorP3PredictionCycles.put(initialCycle);
        } catch (e) {
          console.warn('[ColorPhase3] Error saving initial run/cycle:', e);
        }
      } else {
        try {
          const cycles = await db.colorP3PredictionCycles.where('validationRunId').equals(activeColorP3Run.id).sortBy('spinNumber');
          const evals = await db.colorP3Evaluations.where('validationRunId').equals(activeColorP3Run.id).sortBy('spinNumber');
          
          // Deduplicate cycles by spinNumber (keeping latest) to ensure zero duplicate records
          const cycleMap = new Map<number, typeof cycles[0]>();
          for (const c of cycles) {
            cycleMap.set(c.spinNumber, c);
          }
          const dedupedCycles = Array.from(cycleMap.values()).sort((a, b) => a.spinNumber - b.spinNumber);
          if (dedupedCycles.length > 0) activeColorP3Run.predictionCycles = dedupedCycles;
          if (evals.length > 0) activeColorP3Run.evaluations = evals;
          activeColorP3Run.totalOpportunities = activeColorP3Run.evaluations.length;

          const nextSpinNumber = activeColorP3Run.evaluations.length + 1;
          const pending = dedupedCycles.find((c) => c.spinNumber === nextSpinNumber);
          if (pending) {
            activeColorP3Run.pendingCycle = pending;
          } else if (activeColorP3Run.status === 'ACTIVE') {
            const initialCycle = freezeColorPhase3PreSpinCycle(activeColorP3Run, spins);
            try {
              await db.colorP3PredictionCycles.put(initialCycle);
            } catch (e) {}
            activeColorP3Run.pendingCycle = initialCycle;
          }
        } catch (e) {
          console.warn('[ColorPhase3] Error hydrating cycles/evals:', e);
        }
      }

      set({
        sessions,
        activeSessionId: activeSession.id,
        wheelType: activeSession.wheelType,
        spins,
        predictions,
        canonicalCycles,
        currentCanonicalCycle,
        activeValidationRun,
        isAutoModeActive: isAutoActive,
        engineState: isAutoActive ? 'AUTO_MODE_ACTIVE' : 'NOT_STARTED',
        latestSnapshot: recomputed.latestSnapshot,
        previousSnapshot: recomputed.previousSnapshot,
        evaluations: canonicalEvals.length > 0 ? canonicalEvals : recomputed.evaluations,
        performanceStats: recomputed.performanceStats,
        pnlConfig: activePnlConfig,
        theorySnapshots: recomputedTheory.theorySnapshots,
        theoryEvaluations: recomputedTheory.theoryEvaluations,
        theoryStats: recomputedTheory.theoryStats,
        candidateUpdateStatus: isAutoActive ? 'NEXT_SPIN_READY' : 'WAITING_FOR_RESULT',
        blindValidationRun: loadBlindValidationRun(),
        phase2ValidationRun: loadPhase2ValidationRun(),
        twoDozenPhase3Run: loadTwoDozenPhase3ValidationRun(),
        colorValidationRun: loadColorValidationRun(),
        colorP2ValidationRun: activeColorP2Run,
        diagnosticColorP2Run,
        colorP3ValidationRun: activeColorP3Run,
        isLoading: false,
      });

      const currentPred = generateCandidatePrediction(
        spins,
        activeSession.wheelType,
        get().algorithmWeights,
        get().windowSize
      );
      set({ currentPrediction: currentPred });
    } catch (err) {
      console.error('Failed to initialize database:', err);
      set({ isLoading: false, candidateUpdateStatus: 'UPDATE_FAILED' });
    }
  },

  createSession: async (name: string, wheelType: WheelType = 'European') => {
    const newSession: RouletteSession = {
      id: `session_${Date.now()}`,
      name: name || 'New Session',
      wheelType,
      isAutoModeActive: false,
      pnlConfig: get().pnlConfig,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.sessions.add(newSession);
    const sessions = await db.sessions.toArray();
    set({ sessions });
    await get().selectSession(newSession.id);
    get().showToast(`Created session "${newSession.name}"`, 'success');
    return newSession.id;
  },

  selectSession: async (sessionId: string) => {
    set({ isLoading: true });
    const session = await db.sessions.get(sessionId);
    if (!session) return;

    const spins = await db.spins.where('sessionId').equals(sessionId).sortBy('timestamp');
    const predictions = await db.predictions.where('sessionId').equals(sessionId).sortBy('timestamp');

    const isAutoActive = !!session.isAutoModeActive;
    const cutoff = session.activationCutoffIndex ?? 0;
    const activePnlConfig = session.pnlConfig || get().pnlConfig;

    const recomputed = recomputeSessionHistory(
      sessionId,
      spins,
      session.wheelType,
      get().evaluationTargetFilter,
      isAutoActive,
      cutoff,
      activePnlConfig
    );

    const recomputedTheory = recomputeTheorySessionHistory(
      sessionId,
      spins,
      session.wheelType,
      isAutoActive,
      cutoff,
      activePnlConfig
    );

    set({
      activeSessionId: sessionId,
      wheelType: session.wheelType,
      spins,
      predictions,
      isAutoModeActive: isAutoActive,
      engineState: isAutoActive ? 'AUTO_MODE_ACTIVE' : 'NOT_STARTED',
      latestSnapshot: recomputed.latestSnapshot,
      previousSnapshot: recomputed.previousSnapshot,
      evaluations: recomputed.evaluations,
      performanceStats: recomputed.performanceStats,
      pnlConfig: activePnlConfig,
      theorySnapshots: recomputedTheory.theorySnapshots,
      theoryEvaluations: recomputedTheory.theoryEvaluations,
      theoryStats: recomputedTheory.theoryStats,
      candidateUpdateStatus: isAutoActive ? 'NEXT_SPIN_READY' : 'WAITING_FOR_RESULT',
      isLoading: false,
    });

    const currentPred = generateCandidatePrediction(
      spins,
      session.wheelType,
      get().algorithmWeights,
      get().windowSize
    );
    set({ currentPrediction: currentPred });
  },

  renameSession: async (sessionId: string, newName: string) => {
    if (!newName.trim()) return;
    await db.sessions.update(sessionId, { name: newName.trim(), updatedAt: Date.now() });
    const sessions = await db.sessions.toArray();
    set({ sessions });
    get().showToast(`Renamed session to "${newName.trim()}"`, 'success');
  },

  deleteSession: async (sessionId: string) => {
    const { sessions, activeSessionId } = get();
    if (sessions.length <= 1) {
      get().showToast('Cannot delete the only session', 'error');
      return;
    }

    await db.sessions.delete(sessionId);
    await db.spins.where('sessionId').equals(sessionId).delete();
    await db.predictions.where('sessionId').equals(sessionId).delete();
    await db.consolidatedSnapshots.where('sessionId').equals(sessionId).delete();
    await db.consolidatedEvaluations.where('sessionId').equals(sessionId).delete();

    const updatedSessions = await db.sessions.toArray();
    set({ sessions: updatedSessions });

    if (activeSessionId === sessionId) {
      await get().selectSession(updatedSessions[0].id);
    }
    get().showToast('Session deleted', 'info');
  },

  setWheelType: async (wheelType: WheelType) => {
    const { activeSessionId, spins, algorithmWeights, windowSize, evaluationTargetFilter, isAutoModeActive } = get();
    if (!activeSessionId) return;

    await db.sessions.update(activeSessionId, { wheelType, updatedAt: Date.now() });
    const sessions = await db.sessions.toArray();
    const session = await db.sessions.get(activeSessionId);
    const cutoff = session?.activationCutoffIndex ?? 0;

    const recomputed = recomputeSessionHistory(
      activeSessionId,
      spins,
      wheelType,
      evaluationTargetFilter,
      isAutoModeActive,
      cutoff,
      get().pnlConfig
    );

    const recomputedTheory = recomputeTheorySessionHistory(
      activeSessionId,
      spins,
      wheelType,
      isAutoModeActive,
      cutoff,
      get().pnlConfig
    );

    await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
    await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
    if (recomputed.snapshots.length > 0) {
      await db.consolidatedSnapshots.bulkAdd(recomputed.snapshots);
    }
    if (recomputed.evaluations.length > 0) {
      await db.consolidatedEvaluations.bulkAdd(recomputed.evaluations);
    }

    set({
      wheelType,
      sessions,
      latestSnapshot: recomputed.latestSnapshot,
      previousSnapshot: recomputed.previousSnapshot,
      evaluations: recomputed.evaluations,
      performanceStats: recomputed.performanceStats,
      theorySnapshots: recomputedTheory.theorySnapshots,
      theoryEvaluations: recomputedTheory.theoryEvaluations,
      theoryStats: recomputedTheory.theoryStats,
      candidateUpdateStatus: isAutoModeActive ? 'NEXT_SPIN_READY' : 'WAITING_FOR_RESULT',
    });

    const currentPred = generateCandidatePrediction(spins, wheelType, algorithmWeights, windowSize);
    set({ currentPrediction: currentPred });
    get().showToast(`Wheel set to ${wheelType} Roulette`, 'info');
  },

  activatePredictions: async () => {
    const { activeSessionId, spins, wheelType, evaluationTargetFilter } = get();
    if (!activeSessionId) return false;

    set({ engineState: 'GENERATING' });

    // Validate minimum history requirements
    if (spins.length < 10) {
      set({ engineState: 'INSUFFICIENT_HISTORY' });
      get().showToast(
        `Insufficient history: ${spins.length} logged. Log at least 10 confirmed spins before activating predictions.`,
        'error'
      );
      return false;
    }

    try {
      const activationCutoffIndex = spins.length;
      await db.sessions.update(activeSessionId, {
        isAutoModeActive: true,
        activationCutoffIndex,
        updatedAt: Date.now(),
      });

      const recomputed = recomputeSessionHistory(
        activeSessionId,
        spins,
        wheelType,
        evaluationTargetFilter,
        true,
        activationCutoffIndex,
        get().pnlConfig
      );

      const recomputedTheory = recomputeTheorySessionHistory(
        activeSessionId,
        spins,
        wheelType,
        true,
        activationCutoffIndex,
        get().pnlConfig
      );

      await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
      await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
      if (recomputed.snapshots.length > 0) {
        await db.consolidatedSnapshots.bulkAdd(recomputed.snapshots);
      }

      set({
        isAutoModeActive: true,
        engineState: 'AUTO_MODE_ACTIVE',
        latestSnapshot: recomputed.latestSnapshot,
        previousSnapshot: recomputed.previousSnapshot,
        evaluations: recomputed.evaluations,
        performanceStats: recomputed.performanceStats,
        theorySnapshots: recomputedTheory.theorySnapshots,
        theoryEvaluations: recomputedTheory.theoryEvaluations,
        theoryStats: recomputedTheory.theoryStats,
        candidateUpdateStatus: 'NEXT_SPIN_READY',
      });

      get().showToast('PREDICTIONS ACTIVATED ✓ — AUTO MODE ON', 'success');
      return true;
    } catch (err) {
      console.error('Failed to activate predictions:', err);
      set({ engineState: 'UPDATE_FAILED' });
      get().showToast('Failed to generate initial candidate snapshot', 'error');
      return false;
    }
  },

  addSpin: async (numberStr: string, source: SpinItem['source'] = 'manual') => {
    await get().processConfirmedSpin(numberStr, source);
  },

  processConfirmedSpin: async (numberStr: string, source: SpinItem['source'] = 'manual') => {
    const {
      isProcessingSpin,
      activeSessionId,
      spins,
      wheelType,
      lastSpinTimestamp,
      isAutoModeActive,
      settledSpinKeys,
    } = get();

    if (!activeSessionId) return;

    if (!isValidRouletteNumber(numberStr, wheelType)) {
      console.warn(`[processConfirmedSpin] Rejected invalid spin value: "${numberStr}" for ${wheelType} roulette`);
      get().showToast(`Invalid spin value "${numberStr}" — must be 0-36${wheelType === 'American' ? ' or 00' : ''}`, 'error');
      return;
    }

    const now = Date.now();
    if (source === 'manual' && now - lastSpinTimestamp < 50) {
      return;
    }

    if (isProcessingSpin) {
      console.warn('[processConfirmedSpin] Spin processing lock active. Request queued/blocked.');
      get().showToast('PROCESSING RESULT...', 'info');
      return;
    }

    set({ isProcessingSpin: true, processingMessage: 'PROCESSING RESULT...', lastSpinTimestamp: now });

    try {
      const spinId = `spin_${now}_idx${spins.length + 1}`;
      const latestSnapshot = get().latestSnapshot;
      const betPlanId = latestSnapshot?.betPlanSnapshot?.id || latestSnapshot?.id || 'none';
      const settlementKey = `${activeSessionId}_spin${spins.length + 1}_bet_${betPlanId}`;

      if (settledSpinKeys.has(settlementKey)) {
        console.warn(`[DUPLICATE SETTLEMENT PREVENTED] Key ${settlementKey} already settled.`);
        set({ isProcessingSpin: false, processingMessage: null });
        return;
      }

      const updatedSettledKeys = new Set(settledSpinKeys);
      updatedSettledKeys.add(settlementKey);

      const newSpin: SpinItem = {
        id: spinId,
        sessionId: activeSessionId,
        number: numberStr,
        timestamp: now,
        source,
      };

      // ── V1 vs V2 BLIND VALIDATION PROTOCOL (Section 6 Pre-Spin Lifecycle) ──
      let activeBlindRun = get().blindValidationRun;
      if (activeBlindRun && activeBlindRun.status === 'ACTIVE') {
        // Step 1: history contains results strictly through T-1 (current spins array)
        // Step 2, 3, 4: Generate and freeze BOTH V1 and V2 pre-spin snapshots
        const pendingSnapshot = freezePreSpinValidationSnapshot(
          activeBlindRun,
          spins,
          wheelType
        );
        // Step 5: Only after both are frozen, accept actual result T (newSpin)
        // Step 6, 7: Settle exactTop18 membership and store immutable record
        if (pendingSnapshot) {
          activeBlindRun = settleBlindValidationSpin(
            activeBlindRun,
            pendingSnapshot,
            newSpin,
            spins
          );
          saveBlindValidationRun(activeBlindRun);
          set({ blindValidationRun: activeBlindRun });
        }
      }

      // ── PHASE 2 + TWO-DOZEN BLIND VALIDATION PROTOCOL ──
      let activeP2Run = get().phase2ValidationRun;
      if (activeP2Run && activeP2Run.status === 'ACTIVE') {
        const pendingP2Snapshot = freezePhase2PreSpinSnapshot(
          activeP2Run,
          spins,
          wheelType
        );
        if (pendingP2Snapshot) {
          activeP2Run = settlePhase2ValidationSpin(
            activeP2Run,
            pendingP2Snapshot,
            newSpin,
            spins
          );
          savePhase2ValidationRun(activeP2Run);
          set({ phase2ValidationRun: activeP2Run });
        }
      }

      // ── TWO-DOZEN PHASE 3 BLIND VALIDATION PROTOCOL ──
      try {
        let activeP3Run = get().twoDozenPhase3Run;
        if (activeP3Run && activeP3Run.status === 'ACTIVE') {
          freezeTwoDozenPhase3PreSpinSnapshot(
            activeP3Run,
            spins,
            wheelType
          );
          settleTwoDozenPhase3Spin(
            activeP3Run,
            numberStr,
            spins.length + 1
          );
          saveTwoDozenPhase3ValidationRun(activeP3Run);
          set({ twoDozenPhase3Run: activeP3Run });
        }
      } catch (err) {
        console.warn('[processConfirmedSpin] TwoDozenPhase3 settlement non-fatal warning:', err);
      }

      // ── COLOR PREDICTION PHASE 1 BLIND VALIDATION PROTOCOL ──
      try {
        let activeColorRun = get().colorValidationRun;
        if (activeColorRun && activeColorRun.status === 'ACTIVE') {
          freezeColorPreSpinSnapshot(
            activeColorRun,
            spins
          );
          settleColorSpin(
            activeColorRun,
            numberStr,
            spins.length + 1
          );
          saveColorValidationRun(activeColorRun);
          set({ colorValidationRun: activeColorRun });
        }
      } catch (err) {
        console.warn('[processConfirmedSpin] ColorPredictionPhase1 settlement non-fatal warning:', err);
      }

      // ── COLOR PHASE-2 BLIND VALIDATION PROTOCOL ──
      let activeColorP2Run = get().colorP2ValidationRun;
      if (activeColorP2Run && activeColorP2Run.status === 'ACTIVE') {
        const validationSpinNumber = activeColorP2Run.evaluations.length + 1;
        let cycle = activeColorP2Run.pendingCycle;
        if (!cycle || cycle.spinNumber !== validationSpinNumber) {
          cycle = freezeColorPhase2PreSpinCycle(
            activeColorP2Run,
            spins
          );
          try {
            await db.colorP2PredictionCycles.put(cycle);
          } catch (e) {
            console.warn('[ColorPhase2] Dexie cycle put error:', e);
          }
        }

        const evalRecord = settleColorPhase2Spin(
          activeColorP2Run,
          numberStr,
          validationSpinNumber
        );

        // Pre-generate and freeze upcoming cycle #(N+1) using pre-spin history ending at newSpin
        const updatedSpinsForP2 = [...spins, newSpin];
        const nextCycle = freezeColorPhase2PreSpinCycle(activeColorP2Run, updatedSpinsForP2);

        // Atomic transaction: persist evaluation, next pre-spin cycle, and updated run
        if (typeof db.transaction === 'function') {
          await db.transaction('rw', [db.colorP2ValidationRuns, db.colorP2PredictionCycles, db.colorP2Evaluations], async () => {
            await db.colorP2Evaluations.put(evalRecord);
            await db.colorP2PredictionCycles.put(nextCycle);
            await db.colorP2ValidationRuns.put(activeColorP2Run!);
          });
        } else {
          await db.colorP2Evaluations.put(evalRecord);
          await db.colorP2PredictionCycles.put(nextCycle);
          await db.colorP2ValidationRuns.put(activeColorP2Run!);
        }

        saveColorPhase2ValidationRun(activeColorP2Run);
        set({ colorP2ValidationRun: activeColorP2Run });
      }

      // ── COLOR PHASE-3 BLIND VALIDATION PROTOCOL ──
      let activeColorP3Run = get().colorP3ValidationRun;
      if (activeColorP3Run && activeColorP3Run.status === 'ACTIVE') {
        const validationSpinNumber = activeColorP3Run.evaluations.length + 1;
        // Synchronize starting history length if run was initialized prior to warmup spins
        if (validationSpinNumber === 1 && activeColorP3Run.startingHistoryLength === 0 && spins.length > 0) {
          activeColorP3Run.startingHistoryLength = spins.length;
        }
        let cycle = activeColorP3Run.pendingCycle;
        if (!cycle || cycle.spinNumber !== validationSpinNumber) {
          try {
            await db.colorP3PredictionCycles
              .where('validationRunId')
              .equals(activeColorP3Run.id)
              .filter((c) => c.spinNumber === validationSpinNumber)
              .delete();
          } catch (e) {}
          cycle = freezeColorPhase3PreSpinCycle(
            activeColorP3Run,
            spins
          );
          try {
            await db.colorP3PredictionCycles.put(cycle);
          } catch (e) {
            console.warn('[ColorPhase3] Dexie cycle put error:', e);
          }
        }

        const evalRecord = settleColorPhase3Spin(
          activeColorP3Run,
          numberStr,
          validationSpinNumber
        );

        // Pre-generate and freeze upcoming cycle #(N+1) using pre-spin history ending at newSpin
        const updatedSpinsForP3 = [...spins, newSpin];
        const nextCycle = freezeColorPhase3PreSpinCycle(activeColorP3Run, updatedSpinsForP3);

        // Atomic transaction: persist evaluation, next pre-spin cycle, and updated run
        if (typeof db.transaction === 'function') {
          await db.transaction('rw', [db.colorP3ValidationRuns, db.colorP3PredictionCycles, db.colorP3Evaluations], async () => {
            await db.colorP3Evaluations.put(evalRecord);
            await db.colorP3PredictionCycles.put(nextCycle);
            await db.colorP3ValidationRuns.put(activeColorP3Run!);
          });
        } else {
          await db.colorP3Evaluations.put(evalRecord);
          await db.colorP3PredictionCycles.put(nextCycle);
          await db.colorP3ValidationRuns.put(activeColorP3Run!);
        }

        saveColorPhase3ValidationRun(activeColorP3Run);
        set({ colorP3ValidationRun: activeColorP3Run });
      }

      if (!isAutoModeActive) {
        await db.spins.add(newSpin);
        const updatedSpins = [...spins, newSpin];
        set({
          spins: updatedSpins,
          colorP2ValidationRun: activeColorP2Run,
          colorP3ValidationRun: activeColorP3Run,
          settledSpinKeys: updatedSettledKeys,
          isProcessingSpin: false,
          processingMessage: null,
        });
        return;
      }

      set({ candidateUpdateStatus: 'RESULT_CONFIRMED' });

      // 1. Evaluate spin against pre-spin snapshot
      const preSpinSnapshot = latestSnapshot;
      const evalRecord = evaluateSpinAgainstSnapshot(
        newSpin,
        spins.length + 1,
        preSpinSnapshot,
        get().performanceStats.currentStreak,
        get().performanceStats.longestStreak,
        get().performanceStats.pnlSummary?.cumulativePnl ?? 0,
        get().performanceStats.currentMissStreak ?? 0,
        get().performanceStats.longestMissStreak ?? 0
      );

      const pendingDbWrites: Promise<any>[] = [
        db.consolidatedEvaluations.add(evalRecord),
        db.spins.add(newSpin),
      ];
      const updatedEvaluations = [...get().evaluations, evalRecord];

      let updatedPredictions = [...get().predictions];
      if (get().currentPrediction) {
        const resolved = resolvePrediction(get().currentPrediction!, numberStr, spinId);
        pendingDbWrites.push(db.predictions.add(resolved));
        updatedPredictions.push(resolved);
        newSpin.snapshotId = resolved.id;
      }

      const updatedSpins = [...spins, newSpin];

      // Settle canonical prediction cycle
      const canonicalCycles = get().canonicalCycles;
      let pendingCycle = canonicalCycles.find(
        (c) => c.targetSpinIndex === spins.length + 1 && c.evaluation === 'PENDING'
      );
      if (!pendingCycle) {
        pendingCycle = computeCanonicalPredictionCycle(
          activeSessionId,
          spins,
          wheelType,
          get().algorithmWeights,
          canonicalCycles.length > 0 ? canonicalCycles[canonicalCycles.length - 1] : null
        );
      }

      const settledCycle = settleCanonicalPredictionCycle(pendingCycle, newSpin, spins.length + 1, spins);
      pendingDbWrites.push(db.predictionCycles.put(settledCycle));

      const updatedCycles = [
        ...canonicalCycles.filter((c) => c.cycleId !== settledCycle.cycleId),
        settledCycle,
      ];

      // Update Validation Run if active
      let activeValidationRun = get().activeValidationRun;
      if (activeValidationRun && activeValidationRun.status === 'ACTIVE') {
        const isHit = settledCycle.evaluation === 'HIT';
        const validHits = activeValidationRun.validHits + (isHit ? 1 : 0);
        const validMisses = activeValidationRun.validMisses + (isHit ? 0 : 1);
        const totalEvaluated = validHits + validMisses;
        const observedCoverage = totalEvaluated > 0 ? Math.round((validHits / totalEvaluated) * 1000) / 10 : 0;
        const currHitStreak = isHit ? activeValidationRun.currentHitStreak + 1 : 0;
        const longHitStreak = Math.max(activeValidationRun.longestHitStreak, currHitStreak);
        const currMissStreak = isHit ? 0 : activeValidationRun.currentMissStreak + 1;
        const longMissStreak = Math.max(activeValidationRun.longestMissStreak, currMissStreak);

        activeValidationRun = {
          ...activeValidationRun,
          totalEvaluatedSpins: totalEvaluated,
          validHits,
          validMisses,
          observedCoverage,
          currentHitStreak: currHitStreak,
          longestHitStreak: longHitStreak,
          currentMissStreak: currMissStreak,
          longestMissStreak: longMissStreak,
        };
        pendingDbWrites.push(db.validationRuns.put(activeValidationRun));
      }

      // Compute upcoming canonical cycle for next spin
      const upcomingCycle = computeCanonicalPredictionCycle(
        activeSessionId,
        updatedSpins,
        wheelType,
        get().algorithmWeights,
        settledCycle
      );
      pendingDbWrites.push(db.predictionCycles.put(upcomingCycle));
      updatedCycles.push(upcomingCycle);

      // Map canonical cycles to ConsolidatedEvaluationRecord format so all UI components read from the same canonical source of truth
      const canonicalEvals: ConsolidatedEvaluationRecord[] = updatedCycles
        .filter((c) => c.evaluation === 'HIT' || c.evaluation === 'MISS' || c.evaluation === 'UNVERIFIABLE' || c.evaluation === 'INTEGRITY_ERROR')
        .map((c, idx) => convertCycleToEvaluationRecord(c, updatedSpins[idx]));

      set({ candidateUpdateStatus: 'CALCULATING' });

      const cachedSession = get().sessions.find((s) => s.id === activeSessionId);
      const session = cachedSession || (await db.sessions.get(activeSessionId));
      const cutoff = session?.activationCutoffIndex ?? 0;
      const recomputedTheory = recomputeTheorySessionHistory(
        activeSessionId,
        updatedSpins,
        wheelType,
        true,
        cutoff,
        get().pnlConfig,
        {
          theorySnapshots: get().theorySnapshots,
          theoryEvaluations: get().theoryEvaluations,
        }
      );

      const nextSnapshot = computeCandidateSnapshot(
        activeSessionId,
        updatedSpins,
        wheelType,
        get().evaluationTargetFilter,
        preSpinSnapshot,
        get().pnlConfig
      );

      pendingDbWrites.push(db.consolidatedSnapshots.add(nextSnapshot));
      await Promise.all(pendingDbWrites);

      const nextPrediction = generateCandidatePrediction(
        updatedSpins,
        wheelType,
        get().algorithmWeights,
        get().windowSize
      );

      const evaluatedRecords = canonicalEvals.filter((e) => e.result === 'HIT' || e.result === 'MISS');
      const totalHits = evaluatedRecords.filter((e) => e.result === 'HIT').length;
      const totalMisses = evaluatedRecords.filter((e) => e.result === 'MISS').length;
      const totalUnverified = canonicalEvals.filter((e) => e.result === 'UNVERIFIED').length;
      const totalEvaluatedSpins = evaluatedRecords.length;
      const hitRatePercentage = totalEvaluatedSpins > 0 ? (totalHits / totalEvaluatedSpins) * 100 : 0;
      const observedHitRate = totalEvaluatedSpins > 0 ? totalHits / totalEvaluatedSpins : 0;

      const pnlRecords = updatedEvaluations.map((e) => e.pnlRecord).filter((p): p is NonNullable<typeof p> => p !== null && p !== undefined);
      const pnlSummary = computePnlSummaryStats(pnlRecords, get().pnlConfig);

      const newStats: ConsolidatedPerformanceStats = {
        latestSpinNumber: numberStr,
        latestResult: evalRecord.result,
        currentStreak: evalRecord.currentStreak,
        longestStreak: evalRecord.longestStreak,
        currentMissStreak: evalRecord.currentMissStreak,
        longestMissStreak: evalRecord.longestMissStreak,
        totalEvaluatedSpins,
        totalHits,
        totalMisses,
        totalUnverified,
        hitRatePercentage,
        observedHitRate,
        candidateCoverage: nextSnapshot.targetSetSize / (wheelType === 'American' ? 38 : 37),
        maxDrawdown: pnlSummary.maxDrawdown,
        runningPeak: pnlSummary.runningPeak,
        setRetentionRate: calculateSetRetentionRate(preSpinSnapshot?.targetNumbers, nextSnapshot.targetNumbers),
        streakDistribution: calculateStreakDistribution(canonicalEvals),
        agreementDistribution: calculateAgreementDistribution(
          nextSnapshot.allUnionNumbers ? nextSnapshot.allUnionNumbers.map(() => ({ agreementCount: 1 })) : []
        ),
        latestEvaluatedVersion: evalRecord.snapshotVersion,
        latestEvaluatedSetSize: evalRecord.evaluatedSetSize,
        latestEvaluatedFilter: evalRecord.evaluatedFilter,
        pnlSummary,
        preSpinSnapshot: nextSnapshot.preSpinSnapshot || null,
        predictionCycle: nextSnapshot.predictionCycle || null,
      };

      set({
        spins: updatedSpins,
        predictions: updatedPredictions,
        currentPrediction: nextPrediction,
        canonicalCycles: updatedCycles,
        currentCanonicalCycle: upcomingCycle,
        activeValidationRun,
        latestSnapshot: nextSnapshot,
        previousSnapshot: preSpinSnapshot,
        evaluations: canonicalEvals,
        performanceStats: newStats,
        theorySnapshots: recomputedTheory.theorySnapshots,
        theoryEvaluations: recomputedTheory.theoryEvaluations,
        theoryStats: recomputedTheory.theoryStats,
        candidateUpdateStatus: 'NEXT_SPIN_READY',
        colorP2ValidationRun: activeColorP2Run,
        colorP3ValidationRun: activeColorP3Run,
        settledSpinKeys: updatedSettledKeys,
        isProcessingSpin: false,
        processingMessage: null,
      });
    } catch (err) {
      console.error('[processConfirmedSpin] Error processing spin transaction:', err);
      set({ candidateUpdateStatus: 'UPDATE_FAILED', isProcessingSpin: false, processingMessage: null });
      const errMsg = err instanceof Error ? err.message : String(err);
      get().showToast(`Error processing spin: ${errMsg}`, 'error');
    }
  },

  undoLastSpin: async () => {
    const { activeSessionId, spins, wheelType, evaluationTargetFilter, algorithmWeights, windowSize, isAutoModeActive, pnlConfig } = get();
    if (!activeSessionId || spins.length === 0) return;

    const lastSpin = spins[spins.length - 1];
    await db.spins.delete(lastSpin.id);
    const updatedSpins = spins.slice(0, -1);

    const session = await db.sessions.get(activeSessionId);
    const cutoff = session?.activationCutoffIndex ?? 0;

    const recomputed = recomputeSessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      evaluationTargetFilter,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    const recomputedTheory = recomputeTheorySessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
    await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
    if (recomputed.snapshots.length > 0) {
      await db.consolidatedSnapshots.bulkAdd(recomputed.snapshots);
    }
    if (recomputed.evaluations.length > 0) {
      await db.consolidatedEvaluations.bulkAdd(recomputed.evaluations);
    }

    const nextPrediction = generateCandidatePrediction(updatedSpins, wheelType, algorithmWeights, windowSize);

    const undoneSpinIndex = spins.length;
    const prefixToClear = `${activeSessionId}_spin${undoneSpinIndex}_`;
    const updatedSettledKeys = new Set(
      Array.from(get().settledSpinKeys).filter((k) => !k.startsWith(prefixToClear))
    );

    set({
      spins: updatedSpins,
      currentPrediction: nextPrediction,
      latestSnapshot: recomputed.latestSnapshot,
      previousSnapshot: recomputed.previousSnapshot,
      evaluations: recomputed.evaluations,
      performanceStats: recomputed.performanceStats,
      theorySnapshots: recomputedTheory.theorySnapshots,
      theoryEvaluations: recomputedTheory.theoryEvaluations,
      theoryStats: recomputedTheory.theoryStats,
      settledSpinKeys: updatedSettledKeys,
      candidateUpdateStatus: isAutoModeActive ? 'NEXT_SPIN_READY' : 'WAITING_FOR_RESULT',
    });

    // Rollback Color validation run settlement for undone spin
    const activeColorRun = get().colorValidationRun;
    if (activeColorRun && activeColorRun.status === 'ACTIVE') {
      undoColorValidationSettlement(activeColorRun, spins.length);
      saveColorValidationRun(activeColorRun);
      set({ colorValidationRun: activeColorRun });
    }

    // Rollback Color Phase-2 validation run settlement for undone spin
    const activeColorP2Run = get().colorP2ValidationRun;
    if (activeColorP2Run && activeColorP2Run.status === 'ACTIVE' && activeColorP2Run.evaluations.length > 0) {
      const targetSpinNumber = activeColorP2Run.evaluations[activeColorP2Run.evaluations.length - 1].spinNumber;
      undoColorPhase2Settlement(activeColorP2Run, targetSpinNumber);
      try {
        await db.colorP2Evaluations.where('[validationRunId+spinNumber]').equals([activeColorP2Run.id, targetSpinNumber]).delete();
        await db.colorP2ValidationRuns.put(activeColorP2Run);
      } catch (e) {
        console.warn('[ColorPhase2] Dexie undo error:', e);
      }
      saveColorPhase2ValidationRun(activeColorP2Run);
      set({ colorP2ValidationRun: activeColorP2Run });
    }

    // Rollback Color Phase-3 validation run settlement for undone spin
    const activeColorP3Run = get().colorP3ValidationRun;
    if (activeColorP3Run && activeColorP3Run.status === 'ACTIVE' && activeColorP3Run.evaluations.length > 0) {
      const targetSpinNumber = activeColorP3Run.evaluations[activeColorP3Run.evaluations.length - 1].spinNumber;
      undoColorPhase3Settlement(activeColorP3Run);
      try {
        await db.colorP3Evaluations.where('[validationRunId+spinNumber]').equals([activeColorP3Run.id, targetSpinNumber]).delete();
        await db.colorP3ValidationRuns.put(activeColorP3Run);
      } catch (e) {
        console.warn('[ColorPhase3] Dexie undo error:', e);
      }
      saveColorPhase3ValidationRun(activeColorP3Run);
      set({ colorP3ValidationRun: activeColorP3Run });
    }

    get().showToast(`Undid spin ${lastSpin.number}`, 'info');
  },

  updateSpin: async (spinId: string, newNumber: string) => {
    const { activeSessionId, spins, wheelType, evaluationTargetFilter, algorithmWeights, windowSize, isAutoModeActive, pnlConfig } = get();
    if (!activeSessionId) return;

    const index = spins.findIndex((s) => s.id === spinId);
    if (index === -1) return;

    await db.spins.update(spinId, { number: newNumber });
    const updatedSpins = [...spins];
    updatedSpins[index] = { ...updatedSpins[index], number: newNumber };

    const session = await db.sessions.get(activeSessionId);
    const cutoff = session?.activationCutoffIndex ?? 0;

    const recomputed = recomputeSessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      evaluationTargetFilter,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    const recomputedTheory = recomputeTheorySessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
    await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
    if (recomputed.snapshots.length > 0) {
      await db.consolidatedSnapshots.bulkAdd(recomputed.snapshots);
    }
    if (recomputed.evaluations.length > 0) {
      await db.consolidatedEvaluations.bulkAdd(recomputed.evaluations);
    }

    const nextPrediction = generateCandidatePrediction(updatedSpins, wheelType, algorithmWeights, windowSize);

    set({
      spins: updatedSpins,
      currentPrediction: nextPrediction,
      latestSnapshot: recomputed.latestSnapshot,
      previousSnapshot: recomputed.previousSnapshot,
      evaluations: recomputed.evaluations,
      performanceStats: recomputed.performanceStats,
      theorySnapshots: recomputedTheory.theorySnapshots,
      theoryEvaluations: recomputedTheory.theoryEvaluations,
      theoryStats: recomputedTheory.theoryStats,
      candidateUpdateStatus: isAutoModeActive ? 'NEXT_SPIN_READY' : 'WAITING_FOR_RESULT',
    });

    // If correcting the last spin during active Color Phase-2 validation:
    // Settle the restored original pre-spin snapshot against the replacement actual
    const activeColorP2Run = get().colorP2ValidationRun;
    if (activeColorP2Run && activeColorP2Run.status === 'ACTIVE' && index === spins.length - 1 && activeColorP2Run.evaluations.length > 0) {
      const targetSpinNumber = activeColorP2Run.evaluations[activeColorP2Run.evaluations.length - 1].spinNumber;
      const restoredCycle = undoColorPhase2Settlement(activeColorP2Run, targetSpinNumber);
      if (restoredCycle) {
        const evalRecord = settleColorPhase2Spin(activeColorP2Run, newNumber, targetSpinNumber);
        try {
          await db.colorP2Evaluations.put(evalRecord);
          await db.colorP2ValidationRuns.put(activeColorP2Run);
        } catch (e) {
          console.warn('[ColorPhase2] Dexie updateSpin error:', e);
        }
        saveColorPhase2ValidationRun(activeColorP2Run);
        set({ colorP2ValidationRun: activeColorP2Run });
      }
    }

    // If correcting the last spin during active Color Phase-3 validation:
    // Settle the restored original pre-spin cycle against the replacement actual
    const activeColorP3Run = get().colorP3ValidationRun;
    if (activeColorP3Run && activeColorP3Run.status === 'ACTIVE' && index === spins.length - 1 && activeColorP3Run.evaluations.length > 0) {
      const targetSpinNumber = activeColorP3Run.evaluations[activeColorP3Run.evaluations.length - 1].spinNumber;
      const restoredCycle = undoColorPhase3Settlement(activeColorP3Run);
      if (restoredCycle) {
        const evalRecord = settleColorPhase3Spin(activeColorP3Run, newNumber, targetSpinNumber);
        try {
          await db.colorP3Evaluations.put(evalRecord);
          await db.colorP3ValidationRuns.put(activeColorP3Run);
        } catch (e) {
          console.warn('[ColorPhase3] Dexie updateSpin error:', e);
        }
        saveColorPhase3ValidationRun(activeColorP3Run);
        set({ colorP3ValidationRun: activeColorP3Run });
      }
    }

    get().showToast(`Spin corrected to ${newNumber}`, 'success');
  },

  deleteSpin: async (spinId: string) => {
    const { activeSessionId, spins, wheelType, evaluationTargetFilter, algorithmWeights, windowSize, isAutoModeActive, pnlConfig } = get();
    if (!activeSessionId) return;

    await db.spins.delete(spinId);
    const updatedSpins = spins.filter((s) => s.id !== spinId);

    // Rollback Color Phase-3 validation settlement if deleting the last spin
    const activeColorP3Run = get().colorP3ValidationRun;
    if (activeColorP3Run && activeColorP3Run.status === 'ACTIVE' && activeColorP3Run.evaluations.length > 0) {
      const targetSpinNumber = activeColorP3Run.evaluations[activeColorP3Run.evaluations.length - 1].spinNumber;
      undoColorPhase3Settlement(activeColorP3Run);
      try {
        await db.colorP3Evaluations.where('[validationRunId+spinNumber]').equals([activeColorP3Run.id, targetSpinNumber]).delete();
        await db.colorP3ValidationRuns.put(activeColorP3Run);
      } catch (e) {
        console.warn('[ColorPhase3] Dexie deleteSpin error:', e);
      }
      saveColorPhase3ValidationRun(activeColorP3Run);
      set({ colorP3ValidationRun: activeColorP3Run });
    }

    const session = await db.sessions.get(activeSessionId);
    const cutoff = session?.activationCutoffIndex ?? 0;

    const recomputed = recomputeSessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      evaluationTargetFilter,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    const recomputedTheory = recomputeTheorySessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
    await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
    if (recomputed.snapshots.length > 0) {
      await db.consolidatedSnapshots.bulkAdd(recomputed.snapshots);
    }
    if (recomputed.evaluations.length > 0) {
      await db.consolidatedEvaluations.bulkAdd(recomputed.evaluations);
    }

    const nextPrediction = generateCandidatePrediction(updatedSpins, wheelType, algorithmWeights, windowSize);

    set({
      spins: updatedSpins,
      currentPrediction: nextPrediction,
      latestSnapshot: recomputed.latestSnapshot,
      previousSnapshot: recomputed.previousSnapshot,
      evaluations: recomputed.evaluations,
      performanceStats: recomputed.performanceStats,
      theorySnapshots: recomputedTheory.theorySnapshots,
      theoryEvaluations: recomputedTheory.theoryEvaluations,
      theoryStats: recomputedTheory.theoryStats,
      candidateUpdateStatus: isAutoModeActive ? 'NEXT_SPIN_READY' : 'WAITING_FOR_RESULT',
    });

    get().showToast('Spin deleted', 'info');
  },

  importSpinsBatch: async (numbers: string[], source: SpinItem['source'] = 'copy_paste') => {
    const { activeSessionId, spins, wheelType, evaluationTargetFilter, algorithmWeights, windowSize, isAutoModeActive, pnlConfig } = get();
    if (!activeSessionId || numbers.length === 0) return;

    const validNumbers = numbers.filter((numStr) => isValidRouletteNumber(numStr.trim(), wheelType));

    if (validNumbers.length === 0) {
      get().showToast('No valid roulette numbers found in batch import', 'error');
      return;
    }

    if (validNumbers.length < numbers.length) {
      const rejectedCount = numbers.length - validNumbers.length;
      get().showToast(`Skipped ${rejectedCount} invalid value(s)`, 'error');
    }

    const baseTime = Date.now() - validNumbers.length * 1000;
    const newSpins: SpinItem[] = validNumbers.map((numStr, index) => ({
      id: `spin_${baseTime + index}_idx${spins.length + index + 1}`,
      sessionId: activeSessionId,
      number: numStr.trim(),
      timestamp: baseTime + index * 1000,
      source,
    }));

    await db.spins.bulkAdd(newSpins);
    const updatedSpins = [...spins, ...newSpins];

    const session = await db.sessions.get(activeSessionId);
    const cutoff = session?.activationCutoffIndex ?? 0;

    const recomputed = recomputeSessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      evaluationTargetFilter,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    const recomputedTheory = recomputeTheorySessionHistory(
      activeSessionId,
      updatedSpins,
      wheelType,
      isAutoModeActive,
      cutoff,
      pnlConfig
    );

    await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
    await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
    if (recomputed.snapshots.length > 0) {
      await db.consolidatedSnapshots.bulkAdd(recomputed.snapshots);
    }
    if (recomputed.evaluations.length > 0) {
      await db.consolidatedEvaluations.bulkAdd(recomputed.evaluations);
    }

    const nextPrediction = generateCandidatePrediction(updatedSpins, wheelType, algorithmWeights, windowSize);

    set({
      spins: updatedSpins,
      currentPrediction: nextPrediction,
      latestSnapshot: recomputed.latestSnapshot,
      previousSnapshot: recomputed.previousSnapshot,
      evaluations: recomputed.evaluations,
      performanceStats: recomputed.performanceStats,
      theorySnapshots: recomputedTheory.theorySnapshots,
      theoryEvaluations: recomputedTheory.theoryEvaluations,
      theoryStats: recomputedTheory.theoryStats,
      candidateUpdateStatus: isAutoModeActive ? 'NEXT_SPIN_READY' : 'WAITING_FOR_RESULT',
    });

    get().showToast(`Imported ${newSpins.length} spins`, 'success');
  },

  clearSessionSpins: async (resetPnlConfig: boolean = false) => {
    const { activeSessionId, wheelType, algorithmWeights, windowSize, pnlConfig } = get();
    if (!activeSessionId) return;

    const targetPnlConfig = resetPnlConfig ? UNCONFIGURED_PNL_CONFIG : pnlConfig;

    try {
      await db.sessions.update(activeSessionId, {
        isAutoModeActive: false,
        activationCutoffIndex: 0,
        pnlConfig: targetPnlConfig,
        updatedAt: Date.now(),
      });
      await db.spins.where('sessionId').equals(activeSessionId).delete();
      await db.predictions.where('sessionId').equals(activeSessionId).delete();
      await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
      await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
      await db.theorySnapshots.where('sessionId').equals(activeSessionId).delete();
      await db.theoryEvaluations.where('sessionId').equals(activeSessionId).delete();
      await db.predictionCycles.where('sessionId').equals(activeSessionId).delete();
      await db.validationRuns.where('sessionId').equals(activeSessionId).delete();

      const updatedSessions = await db.sessions.toArray();
      const nextPrediction = generateCandidatePrediction([], wheelType, algorithmWeights, windowSize);
      const clearedTheory = recomputeTheorySessionHistory(activeSessionId, [], wheelType, false, 0, targetPnlConfig);
      const upcomingCycle = computeCanonicalPredictionCycle(activeSessionId, [], wheelType, algorithmWeights, null);

      // Synchronize active Phase-3 pre-spin cycle with cleared spins
      const activeColorP3Run = get().colorP3ValidationRun;
      if (activeColorP3Run && activeColorP3Run.status === 'ACTIVE') {
        const targetSpin = activeColorP3Run.evaluations.length + 1;
        try {
          // Remove old un-settled pending cycle for this spinNumber to prevent duplicates in Dexie
          await db.colorP3PredictionCycles
            .where('validationRunId')
            .equals(activeColorP3Run.id)
            .filter((c) => c.spinNumber === targetSpin)
            .delete();
        } catch (e) {}
        const refreshedCycle = freezeColorPhase3PreSpinCycle(activeColorP3Run, []);
        try {
          await db.colorP3PredictionCycles.put(refreshedCycle);
          await db.colorP3ValidationRuns.put(activeColorP3Run);
        } catch (e) {
          console.warn('[ColorPhase3] Dexie clearSessionSpins cycle refresh error:', e);
        }
        saveColorPhase3ValidationRun(activeColorP3Run);
      }

      set({
        sessions: updatedSessions,
        spins: [],
        predictions: [],
        currentPrediction: nextPrediction,
        canonicalCycles: [],
        currentCanonicalCycle: upcomingCycle,
        activeValidationRun: null,
        isAutoModeActive: false,
        engineState: 'NOT_STARTED',
        latestSnapshot: null,
        previousSnapshot: null,
        evaluations: [],
        performanceStats: {
          ...DEFAULT_STATS,
          pnlSummary: computePnlSummaryStats([], targetPnlConfig),
        },
        pnlConfig: targetPnlConfig,
        theorySnapshots: clearedTheory.theorySnapshots,
        theoryEvaluations: clearedTheory.theoryEvaluations,
        theoryStats: clearedTheory.theoryStats,
        candidateUpdateStatus: 'WAITING_FOR_RESULT',
      });

      get().showToast(
        resetPnlConfig
          ? 'Cleared session spins & reset P&L configuration'
          : 'Cleared session spins (P&L configuration retained)',
        'info'
      );
    } catch (err) {
      console.error('Failed to clear session:', err);
      get().showToast('Failed to clear session data', 'error');
    }
  },

  updateWeights: (newWeights: Partial<AlgorithmWeights>) => {
    const { blindValidationRun } = get();
    if (blindValidationRun && blindValidationRun.status === 'ACTIVE' && blindValidationRun.isConfigLocked) {
      const invalidatedRun: BlindValidationRun = {
        ...blindValidationRun,
        status: 'INVALIDATED_BY_CONFIG_CHANGE',
      };
      saveBlindValidationRun(invalidatedRun);
      set({ blindValidationRun: invalidatedRun });
      get().showToast('Active Validation Run INVALIDATED BY CONFIG CHANGE', 'error');
    }

    const updatedWeights = { ...get().algorithmWeights, ...newWeights };
    set({ algorithmWeights: updatedWeights });

    const { spins, wheelType, windowSize } = get();
    const nextPrediction = generateCandidatePrediction(spins, wheelType, updatedWeights, windowSize);
    set({ currentPrediction: nextPrediction });
  },

  setWindowSize: (size: number) => {
    set({ windowSize: size });
    const { spins, wheelType, algorithmWeights } = get();
    const nextPrediction = generateCandidatePrediction(spins, wheelType, algorithmWeights, size);
    set({ currentPrediction: nextPrediction });
  },

  setEvaluationTargetFilter: async (filter: EvaluationTargetFilter) => {
    set({ evaluationTargetFilter: filter });
    const { activeSessionId, spins, wheelType, isAutoModeActive, pnlConfig } = get();
    if (!activeSessionId) return;

    const session = await db.sessions.get(activeSessionId);
    const cutoff = session?.activationCutoffIndex ?? 0;

    const recomputed = recomputeSessionHistory(activeSessionId, spins, wheelType, filter, isAutoModeActive, cutoff, pnlConfig);
    const recomputedTheory = recomputeTheorySessionHistory(activeSessionId, spins, wheelType, isAutoModeActive, cutoff, pnlConfig);

    set({
      latestSnapshot: recomputed.latestSnapshot,
      previousSnapshot: recomputed.previousSnapshot,
      performanceStats: recomputed.performanceStats,
      theorySnapshots: recomputedTheory.theorySnapshots,
      theoryEvaluations: recomputedTheory.theoryEvaluations,
      theoryStats: recomputedTheory.theoryStats,
    });
  },

  updatePnlConfig: async (newConfig: Partial<PnlConfig>) => {
    const { activeSessionId, pnlConfig, spins, wheelType, evaluationTargetFilter, isAutoModeActive } = get();
    const updatedPnlConfig: PnlConfig = {
      ...pnlConfig,
      ...newConfig,
    };

    set({ pnlConfig: updatedPnlConfig });

    if (activeSessionId) {
      await db.sessions.update(activeSessionId, { pnlConfig: updatedPnlConfig, updatedAt: Date.now() });

      const session = await db.sessions.get(activeSessionId);
      const cutoff = session?.activationCutoffIndex ?? 0;

      const recomputed = recomputeSessionHistory(
        activeSessionId,
        spins,
        wheelType,
        evaluationTargetFilter,
        isAutoModeActive,
        cutoff,
        updatedPnlConfig
      );

      const recomputedTheory = recomputeTheorySessionHistory(
        activeSessionId,
        spins,
        wheelType,
        isAutoModeActive,
        cutoff,
        updatedPnlConfig
      );

      await db.consolidatedSnapshots.where('sessionId').equals(activeSessionId).delete();
      await db.consolidatedEvaluations.where('sessionId').equals(activeSessionId).delete();
      if (recomputed.snapshots.length > 0) {
        await db.consolidatedSnapshots.bulkAdd(recomputed.snapshots);
      }
      if (recomputed.evaluations.length > 0) {
        await db.consolidatedEvaluations.bulkAdd(recomputed.evaluations);
      }

      set({
        latestSnapshot: recomputed.latestSnapshot,
        previousSnapshot: recomputed.previousSnapshot,
        evaluations: recomputed.evaluations,
        performanceStats: recomputed.performanceStats,
        theorySnapshots: recomputedTheory.theorySnapshots,
        theoryEvaluations: recomputedTheory.theoryEvaluations,
        theoryStats: recomputedTheory.theoryStats,
      });
    }

    get().showToast('P&L Configuration updated', 'info');
  },

  startValidationRun: async (name?: string) => {
    const { activeSessionId, spins, wheelType, algorithmWeights } = get();
    if (!activeSessionId) return false;

    const run: ValidationRun = {
      id: `val_${Date.now()}`,
      sessionId: activeSessionId,
      name: name || `Validation Run #${Date.now().toString().slice(-4)}`,
      wheelType,
      weights: { ...algorithmWeights },
      engineVersion: 'v2.1.0-canonical',
      candidateCount: 18,
      status: 'ACTIVE',
      startedAt: Date.now(),
      startSpinIndex: spins.length,
      totalEvaluatedSpins: 0,
      validHits: 0,
      validMisses: 0,
      observedCoverage: 0,
      fairCoverageReference: wheelType === 'American' ? 47.37 : 48.65,
      currentHitStreak: 0,
      longestHitStreak: 0,
      currentMissStreak: 0,
      longestMissStreak: 0,
    };

    await db.validationRuns.add(run);
    set({ activeValidationRun: run });
    get().showToast(`VALIDATION RUN STARTED — Engine settings frozen (${wheelType}, 18 Pockets)`, 'success');
    return true;
  },

  stopValidationRun: async () => {
    const { activeValidationRun } = get();
    if (!activeValidationRun) return;

    const updated: ValidationRun = {
      ...activeValidationRun,
      status: 'STOPPED',
      stoppedAt: Date.now(),
    };
    await db.validationRuns.put(updated);
    set({ activeValidationRun: null });
    get().showToast('Validation run ended & saved', 'info');
  },

  runResearchReplay: async () => {
    const { activeSessionId, spins, wheelType, algorithmWeights } = get();
    if (!activeSessionId) return [];

    const replayCycles: CanonicalPredictionCycle[] = [];
    let prev: CanonicalPredictionCycle | null = null;
    for (let i = 0; i < spins.length; i++) {
      let c = computeCanonicalPredictionCycle(activeSessionId, spins.slice(0, i), wheelType, algorithmWeights, prev);
      c = settleCanonicalPredictionCycle(c, spins[i], i + 1, spins);
      c.isResearchReplay = true;
      replayCycles.push(c);
      prev = c;
    }
    set({ researchReplayCycles: replayCycles });
    get().showToast(`Generated Research Replay for ${spins.length} spins (Labeled RESEARCH / BACKTEST)`, 'info');
    return replayCycles;
  },

  startBlindValidationRun: () => {
    const { activeSessionId, spins } = get();
    const sessionId = activeSessionId || 'default_session';
    const newRun = createNewBlindValidationRun(sessionId, spins.length);
    saveBlindValidationRun(newRun);
    set({ blindValidationRun: newRun });
    get().showToast('Started New V1 vs V2 Blind Validation Run (0 Spins Logged)', 'success');
  },

  stopBlindValidationRun: () => {
    const { blindValidationRun } = get();
    if (!blindValidationRun) return;
    const stoppedRun: BlindValidationRun = {
      ...blindValidationRun,
      status: 'STOPPED',
      stoppedAt: Date.now(),
    };
    saveBlindValidationRun(stoppedRun);
    set({ blindValidationRun: stoppedRun });
    get().showToast('Stopped Blind Validation Run', 'info');
  },

  exportBlindValidationRun: (format: 'json' | 'csv') => {
    const { blindValidationRun } = get();
    if (!blindValidationRun) {
      get().showToast('No active or completed validation run to export', 'error');
      return;
    }
    const content = format === 'json'
      ? exportValidationRunAsJson(blindValidationRun)
      : exportValidationRunAsCsv(blindValidationRun);
    const mimeType = format === 'json' ? 'application/json' : 'text/csv';
    const fileName = `blind-validation-v1-v2.${format}`;

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    get().showToast(`Exported ${fileName}`, 'success');
  },

  startPhase2ValidationRun: () => {
    const { activeSessionId, spins } = get();
    const sessionId = activeSessionId || 'default_session';
    const newRun = createNewPhase2ValidationRun(sessionId, spins.length);
    savePhase2ValidationRun(newRun);
    set({ phase2ValidationRun: newRun });
    get().showToast('Started Phase 2 + Two-Dozen Blind Validation Run (0 Spins Logged)', 'success');
  },

  stopPhase2ValidationRun: () => {
    const { phase2ValidationRun } = get();
    if (!phase2ValidationRun) return;
    const stoppedRun: Phase2BlindValidationRun = {
      ...phase2ValidationRun,
      status: 'STOPPED',
      stoppedAt: Date.now(),
    };
    savePhase2ValidationRun(stoppedRun);
    set({ phase2ValidationRun: stoppedRun });
    get().showToast('Stopped Phase 2 Validation Run', 'info');
  },

  exportPhase2Validation: (format: 'json' | 'csv' | 'twodozen_csv') => {
    const { phase2ValidationRun } = get();
    if (!phase2ValidationRun) {
      get().showToast('No active or completed Phase 2 validation run to export', 'error');
      return;
    }
    let content = '';
    let fileName = '';
    let mimeType = '';
    if (format === 'json') {
      content = exportPhase2ValidationAsJson(phase2ValidationRun);
      fileName = 'phase2-blind-validation.json';
      mimeType = 'application/json';
    } else if (format === 'csv') {
      content = exportPhase2ValidationAsCsv(phase2ValidationRun);
      fileName = 'phase2-blind-validation.csv';
      mimeType = 'text/csv';
    } else {
      content = exportTwoDozenValidationAsCsv(phase2ValidationRun);
      fileName = 'two-dozen-validation.csv';
      mimeType = 'text/csv';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    get().showToast(`Exported ${fileName}`, 'success');
  },

  startTwoDozenPhase3Run: () => {
    const { activeSessionId, spins } = get();
    const sessionId = activeSessionId || 'default_session';
    const newRun = createNewTwoDozenPhase3ValidationRun(sessionId, spins.length);
    saveTwoDozenPhase3ValidationRun(newRun);
    set({ twoDozenPhase3Run: newRun });
    get().showToast('Started Two-Dozen Phase 3 Blind Validation Run (0 Spins Logged)', 'success');
  },

  stopTwoDozenPhase3Run: () => {
    const { twoDozenPhase3Run } = get();
    if (!twoDozenPhase3Run) return;
    const stoppedRun: TwoDozenPhase3ValidationRun = {
      ...twoDozenPhase3Run,
      status: 'STOPPED',
      isConfigLocked: false,
    };
    saveTwoDozenPhase3ValidationRun(stoppedRun);
    set({ twoDozenPhase3Run: stoppedRun });
    get().showToast('Stopped Two-Dozen Phase 3 Validation Run', 'info');
  },

  exportTwoDozenPhase3Validation: (format: 'json' | 'csv' | 'summary_md') => {
    const { twoDozenPhase3Run } = get();
    if (!twoDozenPhase3Run) {
      get().showToast('No active or completed Two-Dozen Phase 3 validation run to export', 'error');
      return;
    }
    let content = '';
    let fileName = '';
    let mimeType = '';
    if (format === 'json') {
      content = exportTwoDozenPhase3ValidationAsJson(twoDozenPhase3Run);
      fileName = 'two-dozen-phase3-validation.json';
      mimeType = 'application/json';
    } else if (format === 'csv') {
      content = exportTwoDozenPhase3ValidationAsCsv(twoDozenPhase3Run);
      fileName = 'two-dozen-phase3-validation.csv';
      mimeType = 'text/csv';
    } else {
      content = exportTwoDozenPhase3SummaryMarkdown(twoDozenPhase3Run);
      fileName = 'two-dozen-phase3-summary.md';
      mimeType = 'text/markdown';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    get().showToast(`Exported ${fileName}`, 'success');
  },

  startColorValidationRun: () => {
    const { activeSessionId, spins } = get();
    const sessionId = activeSessionId || 'default_session';
    const newRun = createNewColorValidationRun(sessionId, spins.length);
    saveColorValidationRun(newRun);
    set({ colorValidationRun: newRun });
    get().showToast('Started Color Prediction Phase-1 Validation Run (0 Spins Logged)', 'success');
  },

  stopColorValidationRun: () => {
    const { colorValidationRun } = get();
    if (!colorValidationRun) return;
    const stoppedRun: ColorValidationRun = {
      ...colorValidationRun,
      status: 'STOPPED',
      isConfigLocked: false,
    };
    saveColorValidationRun(stoppedRun);
    set({ colorValidationRun: stoppedRun });
    get().showToast('Stopped Color Prediction Phase-1 Validation Run', 'info');
  },

  exportColorValidation: (format: 'json' | 'csv' | 'summary_md') => {
    const { colorValidationRun } = get();
    if (!colorValidationRun) {
      get().showToast('No active or completed Color validation run to export', 'error');
      return;
    }
    let content = '';
    let fileName = '';
    let mimeType = '';
    if (format === 'json') {
      content = exportColorValidationAsJson(colorValidationRun);
      fileName = 'color-phase1-validation.json';
      mimeType = 'application/json';
    } else if (format === 'csv') {
      content = exportColorValidationAsCsv(colorValidationRun);
      fileName = 'color-phase1-validation.csv';
      mimeType = 'text/csv';
    } else {
      content = exportColorSummaryMarkdown(colorValidationRun);
      fileName = 'color-phase1-summary.md';
      mimeType = 'text/markdown';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    get().showToast(`Exported ${fileName}`, 'success');
  },

  startColorP2ValidationRun: () => {
    const { activeSessionId, spins, colorP2ValidationRun } = get();
    const sessionId = activeSessionId || 'default_session';

    // 1. Archive previous run if one was active or present
    let archived: ColorP2ValidationRun | null = null;
    if (colorP2ValidationRun && colorP2ValidationRun.status !== 'PRE_FIX_DIAGNOSTIC') {
      archived = archiveColorP2RunAsDiagnostic(colorP2ValidationRun);
      saveColorPhase2DiagnosticRun(archived);
      try {
        db.colorP2ValidationRuns.put(archived).catch((e) => console.warn('[ColorPhase2] Dexie archive error:', e));
      } catch (e) {}
    }

    // 2. Create brand-new clean run starting at 0
    const newRun = createNewColorPhase2ValidationRun(sessionId, spins.length, spins);

    // 3. Immediately freeze Cycle #1 BEFORE any actual outcome arrives
    const initialCycle = freezeColorPhase2PreSpinCycle(newRun, spins);

    // 4. Persist run and Cycle #1 to Dexie and LocalStorage
    saveColorPhase2ValidationRun(newRun);
    try {
      db.colorP2ValidationRuns.put(newRun).catch((e) => console.warn('[ColorPhase2] Dexie put run error:', e));
      db.colorP2PredictionCycles.put(initialCycle).catch((e) => console.warn('[ColorPhase2] Dexie put cycle error:', e));
    } catch (e) {}

    // Synchronous state update so callers immediately have access to the active run
    set({
      colorP2ValidationRun: newRun,
      ...(archived ? { diagnosticColorP2Run: archived } : {}),
    });
    get().showToast('Clean Color Phase-2 Validation Run Started (Target: Spin #1)', 'success');
  },

  stopColorP2ValidationRun: () => {
    const { colorP2ValidationRun } = get();
    if (!colorP2ValidationRun) return;
    const stoppedRun: ColorP2ValidationRun = {
      ...colorP2ValidationRun,
      status: 'STOPPED',
      endedAt: Date.now(),
    };
    saveColorPhase2ValidationRun(stoppedRun);
    try {
      db.colorP2ValidationRuns.put(stoppedRun).catch((e) => console.warn('[ColorPhase2] Dexie stop run error:', e));
    } catch (e) {}
    set({ colorP2ValidationRun: stoppedRun });
    get().showToast('Stopped Color Phase-2 Blind Validation Run', 'info');
  },

  verifyColorP2Integrity: () => {
    const { colorP2ValidationRun, spins } = get();
    if (!colorP2ValidationRun) return null;
    return verifyColorPhase2Integrity(
      colorP2ValidationRun,
      colorP2ValidationRun.predictionCycles,
      colorP2ValidationRun.evaluations,
      spins
    );
  },

  exportColorP2Validation: (format: 'json' | 'csv' | 'summary_md') => {
    const { colorP2ValidationRun } = get();
    if (!colorP2ValidationRun) {
      get().showToast('No active or completed Color Phase-2 validation run to export', 'error');
      return;
    }
    let content = '';
    let fileName = '';
    let mimeType = '';
    if (format === 'json') {
      content = exportColorPhase2ValidationAsJson(colorP2ValidationRun);
      fileName = 'color-phase2-blind-validation.json';
      mimeType = 'application/json';
    } else if (format === 'csv') {
      content = exportColorPhase2ValidationAsCsv(colorP2ValidationRun);
      fileName = 'color-phase2-blind-validation.csv';
      mimeType = 'text/csv';
    } else {
      content = exportColorPhase2SummaryMarkdown(colorP2ValidationRun);
      fileName = 'color-phase2-summary.md';
      mimeType = 'text/markdown';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    get().showToast(`Exported ${fileName}`, 'success');
  },

  startColorP3ValidationRun: () => {
    const { spins } = get();
    // Create brand-new clean run starting at 0
    const newRun = createNewColorPhase3ValidationRun(spins);

    // Immediately freeze Cycle #1 BEFORE any actual outcome arrives
    const initialCycle = freezeColorPhase3PreSpinCycle(newRun, spins);

    // Persist run and Cycle #1 to Dexie and LocalStorage
    saveColorPhase3ValidationRun(newRun);
    try {
      db.colorP3ValidationRuns.put(newRun).catch((e) => console.warn('[ColorPhase3] Dexie put run error:', e));
      db.colorP3PredictionCycles.put(initialCycle).catch((e) => console.warn('[ColorPhase3] Dexie put cycle error:', e));
    } catch (e) {}

    // Synchronous state update
    set({
      colorP3ValidationRun: newRun,
    });
    get().showToast('Clean Color Phase-3 Validation Run Started (Target: Spin #1)', 'success');
  },

  stopColorP3ValidationRun: () => {
    const { colorP3ValidationRun } = get();
    if (!colorP3ValidationRun) return;
    const stoppedRun: ColorP3ValidationRun = {
      ...colorP3ValidationRun,
      status: 'STOPPED',
      endedAt: Date.now(),
    };
    saveColorPhase3ValidationRun(stoppedRun);
    try {
      db.colorP3ValidationRuns.put(stoppedRun).catch((e) => console.warn('[ColorPhase3] Dexie stop run error:', e));
    } catch (e) {}
    set({ colorP3ValidationRun: stoppedRun });
    get().showToast('Stopped Color Phase-3 Blind Validation Run', 'info');
  },

  verifyColorP3Integrity: () => {
    const { colorP3ValidationRun, spins } = get();
    if (!colorP3ValidationRun) return null;
    return verifyColorPhase3Integrity(
      colorP3ValidationRun,
      spins
    );
  },

  exportColorP3Validation: (format: 'json' | 'csv' | 'summary_md') => {
    const { colorP3ValidationRun } = get();
    if (!colorP3ValidationRun) {
      get().showToast('No active or completed Color Phase-3 validation run to export', 'error');
      return;
    }
    let content = '';
    let fileName = '';
    let mimeType = '';
    if (format === 'json') {
      content = exportColorPhase3ValidationAsJson(colorP3ValidationRun);
      fileName = 'color-phase3-blind-validation.json';
      mimeType = 'application/json';
    } else if (format === 'csv') {
      content = exportColorPhase3ValidationAsCsv(colorP3ValidationRun);
      fileName = 'color-phase3-blind-validation.csv';
      mimeType = 'text/csv';
    } else {
      content = exportColorPhase3SummaryMarkdown(colorP3ValidationRun);
      fileName = 'color-phase3-summary.md';
      mimeType = 'text/markdown';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    get().showToast(`Exported ${fileName}`, 'success');
  },

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen: (open: boolean) => set({ sidebarOpen: open }),
  toggleSystemIntegrityPanel: () => set((state) => ({ systemIntegrityPanelOpen: !state.systemIntegrityPanelOpen })),

  showToast: (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    set({ toast: { text, type } });
    setTimeout(() => {
      set({ toast: null });
    }, 4000);
  },

  clearToast: () => set({ toast: null }),
}));
