import { describe, expect, it } from 'vitest';
import {
  computeMultiWindowMetrics,
  computePocketGapAnalysis,
  detectNGramPatterns,
  computeSessionRegime,
  computeDynamicWheelArc,
  computeCategoryConsensus,
  runV2PatternEngine,
  METHOD_FAMILY_MAP,
} from '../utils/patternEngineV2';
import { computeAllCandidateMethods } from '../utils/candidateEngineLab';
import { SpinItem } from '../types/roulette';

describe('Advanced Roulette Pattern & Strategy Engine V2 Tests', () => {
  const sampleSpins: SpinItem[] = [
    '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
    '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
    '7', '23', '14', '7', '23', '14', '7', '23', '14', '7', '23'
  ].map((n, i) => ({
    id: `spin_${i + 1}`,
    sessionId: 'test_v2_session',
    number: n,
    timestamp: Date.now() + i * 1000,
    source: 'manual',
  }));

  it('1. Existing 13 Methods Retained & Mapped to 6 Signal Families', () => {
    const allMethods = computeAllCandidateMethods(sampleSpins, 'European');
    const methodKeys = Object.keys(allMethods);
    expect(methodKeys.length).toBe(13);

    // Verify all 13 methods map to valid signal families
    methodKeys.forEach((mId) => {
      const family = METHOD_FAMILY_MAP[mId as keyof typeof METHOD_FAMILY_MAP];
      expect(family).toBeDefined();
    });
  });

  it('2. Multi-Window Analysis & Frequency Momentum Calculation', () => {
    const spinHistory = sampleSpins.map((s) => s.number);
    const metrics14 = computeMultiWindowMetrics('14', spinHistory);

    expect(metrics14.freq5).toBeGreaterThanOrEqual(1);
    expect(metrics14.freq10).toBeGreaterThanOrEqual(3);
    expect(metrics14.momentum).toBe('RISING');
    expect(['HOT_SHORT_TERM', 'HOT_PERSISTENT', 'WARMING']).toContain(metrics14.hotColdClassification);
  });

  it('3. Gap / Reappearance Analysis & Repeated Interval Patterns', () => {
    const spinHistory = sampleSpins.map((s) => s.number);
    const gapAnalysis14 = computePocketGapAnalysis('14', spinHistory);

    expect(gapAnalysis14.pocket).toBe('14');
    expect(gapAnalysis14.currentGap).toBeLessThan(5);
    expect(gapAnalysis14.classification).toBe('RECENT');
  });

  it('4. N-Gram Sequence Engine — 2-Step & 3-Step Pattern Detection with Support Requirement', () => {
    const spinHistory = sampleSpins.map((s) => s.number);
    const ngrams = detectNGramPatterns(spinHistory);

    expect(ngrams.length).toBeGreaterThan(0);
    const match14 = ngrams.find((ng) => ng.predictedPocket === '14');
    expect(match14).toBeDefined();
    expect(match14?.occurrences).toBeGreaterThanOrEqual(2);
  });

  it('5. Dynamic Wheel Sector Arc Concentration', () => {
    const spinHistory = sampleSpins.map((s) => s.number);
    const arc = computeDynamicWheelArc(spinHistory, 'European');

    if (arc) {
      expect(arc.pockets.length).toBe(7);
      expect(arc.observedHits).toBeGreaterThanOrEqual(3);
    }
  });

  it('6. Session Regime Classification', () => {
    const spinHistory = sampleSpins.map((s) => s.number);
    const regimeData = computeSessionRegime(spinHistory, 'European');

    expect(regimeData.regime).toBeDefined();
    expect(regimeData.confidence).toBeGreaterThanOrEqual(0);
  });

  it('7. Category Consensus Signals (Color, Dozen, Column, Odd/Even, High/Low)', () => {
    const spinHistory = sampleSpins.map((s) => s.number);
    const signals = computeCategoryConsensus(spinHistory);

    expect(['RED', 'BLACK', 'NEUTRAL']).toContain(signals.colorSignal.choice);
    expect(['D1', 'D2', 'D3', 'TIE']).toContain(signals.dozenSignal.choice);
    expect(['C1', 'C2', 'C3', 'TIE']).toContain(signals.columnSignal.choice);
    expect(['ODD', 'EVEN', 'NEUTRAL']).toContain(signals.oddEvenSignal.choice);
    expect(['HIGH', 'LOW', 'NEUTRAL']).toContain(signals.highLowSignal.choice);
  });

  it('8. Three Final Experimental Sets (A, B, C) & 2-of-3 / 3-of-3 Consensus', () => {
    const allMethods = computeAllCandidateMethods(sampleSpins, 'European');
    const v2Output = runV2PatternEngine(sampleSpins, 'European', allMethods);

    expect(Array.isArray(v2Output.setA)).toBe(true);
    expect(Array.isArray(v2Output.setB)).toBe(true);
    expect(Array.isArray(v2Output.setC)).toBe(true);

    // 2/3 Consensus subset verification
    v2Output.consensus2of3.forEach((pocket) => {
      const pData = v2Output.pockets[pocket];
      expect(pData.consensus2of3).toBe(true);
      const setMatches = [pData.isSetA, pData.isSetB, pData.isSetC].filter(Boolean).length;
      expect(setMatches).toBeGreaterThanOrEqual(2);
    });

    // 3/3 Consensus subset verification
    v2Output.consensus3of3.forEach((pocket) => {
      const pData = v2Output.pockets[pocket];
      expect(pData.consensus3of3).toBe(true);
      expect(pData.isSetA && pData.isSetB && pData.isSetC).toBe(true);
    });
  });

  it('9. Anti-Overfitting & Minimum History Abstain Rules', () => {
    const shortSpins: SpinItem[] = [
      { id: 's1', sessionId: 'short', number: '5', timestamp: Date.now(), source: 'manual' },
      { id: 's2', sessionId: 'short', number: '10', timestamp: Date.now(), source: 'manual' },
    ];
    const allMethods = computeAllCandidateMethods(shortSpins, 'European');
    const v2Output = runV2PatternEngine(shortSpins, 'European', allMethods);

    expect(v2Output.hasStrongSignal).toBe(false);
    expect(v2Output.signalStatusText).toContain('NO STRONG HISTORICAL SIGNAL');
  });

  it('10. Mandatory Look-Ahead Invariant Verification', () => {
    const allMethods = computeAllCandidateMethods(sampleSpins, 'European');
    const historyCount = sampleSpins.length; // 31

    // Valid cutoff: history length 31, predicting target 32
    const outputValid = runV2PatternEngine(sampleSpins, 'European', allMethods, historyCount + 1);
    expect(outputValid.lookAheadCheckPass).toBe(true);

    // Invalid look-ahead: history length 31, predicting target 25 (violates max(input) < target)
    const outputInvalid = runV2PatternEngine(sampleSpins, 'European', allMethods, 25);
    expect(outputInvalid.lookAheadCheckPass).toBe(false);
  });
});
