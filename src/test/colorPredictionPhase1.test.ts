import { describe, it, expect, beforeEach } from 'vitest';
import {
  BLACK_POCKETS,
  COLOR_PHASE1_CONFIG_HASH,
  COLOR_PHASE1_VERSION,
  getPocketColor,
  RAW_COLOR_REFERENCE,
  RED_POCKETS,
  RouletteColor,
  ZERO_POCKETS,
} from '../engine/colorPrediction/colorTypes';
import {
  calculateWilsonConfidenceInterval,
  calculateColorEntropy,
  verifyEuropeanColorMapping,
} from '../engine/colorPrediction/colorUtils';
import { computeColorPredictionCycle } from '../engine/colorPrediction/colorPredictionEngine';
import {
  createNewColorValidationRun,
  freezeColorPreSpinSnapshot,
  settleColorSpin,
  undoColorValidationSettlement,
} from '../engine/colorPrediction/colorValidation';
import { evaluateColorSignalQuality } from '../engine/colorPrediction/colorSignalQuality';
import { runColorDevelopmentReplay } from '../engine/colorPrediction/colorResearchReplay';
import { SpinItem } from '../types/roulette';

function createMockSpins(numbers: (number | string)[]): SpinItem[] {
  return numbers.map((n, i) => ({
    id: `spin_${i + 1}`,
    sessionId: 'session_test',
    number: String(n),
    timestamp: 1700000000000 + i * 60000,
    source: 'manual',
  }));
}

