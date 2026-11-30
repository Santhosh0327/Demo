import { SpinItem, WheelType } from '../../types/roulette';
import { normalizePocket } from '../../utils/candidateDiff';
import { computeHistoryHash } from '../../utils/canonicalEngine';
import { computeRegimeDetector } from '../v2/regimeDetector';
import {
  DozenId,
  DozenPair,
  DOZEN_POCKETS,
  getPocketDozen,
  DozenScoreEntry,
  TwoDozenPredictionCycle,
  DozenSignalQualityResult,
  SignalQualityLabelPhase2,
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
} from './v2Phase2Types';

export const TWO_DOZEN_ENGINE_VERSION = '2.1.0-research-twodozen';
export const TWO_DOZEN_CONFIG_HASH = 'twodozen_v2_frozen_2026_10_15';

export const TWO_DOZEN_FROZEN = Object.freeze({
  engineVersion: TWO_DOZEN_ENGINE_VERSION,
  configHash: TWO_DOZEN_CONFIG_HASH,
  rawCoverageReference: RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  createdAt: 1792100000000,
  isFrozen: true,
});

/**
 * Computes Shannon entropy over 3 dozen probabilities.
 */
function computeEntropy3(probs: number[]): number {
  let ent = 0;
  probs.forEach((p) => {
    if (p > 0.0001) ent -= p * Math.log2(p);
  });
  // Max entropy for 3 states is log2(3) ~ 1.585
  return Math.max(0, Math.min(1.585, ent));
}

/**
 * Predicts the next top 2 roulette dozens strictly prior to actual spin T.
 */
