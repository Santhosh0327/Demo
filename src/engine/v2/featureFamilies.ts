import { SpinItem, WheelType } from '../../types/roulette';
import { EUROPEAN_WHEEL_SEQUENCE, getAllWheelNumbers } from '../../utils/rouletteRules';
import { normalizePocket } from '../../utils/candidateDiff';
import { computeTransitionModel } from './transitionModel';
import { computeMarkovModel } from './markovModel';
import { computeSectorTransitionModel } from './sectorTransitionModel';
import {
  CandidateDynamicsItem,
  CandidateState,
  FamilyDiagnostic,
  FamilyId,
} from './v2Types';

/**
 * Normalizes an array of numbers to 0..1 range.
 */
export function normalizeScoreArray(arr: number[]): number[] {
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  if (max === min) return arr.map(() => 0.5);
  return arr.map((val) => (val - min) / (max - min));
}

/**
 * FAMILY A — FREQUENCY / MOMENTUM
 * Inputs: global frequency, rolling frequency, EWMA, hot/cold, frequency momentum.
 */
export function computeFamilyAFrequency(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): FamilyDiagnostic {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const totalSpins = spins.length;
  const normSpins = spins.map((s) => normalizePocket(s.number));

  const rawPocketScores: Record<string, number> = {};
  allPockets.forEach((p) => (rawPocketScores[p] = 0));

  if (totalSpins === 0) {
    return {
      familyId: 'familyA_frequency',
      name: 'Family A — Frequency / Momentum',
      score: 0,
      reliability: 0,
      sampleSize: 0,
      activationState: 'INACTIVE',
      pocketScores: rawPocketScores,
    };
  }

  // Global Frequency
  const globalCounts: Record<string, number> = {};
  allPockets.forEach((p) => (globalCounts[p] = 0));
  normSpins.forEach((s) => (globalCounts[s] = (globalCounts[s] || 0) + 1));

  // Rolling Frequency (last 20)
  const last20 = normSpins.slice(-20);
  const rolling20Counts: Record<string, number> = {};
  allPockets.forEach((p) => (rolling20Counts[p] = 0));
  last20.forEach((s) => (rolling20Counts[s] = (rolling20Counts[s] || 0) + 1));

  // EWMA (alpha = 0.1)
  const ewmaMap: Record<string, number> = {};
  allPockets.forEach((p) => (ewmaMap[p] = 0));
  const alpha = 0.1;
  normSpins.forEach((s) => {
    allPockets.forEach((p) => {
      const match = p === s ? 1 : 0;
      ewmaMap[p] = alpha * match + (1 - alpha) * ewmaMap[p];
    });
  });

  // Frequency Momentum (last 10 vs previous 20)
  const last10 = normSpins.slice(-10);
  const prev20 = normSpins.slice(-30, -10);
  const mom10: Record<string, number> = {};
  const momPrev: Record<string, number> = {};
  allPockets.forEach((p) => {
    mom10[p] = 0;
    momPrev[p] = 0;
  });
  last10.forEach((s) => (mom10[s] = (mom10[s] || 0) + 1));
  prev20.forEach((s) => (momPrev[s] = (momPrev[s] || 0) + 1));

  allPockets.forEach((p) => {
    const globalFreq = globalCounts[p] / totalSpins;
    const rollFreq = rolling20Counts[p] / (last20.length || 1);
    const ewmaVal = ewmaMap[p];
    const momentum = (mom10[p] / (last10.length || 1)) - (momPrev[p] / (prev20.length || 1));

    // Combine signals into single normalized family score
    rawPocketScores[p] = 0.3 * globalFreq + 0.3 * rollFreq + 0.25 * ewmaVal + 0.15 * Math.max(0, momentum);
  });

  const rawValues = allPockets.map((p) => rawPocketScores[p]);
  const normValues = normalizeScoreArray(rawValues);

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p, idx) => {
    pocketScores[p] = Math.round(normValues[idx] * 10000) / 10000;
  });

  const meanScore = normValues.reduce((a, b) => a + b, 0) / allPockets.length;
  const reliability = Math.min(1.0, Math.round((totalSpins / 20) * 100) / 100);
  const activationState = reliability >= 0.5 ? 'ACTIVE' : reliability > 0 ? 'SPARSE' : 'INACTIVE';

  return {
    familyId: 'familyA_frequency',
    name: 'Family A — Frequency / Momentum',
    score: Math.round(meanScore * 1000) / 1000,
    reliability,
    sampleSize: totalSpins,
    activationState,
    pocketScores,
  };
}

/**
 * FAMILY B — RECENCY / GAP
 * Inputs: spins since last, normalized gap, rolling gap average.
 * Note: Descriptive recency score.
 */
