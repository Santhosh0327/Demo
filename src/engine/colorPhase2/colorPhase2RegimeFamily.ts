import { Phase2Regime, RouletteColor } from './colorPhase2Types';

export interface RegimeFamilyResult {
  preference: 'RED' | 'BLACK' | 'NEUTRAL';
  detectedRegime: Phase2Regime;
  confidence: number;
  entropy: number;
  redRatioLong: number;
  evidenceContribution: number;
  redScore: number;
  blackScore: number;
}

/**
 * Feature Family E: Regime Family
 * Classifies pre-spin state into:
 * - BALANCED
 * - RED_DOMINANT
 * - BLACK_DOMINANT
 * - REPEAT_HEAVY
 * - SWITCH_HEAVY
 * - STREAKING
 * - ALTERNATING
 * - HIGH_ENTROPY
 * - LOW_ENTROPY
 * - TRANSITIONING
 * Strictly uses ONLY prior spins.
 */
export function computeColorPhase2RegimeFamily(
  colorHistory: RouletteColor[]
): RegimeFamilyResult {
  if (colorHistory.length < 5) {
    return {
      preference: 'NEUTRAL',
      detectedRegime: 'BALANCED',
      confidence: 0.5,
      entropy: 1.0,
      redRatioLong: 0.5,
      evidenceContribution: 0,
      redScore: 50,
      blackScore: 50,
    };
  }

  // 1. Windows: short (10), medium (25), long (50 or full)
  const shortHistory = colorHistory.slice(-10);
  const medHistory = colorHistory.slice(-25);

  let shortR = 0, shortB = 0;
  for (const c of shortHistory) {
    if (c === 'RED') shortR++;
    else if (c === 'BLACK') shortB++;
  }
  const shortTotal = shortR + shortB;
  const shortRedRatio = shortTotal > 0 ? shortR / shortTotal : 0.5;

  let medR = 0, medB = 0;
  for (const c of medHistory) {
    if (c === 'RED') medR++;
    else if (c === 'BLACK') medB++;
  }
  const medTotal = medR + medB;
  const medRedRatio = medTotal > 0 ? medR / medTotal : 0.5;

  // 2. Shannon Entropy over medium window (up to 30 spins)
  const pR = medRedRatio;
  const pB = 1 - pR;
  let entropy = 1.0;
  if (pR > 0.001 && pB > 0.001) {
    entropy = -(pR * Math.log2(pR) + pB * Math.log2(pB));
  }

  // 3. Repeat vs Switch rates
  let repeats = 0, switches = 0;
  for (let i = 0; i < medHistory.length - 1; i++) {
    const c1 = medHistory[i];
    const c2 = medHistory[i + 1];
    if ((c1 === 'RED' || c1 === 'BLACK') && (c2 === 'RED' || c2 === 'BLACK')) {
      if (c1 === c2) repeats++;
      else switches++;
    }
  }
  const totalTransitions = repeats + switches;
  const repeatRate = totalTransitions > 0 ? repeats / totalTransitions : 0.5;
  const switchRate = totalTransitions > 0 ? switches / totalTransitions : 0.5;

  // 4. Streak & alternation check on recent spins
  let streakLen = 1;
  const lastColor = colorHistory[colorHistory.length - 1];
  for (let i = colorHistory.length - 2; i >= 0; i--) {
    if (colorHistory[i] === lastColor && lastColor !== 'ZERO') streakLen++;
    else break;
  }

  let altLen = 1;
  for (let i = colorHistory.length - 1; i >= 1; i--) {
    const c1 = colorHistory[i];
    const c2 = colorHistory[i - 1];
    if ((c1 === 'RED' && c2 === 'BLACK') || (c1 === 'BLACK' && c2 === 'RED')) {
      altLen++;
    } else {
      break;
    }
  }

  // 5. Classification
  let regime: Phase2Regime = 'BALANCED';
  let confidence = 0.5;
  let evidence = 0;
  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';

  // Priority classification hierarchy
  if (Math.abs(shortRedRatio - medRedRatio) > 0.22 && colorHistory.length >= 15) {
    regime = 'TRANSITIONING';
    confidence = 0.7;
    // During transitioning, momentum points in direction of short ratio
    evidence = (shortRedRatio - 0.5) * 0.4;
  } else if (streakLen >= 4) {
    regime = 'STREAKING';
    confidence = 0.85;
    // Regime identifies the state; evidence remains conservative
    evidence = lastColor === 'RED' ? 0.08 : -0.08;
  } else if (altLen >= 4) {
    regime = 'ALTERNATING';
    confidence = 0.85;
    evidence = lastColor === 'RED' ? -0.1 : 0.1; // predict next flip
  } else if (entropy < 0.85) {
    regime = 'LOW_ENTROPY';
    confidence = 0.75;
    evidence = (medRedRatio - 0.5) * 0.5;
  } else if (entropy > 0.98 && Math.abs(medRedRatio - 0.5) < 0.05) {
    regime = 'HIGH_ENTROPY';
    confidence = 0.8;
    evidence = 0; // high entropy = no directional bias
  } else if (repeatRate > 0.65 && totalTransitions >= 8) {
    regime = 'REPEAT_HEAVY';
    confidence = 0.7;
    evidence = lastColor === 'RED' ? 0.08 : lastColor === 'BLACK' ? -0.08 : 0;
  } else if (switchRate > 0.65 && totalTransitions >= 8) {
    regime = 'SWITCH_HEAVY';
    confidence = 0.7;
    evidence = lastColor === 'RED' ? -0.08 : lastColor === 'BLACK' ? 0.08 : 0;
  } else if (medRedRatio > 0.60 && medTotal >= 12) {
    regime = 'RED_DOMINANT';
    confidence = 0.75;
    evidence = (medRedRatio - 0.5) * 0.6;
  } else if (medRedRatio < 0.40 && medTotal >= 12) {
    regime = 'BLACK_DOMINANT';
    confidence = 0.75;
    evidence = (medRedRatio - 0.5) * 0.6;
  } else {
    regime = 'BALANCED';
    confidence = 0.65;
    evidence = (medRedRatio - 0.5) * 0.2;
  }

  // Bound evidence to [-1, 1]
  evidence = Math.max(-1, Math.min(1, evidence));

  if (evidence > 0.04) preference = 'RED';
  else if (evidence < -0.04) preference = 'BLACK';

  const redScore = Math.round((50 + evidence * 50) * 10) / 10;
  const blackScore = Math.round((50 - evidence * 50) * 10) / 10;

  return {
    preference,
    detectedRegime: regime,
    confidence: Math.round(confidence * 100) / 100,
    entropy: Math.round(entropy * 1000) / 1000,
    redRatioLong: Math.round(medRedRatio * 1000) / 1000,
    evidenceContribution: Math.round(evidence * 1000) / 1000,
    redScore,
    blackScore,
  };
}
