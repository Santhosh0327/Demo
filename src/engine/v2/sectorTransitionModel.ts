import { SpinItem, WheelType } from '../../types/roulette';
import { EUROPEAN_WHEEL_SEQUENCE, getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { SectorTransitionModelResult } from './v2Types';

/**
 * 6 Wheel Sectors based on European wheel arc order.
 * Each sector contains 6 (or 7) consecutive pockets on the physical wheel.
 */
export const WHEEL_SECTORS: string[][] = [
  ['0', '32', '15', '19', '4', '21'],       // Sector 0
  ['2', '25', '17', '34', '6', '27'],       // Sector 1
  ['13', '36', '11', '30', '8', '23'],      // Sector 2
  ['10', '5', '24', '16', '33', '1'],       // Sector 3
  ['20', '14', '31', '9', '22', '18'],      // Sector 4
  ['29', '7', '28', '12', '35', '3', '26']  // Sector 5
];

export function getPocketSectorIndex(numStr: string): number {
  const norm = normalizePocket(numStr);
  for (let s = 0; s < WHEEL_SECTORS.length; s++) {
    if (WHEEL_SECTORS[s].includes(norm)) {
      return s;
    }
  }
  return 0;
}

/**
 * Computes Sector-to-Sector transition probabilities with Laplace smoothing.
 */
export function computeSectorTransitionModel(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  alpha: number = 0.2
): SectorTransitionModelResult {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const rawScores: Record<string, number> = {};
  allPockets.forEach((p) => (rawScores[p] = 0));

  if (!spins || spins.length < 2) {
    const uniform = 1 / allPockets.length;
    allPockets.forEach((p) => (rawScores[p] = uniform));
    return {
      sectorScores: rawScores,
      sectorTransitionsCount: 0,
      reliability: 0,
    };
  }

  const normSpins = spins.map((s) => normalizePocket(s.number));
  const sectorIndices = normSpins.map(getPocketSectorIndex);
  const totalSectorTransitions = sectorIndices.length - 1;
  const lastSector = sectorIndices[sectorIndices.length - 1];

  // Count transitions from lastSector to all 6 target sectors
  const targetSectorCounts = [0, 0, 0, 0, 0, 0];
  let transitionsFromLastSector = 0;

  for (let i = 0; i < sectorIndices.length - 1; i++) {
    if (sectorIndices[i] === lastSector) {
      const nextSector = sectorIndices[i + 1];
      targetSectorCounts[nextSector]++;
      transitionsFromLastSector++;
    }
  }

  // Laplace-smoothed probability for each target sector
  const numSectors = 6;
  const targetSectorProbs = targetSectorCounts.map(
    (cnt) => (cnt + alpha) / (transitionsFromLastSector + alpha * numSectors)
  );

  // Assign sector score to each pocket based on its sector
  allPockets.forEach((p) => {
    const secIdx = getPocketSectorIndex(p);
    rawScores[p] = targetSectorProbs[secIdx];
  });

  // Normalize scores so max is 1.0
  const maxScore = Math.max(...Object.values(rawScores), 0.0001);
  const sectorScores: Record<string, number> = {};
  allPockets.forEach((p) => {
    sectorScores[p] = Math.round((rawScores[p] / maxScore) * 10000) / 10000;
  });

  const reliability = Math.min(
    1.0,
    Math.round((transitionsFromLastSector / 10) * 100) / 100
  );

  return {
    sectorScores,
    sectorTransitionsCount: transitionsFromLastSector,
    reliability,
  };
}