export function computeFamilyBRecency(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): FamilyDiagnostic {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const totalSpins = spins.length;
  const normSpins = spins.map((s) => normalizePocket(s.number));

  const rawPocketScores: Record<string, number> = {};
  allPockets.forEach((p) => (rawPocketScores[p] = 0));

  if (totalSpins === 0) {
    return {
      familyId: 'familyB_recency',
      name: 'Family B — Recency / Gap',
      score: 0,
      reliability: 0,
      sampleSize: 0,
      activationState: 'INACTIVE',
      pocketScores: rawPocketScores,
    };
  }

  // Calculate spins since last appearance for each pocket
  const lastIndexMap: Record<string, number> = {};
  allPockets.forEach((p) => (lastIndexMap[p] = -1));
  normSpins.forEach((s, idx) => {
    lastIndexMap[s] = idx;
  });

  allPockets.forEach((p) => {
    const lastIdx = lastIndexMap[p];
    const gap = lastIdx === -1 ? totalSpins + 10 : totalSpins - 1 - lastIdx;
    
    // Recent pockets get higher recency score
    const recencyVal = Math.exp(-gap / 18.5); // 18.5 is half-life of 37
    const normalizedGapVal = Math.min(1.0, gap / 37.0);

    rawPocketScores[p] = 0.7 * recencyVal + 0.3 * (1 - normalizedGapVal);
  });

  const rawValues = allPockets.map((p) => rawPocketScores[p]);
  const normValues = normalizeScoreArray(rawValues);

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p, idx) => {
    pocketScores[p] = Math.round(normValues[idx] * 10000) / 10000;
  });

  const meanScore = normValues.reduce((a, b) => a + b, 0) / allPockets.length;
  const reliability = Math.min(1.0, Math.round((totalSpins / 15) * 100) / 100);
  const activationState = reliability >= 0.5 ? 'ACTIVE' : reliability > 0 ? 'SPARSE' : 'INACTIVE';

  return {
    familyId: 'familyB_recency',
    name: 'Family B — Recency / Gap',
    score: Math.round(meanScore * 1000) / 1000,
    reliability,
    sampleSize: totalSpins,
    activationState,
    pocketScores,
  };
}

/**
 * FAMILY C — TRANSITION / CONDITIONAL
 */
export function computeFamilyCTransition(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): FamilyDiagnostic {
  const modelRes = computeTransitionModel(spins, wheelType);
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const rawValues = allPockets.map((p) => modelRes.pocketScores[p] || 0);
  const normValues = normalizeScoreArray(rawValues);

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p, idx) => {
    pocketScores[p] = Math.round(normValues[idx] * 10000) / 10000;
  });

  const meanScore = normValues.reduce((a, b) => a + b, 0) / allPockets.length;
  const activationState = modelRes.reliability >= 0.3 ? 'ACTIVE' : modelRes.sampleSize > 0 ? 'SPARSE' : 'INACTIVE';

  return {
    familyId: 'familyC_transition',
    name: 'Family C — Transition / Conditional',
    score: Math.round(meanScore * 1000) / 1000,
    reliability: modelRes.reliability,
    sampleSize: modelRes.sampleSize,
    activationState,
    pocketScores,
  };
}

/**
 * FAMILY D — MARKOV / SEQUENCE
 */
export function computeFamilyDMarkov(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): FamilyDiagnostic {
  const markovRes = computeMarkovModel(spins, wheelType);
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const rawValues = allPockets.map((p) => markovRes.markovScore[p] || 0);
  const normValues = normalizeScoreArray(rawValues);

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p, idx) => {
    pocketScores[p] = Math.round(normValues[idx] * 10000) / 10000;
  });

  const meanScore = normValues.reduce((a, b) => a + b, 0) / allPockets.length;
  const activationState = markovRes.reliability >= 0.3 ? 'ACTIVE' : markovRes.sampleSize > 0 ? 'SPARSE' : 'INACTIVE';

  return {
    familyId: 'familyD_markov',
    name: 'Family D — Sequence / Markov',
    score: Math.round(meanScore * 1000) / 1000,
    reliability: markovRes.reliability,
    sampleSize: markovRes.sampleSize,
    activationState,
    pocketScores,
  };
}

/**
 * FAMILY E — WHEEL GEOMETRY
 * Inputs: European wheel position, physical wheel neighbours, sector density.
 */
