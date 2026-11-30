import { RouletteColor } from './colorPhase2Types';

export interface TransitionFamilyResult {
  preference: 'RED' | 'BLACK' | 'NEUTRAL';
  lastColor: RouletteColor;
  transitionSample: number;
  pRedAfterLast: number;
  pBlackAfterLast: number;
  transitionBias: number;
  evidenceContribution: number;
  redScore: number;
  blackScore: number;
}

/**
 * Feature Family C: 1st-Order Transition Family
 * Tracks 1st-order Markov transitions:
 * RED -> RED, RED -> BLACK, BLACK -> RED, BLACK -> BLACK
 * Uses Bayesian smoothing (Laplace prior: alpha=1, beta=1 -> neutral 0.5 prior).
 * ZERO in history is preserved; transitions from or to ZERO are handled as resets.
 * Strictly avoids gambler's fallacy logic.
 */
export function computeColorPhase2TransitionFamily(
  colorHistory: RouletteColor[]
): TransitionFamilyResult {
  if (colorHistory.length < 5) {
    return {
      preference: 'NEUTRAL',
      lastColor: colorHistory[colorHistory.length - 1] ?? 'ZERO',
      transitionSample: 0,
      pRedAfterLast: 0.5,
      pBlackAfterLast: 0.5,
      transitionBias: 0,
      evidenceContribution: 0,
      redScore: 50,
      blackScore: 50,
    };
  }

  const lastColor = colorHistory[colorHistory.length - 1];

  let rToR = 0;
  let rToB = 0;
  let bToR = 0;
  let bToB = 0;

  for (let i = 0; i < colorHistory.length - 1; i++) {
    const from = colorHistory[i];
    const to = colorHistory[i + 1];

    if (from === 'RED' && to === 'RED') rToR++;
    else if (from === 'RED' && to === 'BLACK') rToB++;
    else if (from === 'BLACK' && to === 'RED') bToR++;
    else if (from === 'BLACK' && to === 'BLACK') bToB++;
  }

  let fromCount = 0;
  let nextRedCount = 0;
  let nextBlackCount = 0;

  if (lastColor === 'RED') {
    fromCount = rToR + rToB;
    nextRedCount = rToR;
    nextBlackCount = rToB;
  } else if (lastColor === 'BLACK') {
    fromCount = bToR + bToB;
    nextRedCount = bToR;
    nextBlackCount = bToB;
  } else {
    // If last color was ZERO, we look at global R vs B transition tendency
    const totalTransitions = rToR + rToB + bToR + bToB;
    return {
      preference: 'NEUTRAL',
      lastColor: 'ZERO',
      transitionSample: totalTransitions,
      pRedAfterLast: 0.5,
      pBlackAfterLast: 0.5,
      transitionBias: 0,
      evidenceContribution: 0,
      redScore: 50,
      blackScore: 50,
    };
  }

  // Bayesian smoothing: (count + 1) / (total + 2)
  const pRed = (nextRedCount + 1) / (fromCount + 2);
  const pBlack = (nextBlackCount + 1) / (fromCount + 2);
  const bias = pRed - pBlack;

  // Reliability weight scales with sample size
  const reliability = Math.min(1.0, fromCount / 20);
  const evidence = bias * reliability;

  const preference: 'RED' | 'BLACK' | 'NEUTRAL' =
    fromCount >= 4 && evidence > 0.05
      ? 'RED'
      : fromCount >= 4 && evidence < -0.05
      ? 'BLACK'
      : 'NEUTRAL';

  const redScore = Math.round((50 + evidence * 50) * 10) / 10;
  const blackScore = Math.round((50 - evidence * 50) * 10) / 10;

  return {
    preference,
    lastColor,
    transitionSample: fromCount,
    pRedAfterLast: Math.round(pRed * 1000) / 1000,
    pBlackAfterLast: Math.round(pBlack * 1000) / 1000,
    transitionBias: Math.round(bias * 1000) / 1000,
    evidenceContribution: Math.round(evidence * 1000) / 1000,
    redScore,
    blackScore,
  };
}
