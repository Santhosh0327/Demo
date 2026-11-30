import { RouletteColor } from './colorPhase2Types';

export interface StreakFamilyResult {
  preference: 'RED' | 'BLACK' | 'NEUTRAL';
  currentStreakColor: RouletteColor | null;
  currentRunLength: number;
  alternationLength: number;
  repeatTendency: number;
  switchTendency: number;
  alternationStrength: number;
  evidenceContribution: number;
  redScore: number;
  blackScore: number;
}

/**
 * Feature Family D: Streak / Alternation Family
 * Measures:
 * - Current run length (consecutive RED or BLACK)
 * - Alternation run length (consecutive R-B or B-R flips)
 * - Historical empirical continuation rate for streaks of similar length
 * - Alternation strength
 * Strictly avoids gambler's fallacy: does NOT assume streak must end, nor that it must continue.
 * Applies Bayesian shrinkage towards neutral 50/50.
 */
export function computeColorPhase2StreakFamily(
  colorHistory: RouletteColor[]
): StreakFamilyResult {
  if (colorHistory.length < 5) {
    return {
      preference: 'NEUTRAL',
      currentStreakColor: null,
      currentRunLength: 0,
      alternationLength: 0,
      repeatTendency: 0.5,
      switchTendency: 0.5,
      alternationStrength: 0.5,
      evidenceContribution: 0,
      redScore: 50,
      blackScore: 50,
    };
  }

  // 1. Current streak
  const lastColor = colorHistory[colorHistory.length - 1];
  let runLength = 0;
  if (lastColor === 'RED' || lastColor === 'BLACK') {
    for (let i = colorHistory.length - 1; i >= 0; i--) {
      if (colorHistory[i] === lastColor) {
        runLength++;
      } else {
        break;
      }
    }
  }

  // 2. Current alternation streak
  let altLength = 1;
  for (let i = colorHistory.length - 1; i >= 1; i--) {
    const curr = colorHistory[i];
    const prev = colorHistory[i - 1];
    if (
      (curr === 'RED' && prev === 'BLACK') ||
      (curr === 'BLACK' && prev === 'RED')
    ) {
      altLength++;
    } else {
      break;
    }
  }

  // 3. Historical repeat vs switch tendency across non-zero transitions
  let repeatCount = 0;
  let switchCount = 0;
  for (let i = 0; i < colorHistory.length - 1; i++) {
    const c1 = colorHistory[i];
    const c2 = colorHistory[i + 1];
    if ((c1 === 'RED' || c1 === 'BLACK') && (c2 === 'RED' || c2 === 'BLACK')) {
      if (c1 === c2) repeatCount++;
      else switchCount++;
    }
  }

  const totalPairs = repeatCount + switchCount;
  // Bayesian smoothing with Beta(2, 2) prior centered at 0.5
  const repeatTendency = (repeatCount + 2) / (totalPairs + 4);
  const switchTendency = (switchCount + 2) / (totalPairs + 4);
  const alternationStrength = switchTendency;

  // Evidence contribution:
  // If in an active streak (e.g. length >= 2), we look at repeatTendency vs switchTendency
  let evidence = 0;
  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';

  if (lastColor === 'RED' || lastColor === 'BLACK') {
    if (altLength >= 3 && switchTendency > 0.53) {
      // In strong alternation mode: predict continuation of alternation
      const nextAltColor = lastColor === 'RED' ? 'BLACK' : 'RED';
      evidence = (switchTendency - 0.5) * Math.min(1.0, altLength / 5);
      preference = nextAltColor;
      if (nextAltColor === 'BLACK') evidence = -evidence;
    } else if (runLength >= 3) {
      // In streak: if repeatTendency is high, favor same color; if switchTendency is high, favor switch
      const streakBias = repeatTendency - 0.5;
      const sampleWeight = Math.min(1.0, totalPairs / 30);
      const scaledBias = streakBias * sampleWeight;

      if (lastColor === 'RED') {
        evidence = scaledBias; // positive favors RED repeat, negative favors BLACK switch
      } else {
        evidence = -scaledBias; // positive favors BLACK repeat (negative evidence), negative favors RED switch
      }

      if (Math.abs(evidence) > 0.04) {
        preference = evidence > 0 ? 'RED' : 'BLACK';
      }
    }
  }

  // Bound evidence to [-1, 1]
  evidence = Math.max(-1, Math.min(1, evidence));

  const redScore = Math.round((50 + evidence * 50) * 10) / 10;
  const blackScore = Math.round((50 - evidence * 50) * 10) / 10;

  return {
    preference,
    currentStreakColor: lastColor === 'ZERO' ? null : lastColor,
    currentRunLength: runLength,
    alternationLength: altLength,
    repeatTendency: Math.round(repeatTendency * 1000) / 1000,
    switchTendency: Math.round(switchTendency * 1000) / 1000,
    alternationStrength: Math.round(alternationStrength * 1000) / 1000,
    evidenceContribution: Math.round(evidence * 1000) / 1000,
    redScore,
    blackScore,
  };
}