export function computeFamilyEWheelGeometry(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): FamilyDiagnostic {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const totalSpins = spins.length;
  const normSpins = spins.map((s) => normalizePocket(s.number));

  const rawPocketScores: Record<string, number> = {};
  allPockets.forEach((p) => (rawPocketScores[p] = 0));

  if (totalSpins === 0) {
    return {
      familyId: 'familyE_wheelGeometry',
      name: 'Family E — Wheel Geometry',
      score: 0,
      reliability: 0,
      sampleSize: 0,
      activationState: 'INACTIVE',
      pocketScores: rawPocketScores,
    };
  }

  // European wheel order array
  const seq = EUROPEAN_WHEEL_SEQUENCE.map(normalizePocket);
  const seqLen = seq.length;

  // Build index map on wheel
  const wheelIndexMap = new Map<string, number>();
  seq.forEach((p, idx) => wheelIndexMap.set(p, idx));

  // Compute sector density around last 5 spins on physical wheel
  const recentSpins = normSpins.slice(-5);
  const decayWeights = [1.0, 0.8, 0.6, 0.4, 0.2];

  recentSpins.forEach((spinNum, spinAge) => {
    const spinWheelIdx = wheelIndexMap.get(spinNum);
    if (spinWheelIdx === undefined) return;
    const w = decayWeights[spinAge] || 0.2;

    allPockets.forEach((p) => {
      const pIdx = wheelIndexMap.get(p);
      if (pIdx === undefined) return;

      // Physical distance on circular wheel
      let dist = Math.abs(pIdx - spinWheelIdx);
      if (dist > seqLen / 2) dist = seqLen - dist;

      // Gaussian-like spatial density weight
      const geoWeight = Math.exp(-Math.pow(dist / 3.0, 2));
      rawPocketScores[p] += w * geoWeight;
    });
  });

  const rawValues = allPockets.map((p) => rawPocketScores[p]);
  const normValues = normalizeScoreArray(rawValues);

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p, idx) => {
    pocketScores[p] = Math.round(normValues[idx] * 10000) / 10000;
  });

  const meanScore = normValues.reduce((a, b) => a + b, 0) / allPockets.length;
  const reliability = Math.min(1.0, Math.round((totalSpins / 15) * 100) / 100);
  const activationState = reliability >= 0.5 ? 'ACTIVE' : reliability > 0 ? 'SPARSE' : 'INACTIVE';

  return {
    familyId: 'familyE_wheelGeometry',
    name: 'Family E — Wheel Geometry',
    score: Math.round(meanScore * 1000) / 1000,
    reliability,
    sampleSize: totalSpins,
    activationState,
    pocketScores,
  };
}

/**
 * FAMILY F — SECTOR TRANSITION
 */
export function computeFamilyFSectorTransition(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): FamilyDiagnostic {
  const sectorRes = computeSectorTransitionModel(spins, wheelType);
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const rawValues = allPockets.map((p) => sectorRes.sectorScores[p] || 0);
  const normValues = normalizeScoreArray(rawValues);

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p, idx) => {
    pocketScores[p] = Math.round(normValues[idx] * 10000) / 10000;
  });

  const meanScore = normValues.reduce((a, b) => a + b, 0) / allPockets.length;
  const activationState = sectorRes.reliability >= 0.3 ? 'ACTIVE' : sectorRes.sectorTransitionsCount > 0 ? 'SPARSE' : 'INACTIVE';

  return {
    familyId: 'familyF_sectorTransition',
    name: 'Family F — Sector Transition',
    score: Math.round(meanScore * 1000) / 1000,
    reliability: sectorRes.reliability,
    sampleSize: sectorRes.sectorTransitionsCount,
    activationState,
    pocketScores,
  };
}

/**
 * FAMILY G — CANDIDATE DYNAMICS
 * Tracks rank velocity, candidate age, 3-cycle rank velocity, and state transitions across cycles.
 */
