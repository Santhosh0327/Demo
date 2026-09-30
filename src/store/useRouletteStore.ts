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
        await db.sessions.add(defaultSession);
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
          await db.predictionCycles.bulkAdd(generatedCycles);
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
    if (source === 'manual' && now - lastSpinTimestamp < 150) {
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

      if (!isAutoModeActive) {
        await db.spins.add(newSpin);
        const updatedSpins = [...spins, newSpin];
        set({
          spins: updatedSpins,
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

      await db.consolidatedEvaluations.add(evalRecord);
      const updatedEvaluations = [...get().evaluations, evalRecord];

      let updatedPredictions = [...get().predictions];
      if (get().currentPrediction) {
        const resolved = resolvePrediction(get().currentPrediction!, numberStr, spinId);
        await db.predictions.add(resolved);
        updatedPredictions.push(resolved);
        newSpin.snapshotId = resolved.id;
      }

      await db.spins.add(newSpin);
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
      await db.predictionCycles.put(settledCycle);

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
        await db.validationRuns.put(activeValidationRun);
      }

      // Compute upcoming canonical cycle for next spin
      const upcomingCycle = computeCanonicalPredictionCycle(
        activeSessionId,
        updatedSpins,
        wheelType,
        get().algorithmWeights,
        settledCycle
      );
      await db.predictionCycles.put(upcomingCycle);
      updatedCycles.push(upcomingCycle);

      // Map canonical cycles to ConsolidatedEvaluationRecord format so all UI components read from the same canonical source of truth
      const canonicalEvals: ConsolidatedEvaluationRecord[] = updatedCycles
        .filter((c) => c.evaluation === 'HIT' || c.evaluation === 'MISS' || c.evaluation === 'UNVERIFIABLE' || c.evaluation === 'INTEGRITY_ERROR')
        .map((c, idx) => convertCycleToEvaluationRecord(c, updatedSpins[idx]));

      set({ candidateUpdateStatus: 'CALCULATING' });

      const session = await db.sessions.get(activeSessionId);
      const cutoff = session?.activationCutoffIndex ?? 0;
      const recomputedTheory = recomputeTheorySessionHistory(
        activeSessionId,
        updatedSpins,
        wheelType,
        true,
        cutoff,
        get().pnlConfig
      );

      const nextSnapshot = computeCandidateSnapshot(
        activeSessionId,
        updatedSpins,
        wheelType,
        get().evaluationTargetFilter,
        preSpinSnapshot,
        get().pnlConfig
      );

      await db.consolidatedSnapshots.add(nextSnapshot);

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
        settledSpinKeys: updatedSettledKeys,
        isProcessingSpin: false,
        processingMessage: null,
      });
    } catch (err) {
      console.error('[processConfirmedSpin] Error processing spin transaction:', err);
      set({ candidateUpdateStatus: 'UPDATE_FAILED', isProcessingSpin: false, processingMessage: null });
      get().showToast('Error processing spin transaction', 'error');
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

    get().showToast(`Spin corrected to ${newNumber}`, 'success');
  },

  deleteSpin: async (spinId: string) => {
    const { activeSessionId, spins, wheelType, evaluationTargetFilter, algorithmWeights, windowSize, isAutoModeActive, pnlConfig } = get();
    if (!activeSessionId) return;

    await db.spins.delete(spinId);
    const updatedSpins = spins.filter((s) => s.id !== spinId);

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
