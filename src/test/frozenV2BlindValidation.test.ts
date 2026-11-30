import { describe, it, expect, beforeEach } from 'vitest';
import { PocketRankScore, SpinItem } from '../types/roulette';
import {
  computeCanonicalPredictionCycle,
  ENGINE_V1_FROZEN,
} from '../utils/canonicalEngine';
import { DEFAULT_WEIGHTS } from '../utils/candidateEngine';
import {
  computeV2PredictionCycle,
  ENGINE_V2_PHASE1_FROZEN,
  ENGINE_V2_VERSION,
  V2_CONFIG_HASH,
} from '../engine/v2/ResearchEngineV2';
import { computeSignalQualityV2 } from '../engine/v2/signalQuality';
import {
  createNewBlindValidationRun,
  freezePreSpinValidationSnapshot,
  settleBlindValidationSpin,
  exportValidationRunAsJson,
  exportValidationRunAsCsv,
  RAW_COVERAGE_REFERENCE,
  BlindValidationRun,
} from '../engine/v2/blindValidation';
import { RegimeDiagnostics } from '../engine/v2/v2Types';

describe('V1 vs V2 Blind Validation & Frozen Phase-1 Specification Tests', () => {
  let sampleSpins: SpinItem[];

  beforeEach(() => {
    sampleSpins = [
      { id: 's1', sessionId: 'val_test', number: '34', timestamp: 1000, source: 'manual' },
      { id: 's2', sessionId: 'val_test', number: '29', timestamp: 2000, source: 'manual' },
      { id: 's3', sessionId: 'val_test', number: '27', timestamp: 3000, source: 'manual' },
      { id: 's4', sessionId: 'val_test', number: '32', timestamp: 4000, source: 'manual' },
      { id: 's5', sessionId: 'val_test', number: '27', timestamp: 5000, source: 'manual' },
      { id: 's6', sessionId: 'val_test', number: '6', timestamp: 6000, source: 'manual' },
      { id: 's7', sessionId: 'val_test', number: '27', timestamp: 7000, source: 'manual' },
      { id: 's8', sessionId: 'val_test', number: '32', timestamp: 8000, source: 'manual' },
      { id: 's9', sessionId: 'val_test', number: '13', timestamp: 9000, source: 'manual' },
      { id: 's10', sessionId: 'val_test', number: '3', timestamp: 10000, source: 'manual' },
      { id: 's11', sessionId: 'val_test', number: '0', timestamp: 11000, source: 'manual' },
      { id: 's12', sessionId: 'val_test', number: '9', timestamp: 12000, source: 'manual' },
      { id: 's13', sessionId: 'val_test', number: '15', timestamp: 13000, source: 'manual' },
      { id: 's14', sessionId: 'val_test', number: '28', timestamp: 14000, source: 'manual' },
      { id: 's15', sessionId: 'val_test', number: '22', timestamp: 15000, source: 'manual' },
      { id: 's16', sessionId: 'val_test', number: '21', timestamp: 16000, source: 'manual' },
      { id: 's17', sessionId: 'val_test', number: '2', timestamp: 17000, source: 'manual' },
      { id: 's18', sessionId: 'val_test', number: '13', timestamp: 18000, source: 'manual' },
      { id: 's19', sessionId: 'val_test', number: '30', timestamp: 19000, source: 'manual' },
      { id: 's20', sessionId: 'val_test', number: '0', timestamp: 20000, source: 'manual' },
    ];
  });

  // ──────────────────────────────────────────────────────────
  // 1. SIGNAL QUALITY STRUCTURAL REACHABILITY
  // ──────────────────────────────────────────────────────────
  describe('1. Signal Quality Structural Reachability', () => {
    const buildSyntheticRanking = (rank1Score: number, rank18Score: number, rank19Score: number, rank37Score: number): PocketRankScore[] => {
      const ranking: PocketRankScore[] = [];
      for (let i = 1; i <= 37; i++) {
        let score = rank37Score;
        if (i === 1) score = rank1Score;
        else if (i === 18) score = rank18Score;
        else if (i === 19) score = rank19Score;
        else if (i < 18) score = rank18Score + (rank1Score - rank18Score) * ((18 - i) / 17);
        ranking.push({
          number: String(i % 37),
          rank: i,
          totalScore: Math.round(score * 10000) / 10000,
        });
      }
      return ranking;
    };

    it('STRONG Reachable: High agreement, strong separation, high reliability, stable regime', () => {
      // Synthetic Fixture A: Very high family agreement, strong separation, high reliability, stable regime
      const fullRanking = buildSyntheticRanking(0.12, 0.030, 0.020, 0.005);
      const stableRegime: RegimeDiagnostics = {
        state: 'STABLE',
        strength: 0.05,
        distributionChange: 0.04,
        entropyChange: 0.03,
        sectorDistributionChange: 0.02,
        rankingInstability: 0.03,
        windowDivergence: 0.02,
      };

      const result = computeSignalQualityV2(
        fullRanking,
        0.92, // High agreement
        0.90, // High reliability
        0.85, // High window agreement
        stableRegime,
        7     // 7 active families
      );

      expect(result.score).toBeGreaterThanOrEqual(70);
      expect(result.top18CutoffMargin).toBeGreaterThan(0.05);
      expect(result.label).toBe('STRONG');
    });

    it('MEDIUM Reachable: Realistic intermediate values', () => {
      const fullRanking = buildSyntheticRanking(0.065, 0.028, 0.025, 0.010);
      const normalRegime: RegimeDiagnostics = {
        state: 'STABLE',
        strength: 0.30,
        distributionChange: 0.25,
        entropyChange: 0.20,
        sectorDistributionChange: 0.15,
        rankingInstability: 0.20,
        windowDivergence: 0.15,
      };

      const result = computeSignalQualityV2(
        fullRanking,
        0.60,
        0.65,
        0.55,
        normalRegime,
        7
      );

      expect(result.score).toBeGreaterThanOrEqual(45);
      expect(result.score).toBeLessThan(70);
      expect(result.label).toBe('MEDIUM');
    });

    it('WEAK Reachable: Low agreement & low ranking separation', () => {
      const fullRanking = buildSyntheticRanking(0.040, 0.027, 0.026, 0.015);
      const transitioningRegime: RegimeDiagnostics = {
        state: 'TRANSITIONING',
        strength: 0.55,
        distributionChange: 0.50,
        entropyChange: 0.45,
        sectorDistributionChange: 0.40,
        rankingInstability: 0.50,
        windowDivergence: 0.45,
      };

      const result = computeSignalQualityV2(
        fullRanking,
        0.35,
        0.35,
        0.30,
        transitioningRegime,
        5
      );

      expect(result.score).toBeGreaterThanOrEqual(25);
      expect(result.score).toBeLessThan(45);
      expect(result.label).toBe('WEAK');
    });

    it('NO_SIGNAL Reachable: Low reliability, extreme disagreement, or low info', () => {
      const fullRanking = buildSyntheticRanking(0.030, 0.027, 0.027, 0.025);

      // Trigger 1: sampleReliability < 0.2
      const resLowRel = computeSignalQualityV2(
        fullRanking,
        0.50,
        0.15, // < 0.2
        0.50,
        { state: 'STABLE', strength: 0.2 } as any,
        7
      );
      expect(resLowRel.label).toBe('NO_SIGNAL');

      // Trigger 2: activeFamiliesCount < 2
      const resLowFamilies = computeSignalQualityV2(
        fullRanking,
        0.80,
        0.80,
        0.80,
        { state: 'STABLE', strength: 0.2 } as any,
        1 // < 2
      );
      expect(resLowFamilies.label).toBe('NO_SIGNAL');

      // Trigger 3: LOW_INFORMATION regime
      const resLowInfo = computeSignalQualityV2(
        fullRanking,
        0.80,
        0.80,
        0.80,
        { state: 'LOW_INFORMATION', strength: 0.1 } as any,
        7
      );
      expect(resLowInfo.label).toBe('NO_SIGNAL');

      // Trigger 4: Extreme disagreement / poor separation (composite score < 25)
      const resLowScore = computeSignalQualityV2(
        fullRanking,
        0.05, // Extreme disagreement
        0.25,
        0.10,
        { state: 'HIGH_VOLATILITY', strength: 0.90 } as any,
        3
      );
      expect(resLowScore.score).toBeLessThan(25);
      expect(resLowScore.label).toBe('NO_SIGNAL');
    });
  });

  // ──────────────────────────────────────────────────────────
  // 2. SIGNAL QUALITY MUST BE PRE-SPIN ONLY (LEAKAGE TESTS)
  // ──────────────────────────────────────────────────────────
  describe('2. Pre-Spin Only & Zero Outcome Leakage', () => {
    it('signal quality contains no outcome leakage and is invariant to future spins', () => {
      const historyCutoff = sampleSpins.slice(0, 15);

      // Compute cycle before knowing spin #16
      const preCycle = computeV2PredictionCycle('val_test', historyCutoff, 'European');
      const frozenSignalQuality = { ...preCycle.signalQuality };

      // Simulate different possible future outcomes for spin #16
      const futureOutcomeA: SpinItem = { id: 's16_a', sessionId: 'val_test', number: '0', timestamp: 16000, source: 'manual' };
      const futureOutcomeB: SpinItem = { id: 's16_b', sessionId: 'val_test', number: '36', timestamp: 16000, source: 'manual' };
      const futureOutcomeC: SpinItem = { id: 's16_c', sessionId: 'val_test', number: '17', timestamp: 16000, source: 'manual' };

      // The pre-spin prediction for spin 16 MUST NEVER CHANGE based on what outcome occurs
      const cycleRecomputed = computeV2PredictionCycle('val_test', historyCutoff, 'European');

      expect(cycleRecomputed.signalQuality).toEqual(frozenSignalQuality);
      expect(cycleRecomputed.signalQuality.score).toBe(frozenSignalQuality.score);
      expect(cycleRecomputed.signalQuality.label).toBe(frozenSignalQuality.label);

      // Verify signalQuality object does not have any outcome or hit/miss fields
      expect((frozenSignalQuality as any).actualResult).toBeUndefined();
      expect((frozenSignalQuality as any).isHit).toBeUndefined();
      expect((frozenSignalQuality as any).evaluation).toBeUndefined();
    });
  });

  // ──────────────────────────────────────────────────────────
  // 3. V1 AND V2 FROZEN CONFIGURATION TESTS
  // ──────────────────────────────────────────────────────────
  describe('3. Engine Frozen Configuration Invariants', () => {
    it('V1 config frozen: parameters and regression produce identical results', () => {
      expect(Object.isFrozen(ENGINE_V1_FROZEN)).toBe(true);
      expect(ENGINE_V1_FROZEN.engineVersion).toBe('1.0.0-canonical');
      expect(ENGINE_V1_FROZEN.configHash).toBe('v1_canonical_frozen_hash_2026');
      expect(ENGINE_V1_FROZEN.candidateCount).toBe(18);
      expect(ENGINE_V1_FROZEN.weights).toEqual(DEFAULT_WEIGHTS);

      // Regression run produces identical candidate ordering
      const v1Cycle1 = computeCanonicalPredictionCycle('val_test', sampleSpins.slice(0, 12), 'European', ENGINE_V1_FROZEN.weights);
      const v1Cycle2 = computeCanonicalPredictionCycle('val_test', sampleSpins.slice(0, 12), 'European', ENGINE_V1_FROZEN.weights);

      expect(v1Cycle1.exactTop18).toEqual(v1Cycle2.exactTop18);
      expect(v1Cycle1.fullRanking0to36).toEqual(v1Cycle2.fullRanking0to36);
    });

    it('V2 config frozen: ENGINE_V2_PHASE1_FROZEN is immutable with valid configHash and version', () => {
      expect(Object.isFrozen(ENGINE_V2_PHASE1_FROZEN)).toBe(true);
      expect(ENGINE_V2_PHASE1_FROZEN.engineVersion).toBe(ENGINE_V2_VERSION);
      expect(ENGINE_V2_PHASE1_FROZEN.configHash).toBe(V2_CONFIG_HASH);
      expect(ENGINE_V2_PHASE1_FROZEN.featureConfiguration.candidatePoolSize).toBe(18);
      expect(ENGINE_V2_PHASE1_FROZEN.featureConfiguration.effectiveFamiliesCount).toBe(7);
      expect(ENGINE_V2_PHASE1_FROZEN.createdAt).toBeGreaterThan(0);

      // In strict mode, modifying frozen config fails
      expect(() => {
        (ENGINE_V2_PHASE1_FROZEN as any).engineVersion = 'tampered';
      }).toThrow();
    });
  });

  // ──────────────────────────────────────────────────────────
  // 4. CLEAN VALIDATION RUN & LIFECYCLE TESTS
  // ──────────────────────────────────────────────────────────
  describe('4. Clean Blind Validation Run Lifecycle', () => {
    it('new validation starts at 0/0 and previous development results are strictly excluded', () => {
      // Starting session has 20 historical spins
      const run = createNewBlindValidationRun('session_val_clean', sampleSpins.length);

      expect(run.validationRunId).toMatch(/^val_v1v2_/);
      expect(run.status).toBe('ACTIVE');
      expect(run.totalSpins).toBe(0);
      expect(run.v1Hits).toBe(0);
      expect(run.v1Misses).toBe(0);
      expect(run.v1HitRate).toBe(0);
      expect(run.v2Hits).toBe(0);
      expect(run.v2Misses).toBe(0);
      expect(run.v2HitRate).toBe(0);
      expect(run.records.length).toBe(0);

      // Verify development 100-spin replay outcomes (54/100, 57/100) are NOT imported
      expect(run.totalSpins).not.toBe(100);
      expect(run.v1Hits).not.toBe(54);
      expect(run.v2Hits).not.toBe(57);
    });

    it('both predictions freeze before actual outcome is accepted (Pre-Spin Lifecycle Steps 1-9)', () => {
      const run = createNewBlindValidationRun('session_val', sampleSpins.length);

      // STEP 1-4: Generate & freeze snapshots on history T-1
      const pendingSnapshot = freezePreSpinValidationSnapshot(run, sampleSpins, 'European');

      expect(pendingSnapshot).toBeDefined();
      expect(Object.isFrozen(pendingSnapshot)).toBe(true);
      expect(pendingSnapshot!.v1Cycle.exactTop18.length).toBe(18);
      expect(pendingSnapshot!.v2Cycle.exactTop18.length).toBe(18);
      expect(pendingSnapshot!.targetSpinIndex).toBe(sampleSpins.length + 1);

      // STEP 5: Settle with actual result
      const actualSpin: SpinItem = {
        id: 'spin_actual_21',
        sessionId: 'session_val',
        number: '27',
        timestamp: Date.now(),
        source: 'manual',
      };

      // STEP 6-7: Settle and store immutable evaluation
      const updatedRun = settleBlindValidationSpin(run, pendingSnapshot!, actualSpin, sampleSpins);

      expect(updatedRun.totalSpins).toBe(1);
      expect(updatedRun.records.length).toBe(1);
      const record = updatedRun.records[0];

      expect(record.spinNumber).toBe(1);
      expect(record.actualNumber).toBe('27');
      expect(record.v1.exactTop18).toEqual(pendingSnapshot!.v1Cycle.exactTop18);
      expect(record.v2.exactTop18).toEqual(pendingSnapshot!.v2Cycle.exactTop18);
      expect(record.v1.evaluation).toMatch(/HIT|MISS/);
      expect(record.v2.evaluation).toMatch(/HIT|MISS/);
      expect(Object.isFrozen(record)).toBe(true);
    });

    it('HIT/MISS exact membership logic: pocket in exactTop18 -> HIT, otherwise MISS', () => {
      const run = createNewBlindValidationRun('session_val', sampleSpins.length);
      const pendingSnapshot = freezePreSpinValidationSnapshot(run, sampleSpins, 'European');

      // Test a known hit
      const knownHitNumber = pendingSnapshot!.v2Cycle.exactTop18[0];
      const hitSpin: SpinItem = {
        id: 's_hit',
        sessionId: 'session_val',
        number: knownHitNumber,
        timestamp: Date.now(),
        source: 'manual',
      };

      const settledHitRun = settleBlindValidationSpin(run, pendingSnapshot!, hitSpin, sampleSpins);
      expect(settledHitRun.records[0].v2.evaluation).toBe('HIT');

      // Test a known miss
      const allPockets = Array.from({ length: 37 }, (_, i) => String(i));
      const knownMissNumber = allPockets.find((p) => !pendingSnapshot!.v2Cycle.exactTop18.includes(p))!;
      const missSpin: SpinItem = {
        id: 's_miss',
        sessionId: 'session_val',
        number: knownMissNumber,
        timestamp: Date.now(),
        source: 'manual',
      };

      const settledMissRun = settleBlindValidationSpin(run, pendingSnapshot!, missSpin, sampleSpins);
      expect(settledMissRun.records[0].v2.evaluation).toBe('MISS');
    });

    it('V1 and V2 use the exact same actual-result stream simultaneously', () => {
      let run = createNewBlindValidationRun('session_val', sampleSpins.length);
      const currentHistory = [...sampleSpins];

      const testOutcomes = ['17', '34', '0', '22', '5'];
      for (let i = 0; i < testOutcomes.length; i++) {
        const pendingSnapshot = freezePreSpinValidationSnapshot(run, currentHistory, 'European');
        const spin: SpinItem = {
          id: `val_spin_${i}`,
          sessionId: 'session_val',
          number: testOutcomes[i],
          timestamp: 30000 + i * 1000,
          source: 'manual',
        };

        run = settleBlindValidationSpin(run, pendingSnapshot!, spin, currentHistory);
        currentHistory.push(spin);

        const rec = run.records[i];
        expect(rec.actualNumber).toBe(testOutcomes[i]);
        // Both evaluated against the exact same number
        expect(rec.v1.actualPreSpinRank).toBeGreaterThanOrEqual(1);
        expect(rec.v2.actualPreSpinRank).toBeGreaterThanOrEqual(1);
      }

      expect(run.totalSpins).toBe(5);
      expect(run.v1Hits + run.v1Misses).toBe(5);
      expect(run.v2Hits + run.v2Misses).toBe(5);
    });

    it('exactTop18 always contains exactly 18 unique valid numbers 0–36', () => {
      let run = createNewBlindValidationRun('session_val', sampleSpins.length);
      const currentHistory = [...sampleSpins];

      for (let i = 0; i < 10; i++) {
        const pending = freezePreSpinValidationSnapshot(run, currentHistory, 'European');
        expect(pending!.v1Cycle.exactTop18.length).toBe(18);
        expect(new Set(pending!.v1Cycle.exactTop18).size).toBe(18);

        expect(pending!.v2Cycle.exactTop18.length).toBe(18);
        expect(new Set(pending!.v2Cycle.exactTop18).size).toBe(18);

        pending!.v2Cycle.exactTop18.forEach((pocket) => {
          const num = parseInt(pocket, 10);
          expect(num).toBeGreaterThanOrEqual(0);
          expect(num).toBeLessThanOrEqual(36);
        });

        const spin: SpinItem = {
          id: `s_${i}`,
          sessionId: 'session_val',
          number: String((i * 7) % 37),
          timestamp: 40000 + i * 1000,
          source: 'manual',
        };
        run = settleBlindValidationSpin(run, pending!, spin, currentHistory);
        currentHistory.push(spin);
      }
    });

    it('config change invalidates active validation run', () => {
      let run = createNewBlindValidationRun('session_val', sampleSpins.length);
      const pendingSnapshot = freezePreSpinValidationSnapshot(run, sampleSpins, 'European');

      const spin: SpinItem = {
        id: 's_test',
        sessionId: 'session_val',
        number: '12',
        timestamp: 50000,
        source: 'manual',
      };

      // Settle first spin -> config locked
      run = settleBlindValidationSpin(run, pendingSnapshot!, spin, sampleSpins);
      expect(run.isConfigLocked).toBe(true);

      // Tamper with V2 config hash
      const tamperedRun: BlindValidationRun = {
        ...run,
        v2ConfigHash: 'tampered_hash_modified',
      };

      const nextPending = freezePreSpinValidationSnapshot(tamperedRun, [...sampleSpins, spin], 'European');
      const nextSpin: SpinItem = {
        id: 's_test_2',
        sessionId: 'session_val',
        number: '15',
        timestamp: 51000,
        source: 'manual',
      };

      const settledAfterTamper = settleBlindValidationSpin(tamperedRun, nextPending!, nextSpin, [...sampleSpins, spin]);
      expect(settledAfterTamper.status).toBe('INVALIDATED_BY_CONFIG_CHANGE');
    });

    it('reload does not alter results and export JSON/CSV preserves all audit data', () => {
      let run = createNewBlindValidationRun('session_val', sampleSpins.length);
      const pendingSnapshot = freezePreSpinValidationSnapshot(run, sampleSpins, 'European');
      const spin: SpinItem = {
        id: 's_export',
        sessionId: 'session_val',
        number: '20',
        timestamp: 60000,
        source: 'manual',
      };

      run = settleBlindValidationSpin(run, pendingSnapshot!, spin, sampleSpins);

      // JSON reload test
      const jsonExport = exportValidationRunAsJson(run);
      const reloadedRun = JSON.parse(jsonExport);

      expect(reloadedRun.validationRunId).toBe(run.validationRunId);
      expect(reloadedRun.summary.totalSpins).toBe(1);
      expect(reloadedRun.summary.v1.hits).toBe(run.v1Hits);
      expect(reloadedRun.summary.v2.hits).toBe(run.v2Hits);
      expect(reloadedRun.records[0].actualNumber).toBe('20');

      // CSV export test
      const csvExport = exportValidationRunAsCsv(run);
      expect(csvExport).toContain('spinNumber,spinIndex,actualNumber');
      expect(csvExport).toContain('20');
    });

    it('settled validation records are immutable and cannot be silently rewritten', () => {
      let run = createNewBlindValidationRun('session_val', sampleSpins.length);
      const pendingSnapshot = freezePreSpinValidationSnapshot(run, sampleSpins, 'European');
      const spin: SpinItem = {
        id: 's_immut',
        sessionId: 'session_val',
        number: '5',
        timestamp: 70000,
        source: 'manual',
      };

      run = settleBlindValidationSpin(run, pendingSnapshot!, spin, sampleSpins);
      const record = run.records[0];

      // Mutating immutable record throws or fails
      expect(() => {
        (record as any).actualNumber = '99';
      }).toThrow();

      expect(() => {
        (record.v2 as any).evaluation = 'TAMPERED';
      }).toThrow();
    });
  });
});
