import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  loadPersistedMLInitSessions,
  savePersistedMLInitSessions,
  ML_RESEARCH_INITIALIZED_STORAGE_KEY,
  MLSessionInitMetadata,
} from '../components/liveAnalysis/MLHistoricalResearchPanel';
import {
  evaluateSessionHistoricalCutoffs,
  calculateCumulativeSimulatorMetrics,
  getSealedPreSpinState,
} from '../engine/mlResearch/historicalSimulatorEngine';
import { FROZEN_DECISION_THRESHOLDS } from '../engine/colorPhase3/colorPhase3Calibration';
import { generateColorPhase3Candidate } from '../engine/colorPhase3/colorPhase3Engine';
import { SpinItem } from '../types/roulette';

describe('ML Research Initialization & Phase-3 Diagnostics Verification Suite', () => {
  const dummySessionId = 'session_default';

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('Fix 1: Persistent ML Initialization per Session', () => {
    it('saves and loads session initialization status to/from localStorage', () => {
      expect(loadPersistedMLInitSessions()).toEqual({});

      const initData: Record<string, MLSessionInitMetadata> = {
        [dummySessionId]: {
          initializedAt: 1795460000000,
          initialSpinCount: 254,
          sessionId: dummySessionId,
        },
      };

      savePersistedMLInitSessions(initData);
      const reloaded = loadPersistedMLInitSessions();

      expect(reloaded[dummySessionId]).toBeDefined();
      expect(reloaded[dummySessionId].sessionId).toBe(dummySessionId);
      expect(reloaded[dummySessionId].initialSpinCount).toBe(254);
    });

    it('verifies session ID and prevents cross-session bleeding', () => {
      const multiSessionData: Record<string, MLSessionInitMetadata> = {
        session_A: { initializedAt: 1000, initialSpinCount: 55, sessionId: 'session_A' },
        session_B: { initializedAt: 2000, initialSpinCount: 60, sessionId: 'session_B' },
      };
      savePersistedMLInitSessions(multiSessionData);

      const loaded = loadPersistedMLInitSessions();
      expect(loaded['session_A'].sessionId).toBe('session_A');
      expect(loaded['session_B'].sessionId).toBe('session_B');
      expect(loaded['session_C']).toBeUndefined();
    });

    it('survives simulated page refresh and route navigation', () => {
      // 1. User initializes research in active session
      const initialMap: Record<string, MLSessionInitMetadata> = {
        [dummySessionId]: {
          initializedAt: Date.now(),
          initialSpinCount: 341,
          sessionId: dummySessionId,
        },
      };
      savePersistedMLInitSessions(initialMap);

      // 2. Simulate navigating to another route, unmounting component, then remounting
      const restoredMap = loadPersistedMLInitSessions();
      expect(restoredMap[dummySessionId]).toBeDefined();
      expect(restoredMap[dummySessionId].sessionId).toBe(dummySessionId);
      expect(restoredMap[dummySessionId].initialSpinCount).toBe(341);
    });
  });

  describe('Fix 1: Reactive Cutoff Recalculation on Add, Undo, and Correction', () => {
    // Generate deterministic 60-spin sequence (50 warmup + 10 evaluated)
    const baseSpins: number[] = [
      32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
      16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19,
      4, 21, 2, 25, 17, 34, 6, 27, 13, 36, // 50 warmup spins
      11, 30, 8, 23, 10, 5, 24, 16, 33, 1   // 10 evaluated spins
    ];

    it('recalculates historical cutoffs dynamically when new spins arrive without duplicate evaluations', () => {
      const initialEvals = evaluateSessionHistoricalCutoffs(baseSpins);
      expect(initialEvals.length).toBe(10); // cutoffs 50 to 59

      // Check uniqueness of cutoff indices
      const indices = initialEvals.map((e) => e.cutoffIndex);
      const uniqueIndices = new Set(indices);
      expect(uniqueIndices.size).toBe(initialEvals.length);

      // Add a 61st spin (spin 61 = pocket 20)
      const updatedSpins = [...baseSpins, 20];
      const updatedEvals = evaluateSessionHistoricalCutoffs(updatedSpins);
      expect(updatedEvals.length).toBe(11);
      expect(updatedEvals[10].cutoffIndex).toBe(60);
      expect(updatedEvals[10].actualPocket).toBe(20);

      // Prior 10 cutoffs are preserved intact
      for (let i = 0; i < 10; i++) {
        expect(updatedEvals[i].featureHash).toBe(initialEvals[i].featureHash);
        expect(updatedEvals[i].actualPocket).toBe(initialEvals[i].actualPocket);
      }
    });

    it('correctly reconciles evaluations on spin undo', () => {
      const spins61 = [...baseSpins, 20];
      const evals61 = evaluateSessionHistoricalCutoffs(spins61);
      expect(evals61.length).toBe(11);

      // Undo the last spin
      const spinsUndone = spins61.slice(0, 60);
      const evalsUndone = evaluateSessionHistoricalCutoffs(spinsUndone);
      expect(evalsUndone.length).toBe(10);
      expect(evalsUndone[evalsUndone.length - 1].cutoffIndex).toBe(59);
    });

    it('updates cumulative metrics reactively', () => {
      const evals = evaluateSessionHistoricalCutoffs(baseSpins);
      const metrics = calculateCumulativeSimulatorMetrics(evals);

      expect(metrics.cutoffsEvaluated).toBe(10);
      expect(metrics.models.logistic_regression.actionableDecisions).toBe(10);
      expect(metrics.models.logistic_regression.meanBrier).toBeGreaterThan(0);
      expect(metrics.models.gaussian_naive_bayes.actionableDecisions).toBeGreaterThan(0);
      expect(metrics.models.gradient_boosted_trees.abstentions).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Fix 2: Color Phase-3 NO_SIGNAL Diagnostic Reasons', () => {
    it('correctly calculates decision margin and identifies NO_SIGNAL threshold gating', () => {
      // Mock spins to evaluate candidate
      const mockSpins: SpinItem[] = Array.from({ length: 60 }, (_, i) => ({
        id: `spin_${i}`,
        sessionId: 'session_default',
        number: String(i % 37),
        timestamp: 1000 + i * 1000,
        source: 'manual',
      }));

      const candidate = generateColorPhase3Candidate(mockSpins);
      expect(candidate).toBeDefined();
      expect(candidate.pRed + candidate.pBlack).toBeCloseTo(1.0, 3);

      const actualMargin = Math.abs(candidate.pRed - 0.5);
      const requiredThreshold = FROZEN_DECISION_THRESHOLDS.noSignalMarginThreshold;

      expect(requiredThreshold).toBe(0.04);
      expect(FROZEN_DECISION_THRESHOLDS.noSignalMaxUncertainty).toBe(0.40);
      expect(FROZEN_DECISION_THRESHOLDS.minHistoryLength).toBe(50);
      expect(FROZEN_DECISION_THRESHOLDS.minIndependentEvidenceForSignal).toBe(2);

      // Verify that if margin is below 0.04, predictedColor must be NO_SIGNAL
      if (actualMargin < 0.04) {
        expect(candidate.predictedColor).toBe('NO_SIGNAL');
      }
    });
  });
});