export function computeTwoDozenPrediction(
  spins: SpinItem[],
  wheelType: WheelType = 'European'
): TwoDozenPredictionCycle {
  const historyCount = spins.length;
  const targetSpinIndex = historyCount + 1;
  const historyHash = computeHistoryHash(spins);
  const predictionId = `pred_2d_${targetSpinIndex}_${Date.now()}`;

  const dozensList: DozenId[] = ['D1', 'D2', 'D3'];

  // Map spins to dozen history (ignoring or noting zeros)
  const dozenHistory: Array<{ dozen: DozenId | null; raw: string }> = spins.map((s) => ({
    dozen: getPocketDozen(s.number),
    raw: normalizePocket(s.number),
  }));

  const nonZeroDozens = dozenHistory.filter((d): d is { dozen: DozenId; raw: string } => d.dozen !== null);
  const zeroSpinsInHistory = dozenHistory.filter((d) => d.dozen === null).length;
  const zeroRateHistory = historyCount > 0 ? (zeroSpinsInHistory / historyCount) : (1 / 37);

  // 1. Multi-window Dozen Frequencies
  function calcWindowFreqs(windowLen: number): Record<DozenId, number> {
    const slice = nonZeroDozens.slice(-windowLen);
    const counts: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
    slice.forEach((s) => counts[s.dozen]++);
    const total = slice.length || 1;
    return {
      D1: counts.D1 / total,
      D2: counts.D2 / total,
      D3: counts.D3 / total,
    };
  }

  const w5 = calcWindowFreqs(5);
  const w15 = calcWindowFreqs(15);
  const w30 = calcWindowFreqs(30);
  const w60 = calcWindowFreqs(60);

  // 2. Dozen Recency (spins since last occurrence)
  const recencyGaps: Record<DozenId, number> = { D1: 99, D2: 99, D3: 99 };
  for (let i = dozenHistory.length - 1; i >= 0; i--) {
    const d = dozenHistory[i].dozen;
    if (d && recencyGaps[d] === 99) {
      recencyGaps[d] = dozenHistory.length - 1 - i;
    }
  }

  // 3. Dozen Transitions (3x3 transition matrix from last observed dozen)
  const transitionMatrix: Record<DozenId, Record<DozenId, number>> = {
    D1: { D1: 0, D2: 0, D3: 0 },
    D2: { D1: 0, D2: 0, D3: 0 },
    D3: { D1: 0, D2: 0, D3: 0 },
  };

  for (let i = 0; i < nonZeroDozens.length - 1; i++) {
    const from = nonZeroDozens[i].dozen;
    const to = nonZeroDozens[i + 1].dozen;
    transitionMatrix[from][to]++;
  }

  const lastObservedDozen = nonZeroDozens[nonZeroDozens.length - 1]?.dozen ?? null;
  const transitionProbs: Record<DozenId, number> = { D1: 1 / 3, D2: 1 / 3, D3: 1 / 3 };
  let transitionReliability = 0.1;

  if (lastObservedDozen) {
    const fromRow = transitionMatrix[lastObservedDozen];
    const totalTransitionsFromLast = fromRow.D1 + fromRow.D2 + fromRow.D3;
    if (totalTransitionsFromLast >= 3) {
      // Laplace smoothing with alpha = 1.0
      const denom = totalTransitionsFromLast + 3.0;
      transitionProbs.D1 = (fromRow.D1 + 1.0) / denom;
      transitionProbs.D2 = (fromRow.D2 + 1.0) / denom;
      transitionProbs.D3 = (fromRow.D3 + 1.0) / denom;
      transitionReliability = Math.min(1.0, totalTransitionsFromLast / 15);
    }
  }

  // 4. Dozen Order-2 Markov Transition
  const markovProbs: Record<DozenId, number> = { ...transitionProbs };
  if (nonZeroDozens.length >= 3) {
    const dMinus2 = nonZeroDozens[nonZeroDozens.length - 2].dozen;
    const dMinus1 = nonZeroDozens[nonZeroDozens.length - 1].dozen;

    const order2Counts: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
    let order2Total = 0;
    for (let i = 0; i < nonZeroDozens.length - 2; i++) {
      if (nonZeroDozens[i].dozen === dMinus2 && nonZeroDozens[i + 1].dozen === dMinus1) {
        order2Counts[nonZeroDozens[i + 2].dozen]++;
        order2Total++;
      }
    }

    if (order2Total >= 2) {
      const denom = order2Total + 3.0;
      dozensList.forEach((d) => {
        markovProbs[d] = 0.6 * ((order2Counts[d] + 1.0) / denom) + 0.4 * transitionProbs[d];
      });
    }
  }

  // 5. Short-vs-Long Momentum
  const momentum: Record<DozenId, number> = {
    D1: w5.D1 - w30.D1,
    D2: w5.D2 - w30.D2,
    D3: w5.D3 - w30.D3,
  };

  // 6. Aggregate Dozen Scores
  // Features combined: Freq(30%) + Recency(15%) + Transition(25%) + Markov(20%) + Momentum(10%)
  const rawScores: Record<DozenId, number> = { D1: 0, D2: 0, D3: 0 };
  dozensList.forEach((d) => {
    const fScore = 0.5 * w15[d] + 0.5 * w30[d];
    const rScore = Math.max(0, 1.0 - recencyGaps[d] / 15);
    const tScore = transitionProbs[d];
    const mScore = markovProbs[d];
    const momScore = Math.max(0, 0.5 + momentum[d]);

    rawScores[d] =
      0.30 * fScore +
      0.15 * rScore +
      0.25 * tScore +
      0.20 * mScore +
      0.10 * momScore;
  });

  // Sort dozens descending by score
  const sortedDozens = [...dozensList].sort((a, b) => rawScores[b] - rawScores[a]);

  const score1 = rawScores[sortedDozens[0]];
  const score2 = rawScores[sortedDozens[1]];
  const score3 = rawScores[sortedDozens[2]];

  const margin2vs3 = Math.max(0, score2 - score3);

  // Selected: Top 2 dozens; Excluded: 3rd dozen
  const selectedDozens: [DozenId, DozenId] = [sortedDozens[0], sortedDozens[1]];
  const excludedDozen: DozenId = sortedDozens[2];

  // Pair notation
  let selectedPair: DozenPair = 'D1_D2';
  const pairSet = new Set(selectedDozens);
  if (pairSet.has('D1') && pairSet.has('D2')) selectedPair = 'D1_D2';
  else if (pairSet.has('D1') && pairSet.has('D3')) selectedPair = 'D1_D3';
  else if (pairSet.has('D2') && pairSet.has('D3')) selectedPair = 'D2_D3';

  // Pockets covered = 24 unique numbers
  const pocketsCovered = [
    ...DOZEN_POCKETS[selectedDozens[0]],
    ...DOZEN_POCKETS[selectedDozens[1]],
  ];

  // Dozen Score Entries
  const dozenEntries: Record<DozenId, DozenScoreEntry> = {
    D1: {
      dozen: 'D1',
      pockets: DOZEN_POCKETS.D1,
      rank: (sortedDozens.indexOf('D1') + 1) as 1 | 2 | 3,
      score: Math.round(rawScores.D1 * 1000) / 1000,
      isSelected: sortedDozens[0] === 'D1' || sortedDozens[1] === 'D1',
      frequencyRate: Math.round(w30.D1 * 100) / 100,
      recencyGap: recencyGaps.D1,
      transitionScore: Math.round(transitionProbs.D1 * 1000) / 1000,
      markovScore: Math.round(markovProbs.D1 * 1000) / 1000,
      momentumScore: Math.round(momentum.D1 * 100) / 100,
    },
    D2: {
      dozen: 'D2',
      pockets: DOZEN_POCKETS.D2,
      rank: (sortedDozens.indexOf('D2') + 1) as 1 | 2 | 3,
      score: Math.round(rawScores.D2 * 1000) / 1000,
      isSelected: sortedDozens[0] === 'D2' || sortedDozens[1] === 'D2',
      frequencyRate: Math.round(w30.D2 * 100) / 100,
      recencyGap: recencyGaps.D2,
      transitionScore: Math.round(transitionProbs.D2 * 1000) / 1000,
      markovScore: Math.round(markovProbs.D2 * 1000) / 1000,
      momentumScore: Math.round(momentum.D2 * 100) / 100,
    },
    D3: {
      dozen: 'D3',
      pockets: DOZEN_POCKETS.D3,
      rank: (sortedDozens.indexOf('D3') + 1) as 1 | 2 | 3,
      score: Math.round(rawScores.D3 * 1000) / 1000,
      isSelected: sortedDozens[0] === 'D3' || sortedDozens[1] === 'D3',
      frequencyRate: Math.round(w30.D3 * 100) / 100,
      recencyGap: recencyGaps.D3,
      transitionScore: Math.round(transitionProbs.D3 * 1000) / 1000,
      markovScore: Math.round(markovProbs.D3 * 1000) / 1000,
      momentumScore: Math.round(momentum.D3 * 100) / 100,
    },
  };

  // 7. Dozen Signal Quality & Category Uncertainty
  const entropy = computeEntropy3([rawScores.D1, rawScores.D2, rawScores.D3]);
  const normEntropy = entropy / 1.585; // 0..1 (1.0 = maximum randomness/chaos)

  // Window agreement across horizons for top dozen
  const topDozen = sortedDozens[0];
  const wAggr = (w5[topDozen] >= 0.33 ? 1 : 0) + (w15[topDozen] >= 0.33 ? 1 : 0) + (w30[topDozen] >= 0.33 ? 1 : 0);
  const windowAgreement = wAggr / 3.0;

  // Signal Quality Score formula (0..100)
  // Gated by margin between #2 and #3, entropy, and transition reliability
  const sampleGating = Math.min(1.0, historyCount / 20);
  const marginScore = Math.min(40, (margin2vs3 / 0.08) * 40);
  const entropyScore = (1.0 - normEntropy) * 35;
  const transScore = transitionReliability * 25;

  const rawDozenScore = marginScore + entropyScore + transScore;
  const finalDozenSqScore = Math.max(0, Math.min(100, Math.round(sampleGating * rawDozenScore)));

  let dozenSqLabel: SignalQualityLabelPhase2 = 'NO_SIGNAL';
  if (finalDozenSqScore >= 65 && margin2vs3 >= 0.04 && sampleGating >= 0.7) {
    dozenSqLabel = 'STRONG';
  } else if (finalDozenSqScore >= 40 && sampleGating >= 0.4) {
    dozenSqLabel = 'MEDIUM';
  } else if (finalDozenSqScore >= 20) {
    dozenSqLabel = 'WEAK';
  } else {
    dozenSqLabel = 'NO_SIGNAL';
  }

  const signalQuality: DozenSignalQualityResult = {
    score: finalDozenSqScore,
    label: dozenSqLabel,
    margin2vs3: Math.round(margin2vs3 * 1000) / 1000,
    transitionReliability: Math.round(transitionReliability * 100) / 100,
    windowAgreement: Math.round(windowAgreement * 100) / 100,
    entropy: Math.round(entropy * 1000) / 1000,
    sampleSize: historyCount,
  };

  const regimeRes = computeRegimeDetector(spins, wheelType, 1.0 - windowAgreement);

  return {
    engineVersion: TWO_DOZEN_ENGINE_VERSION,
    configHash: TWO_DOZEN_CONFIG_HASH,
    predictionId,
    targetSpinIndex,
    historyCountBeforeSpin: historyCount,
    historyHashBeforeSpin: historyHash,
    createdAt: Date.now(),
    dozens: dozenEntries,
    selectedDozens,
    selectedPair,
    excludedDozen,
    pocketsCovered,
    signalQuality,
    regime: regimeRes.state,
    diagnostics: {
      entropy: Math.round(entropy * 1000) / 1000,
      multiWindowFrequencies: { w5, w15, w30, w60 },
      transitionMatrix,
      zeroSpinsInHistory,
      zeroRateHistory: Math.round(zeroRateHistory * 10000) / 100,
    },
  };
}