export function computeFamilyGCandidateDynamics(
  spins: SpinItem[],
  wheelType: WheelType = 'European',
  previousDynamics?: Record<string, CandidateDynamicsItem>
): {
  diagnostic: FamilyDiagnostic;
  dynamicsMap: Record<string, CandidateDynamicsItem>;
} {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const totalSpins = spins.length;

  const rawPocketScores: Record<string, number> = {};
  const dynamicsMap: Record<string, CandidateDynamicsItem> = {};

  allPockets.forEach((p) => (rawPocketScores[p] = 0));

  allPockets.forEach((p) => {
    const prevItem = previousDynamics ? previousDynamics[p] : null;
    const prevRank = prevItem ? prevItem.currentRank : 19;
    const prevVel = prevItem ? prevItem.rankVelocity : 0;
    const prevAge = prevItem ? prevItem.candidateAge : 0;

    // Rank velocity estimate based on current frequency rank vs previous rank
    const currentRank = prevRank; // updated in aggregator after final ranking
    const rVel = prevVel;
    const sVel = prevItem ? prevItem.scoreVelocity : 0;
    const age = prevAge;

    let state: CandidateState = 'STABLE';
    if (rVel >= 3) state = 'RISING';
    else if (rVel <= -3) state = 'FALLING';
    else if (age <= 1 && prevRank > 18) state = 'NEWLY_EMERGING';

    dynamicsMap[p] = {
      number: p,
      currentRank,
      previousRank: prevRank,
      rankVelocity: rVel,
      threeCycleRankVelocity: prevItem ? prevItem.threeCycleRankVelocity : 0,
      scoreVelocity: sVel,
      candidateAge: age,
      consecutiveTop18Appearances: age,
      timeSinceTop18Entry: prevItem ? prevItem.timeSinceTop18Entry : 0,
      timeSinceTop18Exit: prevItem ? prevItem.timeSinceTop18Exit : 0,
      state,
    };

    // Score contribution: slight bonus for RISING and NEWLY_EMERGING candidates
    let bonus = 0.5;
    if (state === 'RISING') bonus = 0.8;
    else if (state === 'NEWLY_EMERGING') bonus = 0.7;
    else if (state === 'FALLING') bonus = 0.2;

    rawPocketScores[p] = bonus;
  });

  const rawValues = allPockets.map((p) => rawPocketScores[p]);
  const normValues = normalizeScoreArray(rawValues);

  const pocketScores: Record<string, number> = {};
  allPockets.forEach((p, idx) => {
    pocketScores[p] = Math.round(normValues[idx] * 10000) / 10000;
  });

  const meanScore = normValues.reduce((a, b) => a + b, 0) / allPockets.length;
  const reliability = Math.min(1.0, Math.round((totalSpins / 10) * 100) / 100);
  const activationState = reliability >= 0.5 ? 'ACTIVE' : reliability > 0 ? 'SPARSE' : 'INACTIVE';

  return {
    diagnostic: {
      familyId: 'familyG_candidateDynamics',
      name: 'Family G — Candidate Dynamics',
      score: Math.round(meanScore * 1000) / 1000,
      reliability,
      sampleSize: totalSpins,
      activationState,
      pocketScores,
    },
    dynamicsMap,
  };
}

/**
 * MULTI-WINDOW ANALYSIS
 * Calculates pocket signals across windows [5, 10, 20, 30, 50, 100, full]
 */
export function computeMultiWindowAnalysis(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): {
  shortTermScores: Record<string, number>;
  mediumTermScores: Record<string, number>;
  longTermScores: Record<string, number>;
  windowAgreement: number;
  windowDivergence: number;
} {
  const allPockets = getAllWheelNumbers(wheelType).map(normalizePocket);
  const windows = [5, 10, 20, 30, 50, 100, spins.length].filter((w) => w > 0);

  const windowFreqs: Record<number, Record<string, number>> = {};

  windows.forEach((w) => {
    const subSpins = spins.slice(-w).map((s) => normalizePocket(s.number));
    const subLen = subSpins.length || 1;
    const freqs: Record<string, number> = {};
    allPockets.forEach((p) => (freqs[p] = 0));
    subSpins.forEach((s) => (freqs[s] = (freqs[s] || 0) + 1));
    allPockets.forEach((p) => (freqs[p] = freqs[p] / subLen));
    windowFreqs[w] = freqs;
  });

  const shortTermScores: Record<string, number> = {};
  const mediumTermScores: Record<string, number> = {};
  const longTermScores: Record<string, number> = {};

  allPockets.forEach((p) => {
    const shortVal = ((windowFreqs[5]?.[p] || 0) + (windowFreqs[10]?.[p] || 0)) / 2;
    const medVal = ((windowFreqs[20]?.[p] || 0) + (windowFreqs[30]?.[p] || 0)) / 2;
    const longVal =
      ((windowFreqs[50]?.[p] || 0) + (windowFreqs[100]?.[p] || 0) + (windowFreqs[spins.length]?.[p] || 0)) / 3;

    shortTermScores[p] = Math.round(shortVal * 10000) / 10000;
    mediumTermScores[p] = Math.round(medVal * 10000) / 10000;
    longTermScores[p] = Math.round(longVal * 10000) / 10000;
  });

  // Calculate window agreement & divergence across top candidates
  let totalDiff = 0;
  let count = 0;
  allPockets.forEach((p) => {
    const diff = Math.abs(shortTermScores[p] - longTermScores[p]);
    totalDiff += diff;
    count++;
  });

  const avgDiff = totalDiff / (count || 1);
  const windowDivergence = Math.min(1.0, Math.round(avgDiff * 10 * 100) / 100);
  const windowAgreement = Math.max(0, Math.round((1 - windowDivergence) * 100) / 100);

  return {
    shortTermScores,
    mediumTermScores,
    longTermScores,
    windowAgreement,
    windowDivergence,
  };
}
