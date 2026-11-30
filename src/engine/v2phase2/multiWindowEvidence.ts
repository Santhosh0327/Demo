import { SpinItem, WheelType } from '../../types/roulette';
import { getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { MultiWindowEvidence } from './v2Phase2Types';

/**
 * Computes cosine similarity between two numeric maps across pockets.
 */
function mapCosineSimilarity(mapA: Record<string, number>, mapB: Record<string, number>, keys: string[]): number {
  let dot = 0, normA = 0, normB = 0;
  keys.forEach((k) => {
    const valA = mapA[k] || 0;
    const valB = mapB[k] || 0;
    dot += valA * valB;
    normA += valA * valA;
    normB += valB * valB;
  });
  if (normA === 0 || normB === 0) return 0.5;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * PHASE 2 MULTI-WINDOW EVIDENCE
 *
 * Evaluates frequency distributions across multi-timescale horizons:
 * - Short-term: 5, 10 spins (captures instant hot bursts)
 * - Medium-term: 20, 30 spins (captures rotational momentum)
 * - Long-term: 50, 100, full history (captures statistical baselines)
 *
 * Measures structural concordance (windowAgreement) vs divergence (windowConflict).
 */
export function computeMultiWindowEvidence(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): MultiWindowEvidence {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const normSpins = spins.map((s) => normalizePocket(s.number));
  const total = normSpins.length;

  function windowFrequency(sliceSpins: string[]): Record<string, number> {
    const counts: Record<string, number> = {};
    allPockets.forEach((p) => (counts[p] = 0));
    sliceSpins.forEach((s) => (counts[s] = (counts[s] || 0) + 1));
    const len = sliceSpins.length || 1;
    const freqs: Record<string, number> = {};
    allPockets.forEach((p) => (freqs[p] = counts[p] / len));
    return freqs;
  }

  // Calculate window slices
  const w5 = windowFrequency(normSpins.slice(-5));
  const w10 = windowFrequency(normSpins.slice(-10));
  const w20 = windowFrequency(normSpins.slice(-20));
  const w30 = windowFrequency(normSpins.slice(-30));
  const w50 = windowFrequency(normSpins.slice(-50));
  const w100 = windowFrequency(normSpins.slice(-100));
  const wFull = windowFrequency(normSpins);

  // Group into composite multi-scale horizons
  const shortTermScore: Record<string, number> = {};
  const mediumTermScore: Record<string, number> = {};
  const longTermScore: Record<string, number> = {};

  allPockets.forEach((p) => {
    shortTermScore[p] = Math.round((0.5 * w5[p] + 0.5 * w10[p]) * 10000) / 10000;
    mediumTermScore[p] = Math.round((0.5 * w20[p] + 0.5 * w30[p]) * 10000) / 10000;
    longTermScore[p] = Math.round((0.3 * w50[p] + 0.3 * w100[p] + 0.4 * wFull[p]) * 10000) / 10000;
  });

  // Calculate pairwise cross-scale similarities
  const simShortMed = mapCosineSimilarity(shortTermScore, mediumTermScore, allPockets);
  const simMedLong = mapCosineSimilarity(mediumTermScore, longTermScore, allPockets);
  const simShortLong = mapCosineSimilarity(shortTermScore, longTermScore, allPockets);

  const avgSim = (simShortMed + simMedLong + simShortLong) / 3;
  const windowAgreement = Math.max(0, Math.min(1.0, Math.round(avgSim * 100) / 100));
  const windowConflict = Math.max(0, Math.min(1.0, Math.round((1.0 - windowAgreement) * 100) / 100));

  return {
    shortTermScore,
    mediumTermScore,
    longTermScore,
    windowAgreement,
    windowConflict,
  };
}
