import { describe, it, expect } from 'vitest';
import { SpinItem } from '../types/roulette';
import { ENGINE_V1_FROZEN, computeCanonicalPredictionCycle } from '../utils/canonicalEngine';
import { ENGINE_V2_PHASE1_FROZEN, computeV2PredictionCycle } from '../engine/v2/ResearchEngineV2';
import {
  computeV2Phase2PredictionCycle,
  ENGINE_V2_PHASE2_FROZEN,
  ENGINE_V2_PHASE2_VERSION,
  V2_PHASE2_CONFIG_HASH,
} from '../engine/v2phase2/ResearchEnginePhase2';
import {
  computeTwoDozenPrediction,
  TWO_DOZEN_FROZEN,
  TWO_DOZEN_ENGINE_VERSION,
  TWO_DOZEN_CONFIG_HASH,
} from '../engine/v2phase2/twoDozenPredictor';
import {
  createNewPhase2ValidationRun,
  freezePhase2PreSpinSnapshot,
  settlePhase2ValidationSpin,
} from '../engine/v2phase2/phase2BlindValidation';
import { computeSignalQualityV2 } from '../engine/v2phase2/signalQualityV2';
import {
  getPocketDozen,
  RAW_TOP18_COVERAGE_REFERENCE,
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  DozenId,
} from '../engine/v2phase2/v2Phase2Types';

