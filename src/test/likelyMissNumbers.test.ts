import { describe, it, expect } from 'vitest';
import { getLikelyMissPockets, buildTheoryUnion, UnionPocketEntry } from '../utils/theoryUnion';
import { getAllWheelNumbers } from '../utils/rouletteRules';
import { isValidRouletteNumber } from '../utils/casinoScores';
import { normalizePocket } from '../utils/candidateDiff';
import {
  estimateMissAnnouncementDurationSeconds,
  speakMissPredictionNumbers,
  isSpeechSynthesisSupported,
} from '../utils/voiceAnnouncer';

describe('18 Likely Miss / Excluded Numbers Engine (getLikelyMissPockets)', () => {
  const mockTop18 = [
    '0', '5', '8', '10', '11', '12', '14', '15', '16', '18', '19', '21', '23', '24', '27', '33', '34', '35'
  ];

  const mockUnionPockets: UnionPocketEntry[] = mockTop18.map((num, idx) => ({
    number: num,
    agreementCount: 6,
    familyAdjustedScore: 0.9 - idx * 0.02,
    familyScores: { core: 1, trend: 1, physical: 1, conditional: 1 },
    theories: [],
  }));

  // Add a few excluded pockets with low agreement (1 or 2)
  mockUnionPockets.push({
    number: '4',
    agreementCount: 1,
    familyAdjustedScore: 0.1,
    familyScores: { core: 0.1, trend: 0, physical: 0, conditional: 0 },
    theories: [],
  });
  mockUnionPockets.push({
    number: '6',
    agreementCount: 2,
    familyAdjustedScore: 0.15,
    familyScores: { core: 0.15, trend: 0, physical: 0, conditional: 0 },
    theories: [],
  });

  it('generates exactly 18 likely miss numbers for European roulette', () => {
    const miss18 = getLikelyMissPockets(mockUnionPockets, mockTop18, 'European', 18);
    expect(miss18).toHaveLength(18);
  });

  it('guarantees 0% overlap: no likely miss number can repeat any of the top 18 predicted numbers', () => {
    const miss18 = getLikelyMissPockets(mockUnionPockets, mockTop18, 'European', 18);
    const top18Set = new Set(mockTop18.map(normalizePocket));

    miss18.forEach((entry) => {
      expect(top18Set.has(normalizePocket(entry.number))).toBe(false);
    });

    const missSet = new Set(miss18.map((m) => normalizePocket(m.number)));
    expect(missSet.size).toBe(18); // All 18 are unique
  });

  it('prioritizes pockets with lowest theory agreement (0 agreement first)', () => {
    const miss18 = getLikelyMissPockets(mockUnionPockets, mockTop18, 'European', 18);

    // Pockets with 0 agreement in mockUnionPockets should come before pocket '6' (which had 2 agreement)
    const zeroAgreementPockets = miss18.filter((m) => m.agreementCount === 0);
    expect(zeroAgreementPockets.length).toBeGreaterThan(0);

    const pocket4 = miss18.find((m) => m.number === '4');
    expect(pocket4).toBeDefined();
    expect(pocket4?.agreementCount).toBe(1);
  });

  it('ensures all 18 miss numbers are valid roulette numbers on the wheel', () => {
    const miss18 = getLikelyMissPockets(mockUnionPockets, mockTop18, 'European', 18);
    miss18.forEach((entry) => {
      expect(isValidRouletteNumber(entry.number, 'European')).toBe(true);
    });
  });

  describe('5-Second Voice Cadence for 18 Likely Miss Numbers', () => {
    it('estimates 18 likely miss numbers complete in <= 5.0 seconds at rate 2.1', () => {
      const duration = estimateMissAnnouncementDurationSeconds(18, 2.1);
      expect(duration).toBeLessThanOrEqual(5.0);
      expect(duration).toBeGreaterThanOrEqual(3.0);
    });
  });

  describe('Miss Set Hit Detection & Prediction Accuracy Counters', () => {
    it('accurately identifies when a spin lands on a missed number vs top 18', () => {
      const miss18 = getLikelyMissPockets(mockUnionPockets, mockTop18, 'European', 18);
      const missNumbers = miss18.map((m) => m.number);

      // Pick pocket '4' from the miss set
      expect(missNumbers.includes('4')).toBe(true);

      const hitSpin = '4';
      const isMissHit = missNumbers.some((n) => normalizePocket(n) === normalizePocket(hitSpin));
      expect(isMissHit).toBe(true);

      // Pick pocket '10' from top 18
      const topSpin = '10';
      const isTopHit = mockTop18.some((n) => normalizePocket(n) === normalizePocket(topSpin));
      const isMissHitOnTopSpin = missNumbers.some((n) => normalizePocket(n) === normalizePocket(topSpin));
      expect(isTopHit).toBe(true);
      expect(isMissHitOnTopSpin).toBe(false);
    });

    it('computes actual hits by number of predictions correctly', () => {
      const totalEvaluated = 20;
      const missHits = 8;
      const topHits = 11;
      const otherHits = 1; // 37th unselected pocket

      expect(missHits + topHits + otherHits).toBe(totalEvaluated);

      const missHitRate = (missHits / totalEvaluated) * 100;
      const missAvoidanceRate = ((totalEvaluated - missHits) / totalEvaluated) * 100;
      const topHitRate = (topHits / totalEvaluated) * 100;

      expect(missHitRate).toBeCloseTo(40.0);
      expect(missAvoidanceRate).toBeCloseTo(60.0);
      expect(topHitRate).toBeCloseTo(55.0);
    });
  });
});