describe('Color Prediction Phase-1 Research Engine Suite', () => {
  // 1. European Roulette Color Mapping Tests
  describe('European Roulette Color Mapping', () => {
    it('maps pocket 0 strictly to ZERO', () => {
      expect(getPocketColor(0)).toBe('ZERO');
      expect(getPocketColor('0')).toBe('ZERO');
    });

    it('contains exactly 18 RED pockets and all map to RED', () => {
      expect(RED_POCKETS).toHaveLength(18);
      for (const pocket of RED_POCKETS) {
        expect(getPocketColor(pocket)).toBe('RED');
        expect(getPocketColor(pocket.toString())).toBe('RED');
      }
    });

    it('contains exactly 18 BLACK pockets and all map to BLACK', () => {
      expect(BLACK_POCKETS).toHaveLength(18);
      for (const pocket of BLACK_POCKETS) {
        expect(getPocketColor(pocket)).toBe('BLACK');
        expect(getPocketColor(pocket.toString())).toBe('BLACK');
      }
    });

    it('passes European Color Mapping verification with 37 distinct pockets', () => {
      const verification = verifyEuropeanColorMapping();
      expect(verification.isValid).toBe(true);
      expect(verification.redCount).toBe(18);
      expect(verification.blackCount).toBe(18);
      expect(verification.zeroCount).toBe(1);
      expect(verification.errors).toHaveLength(0);
    });

    it('has exact raw color reference of 18/37 (48.6486%)', () => {
      expect(RAW_COLOR_REFERENCE).toBeCloseTo(18 / 37, 8);
    });
  });

  // 2. Pre-Spin Settlement Logic Tests
  describe('Settlement Truth Table & Zero Loss', () => {
    let mockSpins: SpinItem[];

    beforeEach(() => {
      mockSpins = createMockSpins(Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 1 : 2)));
    });

    it('RED prediction + RED actual -> HIT', () => {
      const run = createNewColorValidationRun('sess_1', mockSpins.length);
      freezeColorPreSpinSnapshot(run, mockSpins);
      // Force predictedColor to RED on the pending snapshot for unit evaluation
      run.pendingPreSpinSnapshot!.predictedColor = 'RED';

      const record = settleColorSpin(run, '1', mockSpins.length + 1); // 1 is RED
      expect(record).not.toBeNull();
      expect(record!.isHit).toBe(true);
      expect(record!.isMiss).toBe(false);
      expect(record!.isNotBet).toBe(false);
      expect(run.hits).toBe(1);
      expect(run.misses).toBe(0);
    });

    it('RED prediction + BLACK actual -> MISS', () => {
      const run = createNewColorValidationRun('sess_1', mockSpins.length);
      freezeColorPreSpinSnapshot(run, mockSpins);
      run.pendingPreSpinSnapshot!.predictedColor = 'RED';

      const record = settleColorSpin(run, '2', mockSpins.length + 1); // 2 is BLACK
      expect(record).not.toBeNull();
      expect(record!.isHit).toBe(false);
      expect(record!.isMiss).toBe(true);
      expect(record!.isNotBet).toBe(false);
      expect(run.hits).toBe(0);
      expect(run.misses).toBe(1);
    });

    it('RED prediction + ZERO actual -> MISS and logs lossCausedByZero', () => {
      const run = createNewColorValidationRun('sess_1', mockSpins.length);
      freezeColorPreSpinSnapshot(run, mockSpins);
      run.pendingPreSpinSnapshot!.predictedColor = 'RED';

      const record = settleColorSpin(run, '0', mockSpins.length + 1);
      expect(record).not.toBeNull();
      expect(record!.isHit).toBe(false);
      expect(record!.isMiss).toBe(true);
      expect(record!.lossCausedByZero).toBe(true);
      expect(run.zeroCount).toBe(1);
      expect(run.zeroLossesCount).toBe(1);
    });

    it('BLACK prediction + BLACK actual -> HIT', () => {
      const run = createNewColorValidationRun('sess_1', mockSpins.length);
      freezeColorPreSpinSnapshot(run, mockSpins);
      run.pendingPreSpinSnapshot!.predictedColor = 'BLACK';

      const record = settleColorSpin(run, '4', mockSpins.length + 1); // 4 is BLACK
      expect(record).not.toBeNull();
      expect(record!.isHit).toBe(true);
      expect(record!.isMiss).toBe(false);
      expect(run.hits).toBe(1);
      expect(run.misses).toBe(0);
    });

    it('BLACK prediction + RED actual -> MISS', () => {
      const run = createNewColorValidationRun('sess_1', mockSpins.length);
      freezeColorPreSpinSnapshot(run, mockSpins);
      run.pendingPreSpinSnapshot!.predictedColor = 'BLACK';

      const record = settleColorSpin(run, '3', mockSpins.length + 1); // 3 is RED
      expect(record).not.toBeNull();
      expect(record!.isHit).toBe(false);
      expect(record!.isMiss).toBe(true);
      expect(run.hits).toBe(0);
      expect(run.misses).toBe(1);
    });

    it('BLACK prediction + ZERO actual -> MISS and logs lossCausedByZero', () => {
      const run = createNewColorValidationRun('sess_1', mockSpins.length);
      freezeColorPreSpinSnapshot(run, mockSpins);
      run.pendingPreSpinSnapshot!.predictedColor = 'BLACK';

      const record = settleColorSpin(run, '0', mockSpins.length + 1);
      expect(record).not.toBeNull();
      expect(record!.isHit).toBe(false);
      expect(record!.isMiss).toBe(true);
      expect(record!.lossCausedByZero).toBe(true);
      expect(run.zeroLossesCount).toBe(1);
    });

    it('NO_SIGNAL prediction -> NOT_BET (not counted as HIT or MISS)', () => {
      const run = createNewColorValidationRun('sess_1', mockSpins.length);
      freezeColorPreSpinSnapshot(run, mockSpins);
      run.pendingPreSpinSnapshot!.predictedColor = 'NO_SIGNAL';

      const record = settleColorSpin(run, '1', mockSpins.length + 1);
      expect(record).not.toBeNull();
      expect(record!.isHit).toBe(false);
      expect(record!.isMiss).toBe(false);
      expect(record!.isNotBet).toBe(true);
      expect(run.hits).toBe(0);
      expect(run.misses).toBe(0);
      expect(run.noSignalCount).toBe(1);
      expect(run.predictionsIssued).toBe(0);
      expect(run.totalSpins).toBe(1);
    });
  });

  // 3. Validation Lifecycle & Integrity Tests
  describe('Validation Lifecycle & Integrity', () => {
    it('initializes fresh validation with 0 spins, 0 hits, 0 misses, 0 predictions', () => {
      const run = createNewColorValidationRun('session_main', 200);
      expect(run.totalSpins).toBe(0);
      expect(run.predictionsIssued).toBe(0);
      expect(run.hits).toBe(0);
      expect(run.misses).toBe(0);
      expect(run.noSignalCount).toBe(0);
      expect(run.coverageRate).toBe(0);
      expect(run.historyCountBeforeStart).toBe(200);
      expect(run.isConfigLocked).toBe(true);
      expect(run.engineVersion).toBe(COLOR_PHASE1_VERSION);
      expect(run.configHash).toBe(COLOR_PHASE1_CONFIG_HASH);
    });

    it('strictly forbids duplicate settlements of the same spinNumber', () => {
      const spins: SpinItem[] = createMockSpins(['1', '2']);
      const run = createNewColorValidationRun('session_main', spins.length);
      const snap = freezeColorPreSpinSnapshot(run, spins);

      // First settlement succeeds
      settleColorSpin(run, '1', 3);
      expect(run.records).toHaveLength(1);

      // Attempting second settlement on same pending snapshot throws error
      run.pendingPreSpinSnapshot = snap;
      expect(() => {
        settleColorSpin(run, '1', 3);
      }).toThrow(/Duplicate settlement detected/);
    });

    it('freezes prediction BEFORE actual outcome (No future leakage)', () => {
      const historySpins: SpinItem[] = createMockSpins(['1', '3']);
      const run = createNewColorValidationRun('sess', historySpins.length);
      const snapshot = freezeColorPreSpinSnapshot(run, historySpins);

      expect(snapshot.historyLength).toBe(2);
      expect(snapshot.spinNumber).toBe(1);
      expect(snapshot.historyHash).toBeDefined();

      // Future outcome arrives
      const actualNumber = '5';
      const record = settleColorSpin(run, actualNumber, 3);
      expect(record!.preSpinSnapshot.historyLength).toBe(2);
    });

    it('proves immutability across reload', () => {
      const run = createNewColorValidationRun('sess', 10);
      const runJson = JSON.stringify(run);
      const restoredRun = JSON.parse(runJson);
      expect(restoredRun.engineVersion).toBe(COLOR_PHASE1_VERSION);
      expect(restoredRun.configHash).toBe(COLOR_PHASE1_CONFIG_HASH);
      expect(restoredRun.totalSpins).toBe(0);
    });
  });

  // 4. Undo Rollback & Replacement Tests
  describe('Undo Rollback & Replacement', () => {
    it('correctly rolls back latest settlement and allows replacement to settle cleanly', () => {
      const mockSpins: SpinItem[] = createMockSpins(['1', '2', '3']);

      const run = createNewColorValidationRun('sess_undo', mockSpins.length);

      // Spin #1 settlement
      freezeColorPreSpinSnapshot(run, mockSpins);
      run.pendingPreSpinSnapshot!.predictedColor = 'RED';
      settleColorSpin(run, '5', mockSpins.length + 1); // 5 is RED -> HIT

      expect(run.totalSpins).toBe(1);
      expect(run.hits).toBe(1);
      expect(run.records).toHaveLength(1);

      // User triggers Undo on latest spin
      const undone = undoColorValidationSettlement(run, mockSpins.length + 1);
      expect(undone).toBe(true);
      expect(run.totalSpins).toBe(0);
      expect(run.hits).toBe(0);
      expect(run.records).toHaveLength(0);
      // Pending pre-spin snapshot restored
      expect(run.pendingPreSpinSnapshot).not.toBeNull();
      expect(run.pendingPreSpinSnapshot!.spinNumber).toBe(1);

      // User enters replacement spin (e.g. '2' = BLACK -> MISS)
      const replacementRecord = settleColorSpin(run, '2', mockSpins.length + 1);
      expect(replacementRecord).not.toBeNull();
      expect(replacementRecord!.isHit).toBe(false);
      expect(replacementRecord!.isMiss).toBe(true);
      expect(run.totalSpins).toBe(1);
      expect(run.hits).toBe(0);
      expect(run.misses).toBe(1);
    });
  });

  // 5. Signal Quality States Reachability Tests
  describe('Signal Quality Reachability', () => {
    it('can reach STRONG signal quality', () => {
      const res = evaluateColorSignalQuality({
        redScore: 78,
        blackScore: 45,
        scoreMargin: 33,
        effectiveIndependentFamilies: 4.5,
        familyAgreement: 0.85,
        transitionReliability: 0.8,
        markovReliability: 0.85,
        motifReliability: 0.7,
        analogReliability: 0.75,
        regimeStability: 0.9,
        entropy: 0.65,
        sampleAdequacy: 0.8,
      });

      expect(res.label).toBe('STRONG');
      expect(res.isActionable).toBe(true);
      expect(res.shouldAbstain).toBe(false);
    });

    it('can reach MEDIUM signal quality', () => {
      const res = evaluateColorSignalQuality({
        redScore: 62,
        blackScore: 48,
        scoreMargin: 14,
        effectiveIndependentFamilies: 2.8,
        familyAgreement: 0.65,
        transitionReliability: 0.5,
        markovReliability: 0.5,
        motifReliability: 0.4,
        analogReliability: 0.4,
        regimeStability: 0.6,
        entropy: 0.78,
        sampleAdequacy: 0.6,
      });

      expect(res.label).toBe('MEDIUM');
      expect(res.isActionable).toBe(true);
      expect(res.shouldAbstain).toBe(false);
    });

    it('can reach WEAK signal quality', () => {
      const res = evaluateColorSignalQuality({
        redScore: 54,
        blackScore: 48,
        scoreMargin: 6,
        effectiveIndependentFamilies: 1.8,
        familyAgreement: 0.5,
        transitionReliability: 0.3,
        markovReliability: 0.3,
        motifReliability: 0.2,
        analogReliability: 0.2,
        regimeStability: 0.4,
        entropy: 0.88,
        sampleAdequacy: 0.4,
      });

      expect(res.label).toBe('WEAK');
      expect(res.isActionable).toBe(false);
      expect(res.shouldAbstain).toBe(false);
    });

    it('can reach NO_SIGNAL state', () => {
      const res = evaluateColorSignalQuality({
        redScore: 50,
        blackScore: 50,
        scoreMargin: 0,
        effectiveIndependentFamilies: 1.0,
        familyAgreement: 0.5,
        transitionReliability: 0.1,
        markovReliability: 0.1,
        motifReliability: 0,
        analogReliability: 0,
        regimeStability: 0.2,
        entropy: 0.99,
        sampleAdequacy: 0.1,
      });

      expect(res.label).toBe('NO_SIGNAL');
      expect(res.isActionable).toBe(false);
      expect(res.shouldAbstain).toBe(true);
    });
  });

  // 6. Retrospective Development Replay Walk-Forward Harness
  describe('Development Replay Harness', () => {
    it('executes walk-forward replay and strictly labels as RETROSPECTIVE DEVELOPMENT REPLAY', () => {
      // 50 synthetic test spins
      const syntheticSpins: SpinItem[] = createMockSpins(
        Array.from({ length: 50 }, (_, i) => (i * 3) % 37)
      );

      const replay = runColorDevelopmentReplay(syntheticSpins, 15, 'unit_test_synthetic_spins');
      expect(replay.label).toBe('RETROSPECTIVE DEVELOPMENT REPLAY');
      expect(replay.totalSpins).toBe(50);
      expect(replay.evaluatedSpins).toBe(35);
      expect(replay.engineVersion).toBe(COLOR_PHASE1_VERSION);
      expect(replay.configHash).toBe(COLOR_PHASE1_CONFIG_HASH);
      expect(replay.records).toHaveLength(35);
      expect(replay.predictionsIssued + replay.noSignalCount).toBe(35);
    });
  });
});