describe('RESEARCH ENGINE PHASE 2 & TWO-DOZEN SUITE', () => {
  // Test fixture of 30 mock spins
  const mockNumbers = [
    '26', '32', '15', '19', '4', '21', '2', '25', '17', '34',
    '6', '27', '13', '36', '11', '30', '8', '23', '10', '5',
    '24', '16', '33', '1', '20', '14', '31', '9', '22', '18'
  ];

  const mockSpins: SpinItem[] = mockNumbers.map((num, i) => ({
    id: `spin_${i + 1}`,
    sessionId: 'test_session',
    number: num,
    timestamp: 1000 + i * 60000,
    source: 'manual',
  }));

  // ========================================================
  // 1. ENGINE PRESERVATION & REGRESSION TESTS
  // ========================================================
  describe('Preservation of V1 and V2 Phase-1 Engines', () => {
    it('preserves V1 canonical configuration and frozen hash', () => {
      expect(ENGINE_V1_FROZEN.engineVersion).toBe('1.0.0-canonical');
      expect(ENGINE_V1_FROZEN.configHash).toBe('v1_canonical_frozen_hash_2026');
      expect(ENGINE_V1_FROZEN.weights).toBeDefined();

      const v1Cycle = computeCanonicalPredictionCycle('test_s', mockSpins, 'European', ENGINE_V1_FROZEN.weights);
      expect(v1Cycle.exactTop18.length).toBe(18);
    });

    it('preserves V2 Phase-1 configuration and frozen hash', () => {
      expect(ENGINE_V2_PHASE1_FROZEN.engineVersion).toBe('2.0.1-phase1');
      expect(ENGINE_V2_PHASE1_FROZEN.configHash).toBe('v2_phase1_frozen_2026_10_15');

      const v2p1Cycle = computeV2PredictionCycle('test_s', mockSpins, 'European');
      expect(v2p1Cycle.exactTop18.length).toBe(18);
    });

    it('creates Phase-2 with separate version and frozen config hash', () => {
      expect(ENGINE_V2_PHASE2_VERSION).toBe('2.1.0-research');
      expect(V2_PHASE2_CONFIG_HASH).toBe('v2_phase2_frozen_2026_10_15');
      expect(ENGINE_V2_PHASE2_FROZEN.engineVersion).toBe('2.1.0-research');
      expect(ENGINE_V2_PHASE2_FROZEN.configHash).toBe('v2_phase2_frozen_2026_10_15');
    });

    it('creates Two-Dozen module with separate version and config hash', () => {
      expect(TWO_DOZEN_ENGINE_VERSION).toBe('2.1.0-research-twodozen');
      expect(TWO_DOZEN_CONFIG_HASH).toBe('twodozen_v2_frozen_2026_10_15');
      expect(TWO_DOZEN_FROZEN.rawCoverageReference).toBeCloseTo(64.8649, 3);
    });
  });

  // ========================================================
  // 2. PHASE-2 TOP18 INVARIANTS & INTEGRITY
  // ========================================================
  describe('Phase-2 Top18 Invariants', () => {
    it('produces exactly 18 unique pockets within 0..36', () => {
      const cycle = computeV2Phase2PredictionCycle('test_s', mockSpins, 'European');
      expect(cycle.exactTop18.length).toBe(18);
      expect(new Set(cycle.exactTop18).size).toBe(18);

      cycle.exactTop18.forEach((p) => {
        const n = parseInt(p, 10);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(36);
      });
    });

    it('is strictly deterministic for identical history and configuration', () => {
      const c1 = computeV2Phase2PredictionCycle('test_s', mockSpins, 'European');
      const c2 = computeV2Phase2PredictionCycle('test_s', mockSpins, 'European');
      expect(c1.exactTop18).toEqual(c2.exactTop18);
      expect(c1.pocketScores).toEqual(c2.pocketScores);
    });

    it('has no future leakage (evaluated strictly against history through T-1)', () => {
      const hist30 = mockSpins.slice(0, 30);
      const hist29 = mockSpins.slice(0, 29);

      const c29 = computeV2Phase2PredictionCycle('test_s', hist29, 'European');
      const c30 = computeV2Phase2PredictionCycle('test_s', hist30, 'European');

      expect(c29.historyCountBeforeSpin).toBe(29);
      expect(c30.historyCountBeforeSpin).toBe(30);
      expect(c29.historyHashBeforeSpin).not.toBe(c30.historyHashBeforeSpin);
    });
  });

  // ========================================================
  // 3. SIGNAL QUALITY V2 REACHABILITY
  // ========================================================
  describe('Signal Quality V2 Four-State Reachability', () => {
    it('reaches STRONG under high reliability, high agreement, and clear separation', () => {
      const res = computeSignalQualityV2({
        familyReliability: 0.95,
        effectiveIndependentFamilies: 5,
        windowAgreement: 0.90,
        rankingSeparation: 0.08,
        regimeState: 'STABLE',
        regimeStrength: 0.90,
        boundaryInstability: 0.05,
        sampleSize: 60,
      });
      expect(res.label).toBe('STRONG');
      expect(res.score).toBeGreaterThanOrEqual(68);
    });

    it('reaches MEDIUM under moderate consistency', () => {
      const res = computeSignalQualityV2({
        familyReliability: 0.70,
        effectiveIndependentFamilies: 4,
        windowAgreement: 0.65,
        rankingSeparation: 0.03,
        regimeState: 'TRANSITIONING',
        regimeStrength: 0.50,
        boundaryInstability: 0.20,
        sampleSize: 40,
      });
      expect(res.label).toBe('MEDIUM');
      expect(res.score).toBeGreaterThanOrEqual(35);
      expect(res.score).toBeLessThan(65);
    });

    it('reaches WEAK under high boundary instability or low separation', () => {
      const res = computeSignalQualityV2({
        familyReliability: 0.45,
        effectiveIndependentFamilies: 3,
        windowAgreement: 0.40,
        rankingSeparation: 0.005,
        regimeState: 'HIGH_VOLATILITY',
        regimeStrength: 0.70,
        boundaryInstability: 0.60,
        sampleSize: 25,
      });
      expect(res.label).toBe('WEAK');
      expect(res.score).toBeGreaterThanOrEqual(15);
      expect(res.score).toBeLessThan(35);
    });

    it('reaches NO_SIGNAL under low information, severe conflict, or sparse samples', () => {
      const res = computeSignalQualityV2({
        familyReliability: 0.15,
        effectiveIndependentFamilies: 1,
        windowAgreement: 0.15,
        rankingSeparation: 0.001,
        regimeState: 'LOW_INFORMATION',
        regimeStrength: 0.10,
        boundaryInstability: 0.80,
        sampleSize: 5,
      });
      expect(res.label).toBe('NO_SIGNAL');
      expect(res.score).toBeLessThan(20);
    });
  });

  // ========================================================
  // 4. TWO-DOZEN PREDICTOR & HIT/MISS RULES
  // ========================================================
  describe('Two-Dozen Prediction Head & Zero Invariants', () => {
    it('correctly maps pockets to dozens and isolates 0', () => {
      expect(getPocketDozen('1')).toBe('D1');
      expect(getPocketDozen('12')).toBe('D1');
      expect(getPocketDozen('13')).toBe('D2');
      expect(getPocketDozen('24')).toBe('D2');
      expect(getPocketDozen('25')).toBe('D3');
      expect(getPocketDozen('36')).toBe('D3');
      expect(getPocketDozen('0')).toBeNull();
      expect(getPocketDozen('99')).toBeNull();
    });

    it('selects exactly two unique dozens covering 24 pockets', () => {
      const pred = computeTwoDozenPrediction(mockSpins, 'European');
      expect(pred.selectedDozens.length).toBe(2);
      expect(new Set(pred.selectedDozens).size).toBe(2);
      expect(['D1', 'D2', 'D3']).toContain(pred.selectedDozens[0]);
      expect(['D1', 'D2', 'D3']).toContain(pred.selectedDozens[1]);
      expect(pred.pocketsCovered.length).toBe(24);
      expect(new Set(pred.pocketsCovered).size).toBe(24);
      expect(pred.excludedDozen).not.toBe(pred.selectedDozens[0]);
      expect(pred.excludedDozen).not.toBe(pred.selectedDozens[1]);
    });

    // PART AH Explicit Test Cases:
    // D1 + D2:
    // actual 5 -> HIT, 18 -> HIT, 30 -> MISS, 0 -> MISS
    it('evaluates D1 + D2: 5 HIT, 18 HIT, 30 MISS, 0 MISS', () => {
      const selected: [DozenId, DozenId] = ['D1', 'D2'];
      function check(num: string): 'HIT' | 'MISS' {
        const d = getPocketDozen(num);
        return d !== null && selected.includes(d) ? 'HIT' : 'MISS';
      }
      expect(check('5')).toBe('HIT');
      expect(check('18')).toBe('HIT');
      expect(check('30')).toBe('MISS');
      expect(check('0')).toBe('MISS');
    });

    // D1 + D3:
    // actual 7 -> HIT, 31 -> HIT, 18 -> MISS, 0 -> MISS
    it('evaluates D1 + D3: 7 HIT, 31 HIT, 18 MISS, 0 MISS', () => {
      const selected: [DozenId, DozenId] = ['D1', 'D3'];
      function check(num: string): 'HIT' | 'MISS' {
        const d = getPocketDozen(num);
        return d !== null && selected.includes(d) ? 'HIT' : 'MISS';
      }
      expect(check('7')).toBe('HIT');
      expect(check('31')).toBe('HIT');
      expect(check('18')).toBe('MISS');
      expect(check('0')).toBe('MISS');
    });

    // D2 + D3:
    // actual 18 -> HIT, 29 -> HIT, 4 -> MISS, 0 -> MISS
    it('evaluates D2 + D3: 18 HIT, 29 HIT, 4 MISS, 0 MISS', () => {
      const selected: [DozenId, DozenId] = ['D2', 'D3'];
      function check(num: string): 'HIT' | 'MISS' {
        const d = getPocketDozen(num);
        return d !== null && selected.includes(d) ? 'HIT' : 'MISS';
      }
      expect(check('18')).toBe('HIT');
      expect(check('29')).toBe('HIT');
      expect(check('4')).toBe('MISS');
      expect(check('0')).toBe('MISS');
    });
  });

  // ========================================================
  // 5. FRESH-RUN BOUNDARY & LIFECYCLE TEST (PART AI)
  // ========================================================
  describe('Fresh-Run Boundary Lifecycle Test', () => {
    it('starts with 0 validation spins regardless of historical context length', () => {
      // Simulate 369 historical context spins
      const context369: SpinItem[] = [];
      for (let i = 1; i <= 369; i++) {
        context369.push({
          id: `spin_${i}`,
          sessionId: 'session_long',
          number: String((i % 37)),
          timestamp: 1000 + i,
          source: 'manual',
        });
      }

      // Initialize brand new validation run
      let run = createNewPhase2ValidationRun('session_long', context369.length);

      expect(run.startHistoryCount).toBe(369);
      expect(run.startSpinIndex).toBe(370);
      expect(run.totalSpins).toBe(0);
      expect(run.top18.v2p2.hits).toBe(0);
      expect(run.top18.v2p2.misses).toBe(0);
      expect(run.twoDozen.hits).toBe(0);
      expect(run.twoDozen.misses).toBe(0);
      expect(run.records.length).toBe(0);

      // Generate pre-spin predictions BEFORE entering spin 1
      const snap1 = freezePhase2PreSpinSnapshot(run, context369, 'European');
      expect(snap1).not.toBeNull();
      expect(snap1?.spinNumber).toBe(1);
      expect(snap1?.targetSpinIndex).toBe(370);

      // Validation spin count MUST still be 0 before settlement!
      expect(run.totalSpins).toBe(0);

      // Settle spin 1 with actual number '17'
      const spin370: SpinItem = {
        id: 'spin_370',
        sessionId: 'session_long',
        number: '17',
        timestamp: 1000 + 370,
        source: 'manual',
      };

      run = settlePhase2ValidationSpin(run, snap1!, spin370, context369);

      // Now Validation Spins = 1, History count = 370
      expect(run.totalSpins).toBe(1);
      expect(run.records.length).toBe(1);
      expect(run.records[0].spinNumber).toBe(1);
      expect(run.records[0].spinIndex).toBe(370);
      expect(run.records[0].actualNumber).toBe('17');

      // Append spin 1 to history and generate pre-spin prediction for spin 2
      const context370 = [...context369, spin370];
      const snap2 = freezePhase2PreSpinSnapshot(run, context370, 'European');
      expect(snap2?.spinNumber).toBe(2);
      expect(snap2?.targetSpinIndex).toBe(371);

      // Settle spin 2 with actual number '5'
      const spin371: SpinItem = {
        id: 'spin_371',
        sessionId: 'session_long',
        number: '5',
        timestamp: 1000 + 371,
        source: 'manual',
      };

      run = settlePhase2ValidationSpin(run, snap2!, spin371, context370);

      // Now Validation Spins = 2
      expect(run.totalSpins).toBe(2);
      expect(run.records.length).toBe(2);
      expect(run.records[1].spinNumber).toBe(2);
      expect(run.records[1].spinIndex).toBe(371);

      // Simulated reload: serializing and deserializing JSON
      const serialized = JSON.stringify(run);
      const reloaded = JSON.parse(serialized);

      expect(reloaded.totalSpins).toBe(2);
      expect(reloaded.startHistoryCount).toBe(369);
      expect(reloaded.records.length).toBe(2);
      expect(reloaded.records[0].actualNumber).toBe('17');
      expect(reloaded.records[1].actualNumber).toBe('5');
    });
  });

  // ========================================================
  // 6. CONFIG LOCK & IMMUTABILITY
  // ========================================================
  describe('Config Freeze & Invalidation Protection', () => {
    it('detects unauthorized config drift and locks validation', () => {
      let run = createNewPhase2ValidationRun('sess', 10);
      const snap = freezePhase2PreSpinSnapshot(run, mockSpins.slice(0, 10), 'European');

      // Tamper with config hash
      const tamperedRun = {
        ...run,
        v2Phase2ConfigHash: 'unauthorized_tampered_hash',
      };

      const result = settlePhase2ValidationSpin(
        tamperedRun,
        snap!,
        { id: 's11', sessionId: 'sess', number: '20', timestamp: 1234, source: 'manual' },
        mockSpins.slice(0, 10)
      );

      expect(result.status).toBe('INVALIDATED_BY_CONFIG_CHANGE');
      expect(result.isConfigLocked).toBe(true);
    });
  });
});
