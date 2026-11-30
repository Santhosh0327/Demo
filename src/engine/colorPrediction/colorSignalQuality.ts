import {
  ColorSignalQualityResult,
  SignalQualityLabel,
} from './colorTypes';

export interface ComputeSignalQualityParams {
  redScore: number;
  blackScore: number;
  scoreMargin: number;
  effectiveIndependentFamilies: number;
  familyAgreement: number;
  transitionReliability: number;
  markovReliability: number;
  motifReliability: number;
  analogReliability: number;
  regimeStability: number;
  entropy: number;
  sampleAdequacy: number;
}

/**
 * Evaluates pre-spin Signal Quality across 4 states: STRONG, MEDIUM, WEAK, NO_SIGNAL.
 * Uses structural multi-factor combination with no artificial confidence floor.
 * Guarantees all four states are structurally reachable.
 */
export function evaluateColorSignalQuality(
  params: ComputeSignalQualityParams
): ColorSignalQualityResult {
  const {
    redScore,
    blackScore,
    scoreMargin,
    effectiveIndependentFamilies,
    familyAgreement,
    transitionReliability,
    markovReliability,
    motifReliability,
    analogReliability,
    regimeStability,
    entropy,
    sampleAdequacy,
  } = params;

  // Composite multi-factor confidence score (0 to 100)
  // Weighted components:
  // 1. Margin component: up to 30 pts (margin reaches 30 -> 30 pts)
  const marginPts = Math.min(30, (scoreMargin / 25) * 30);

  // 2. Family agreement & independence: up to 25 pts
  const agreementPts = familyAgreement * 15 + Math.min(10, (effectiveIndependentFamilies / 4) * 10);

  // 3. Model reliability: up to 25 pts
  const avgModelReliability =
    (transitionReliability * 0.35 +
      markovReliability * 0.35 +
      motifReliability * 0.15 +
      analogReliability * 0.15);
  const reliabilityPts = avgModelReliability * 25;

  // 4. Regime stability & sample adequacy: up to 20 pts
  const stabilityPts = regimeStability * 10 + sampleAdequacy * 10;

  // Raw score sum
  let rawScore = marginPts + agreementPts + reliabilityPts + stabilityPts;

  // Entropy penalty: when entropy is high (e.g. > 0.88), penalize confidence
  if (entropy > 0.85) {
    const penalty = (entropy - 0.85) / 0.15; // 0 to 1
    rawScore *= (1.0 - penalty * 0.45); // up to 45% reduction
  }

  const confidenceScore = Math.max(0, Math.min(100, Math.round(rawScore * 10) / 10));

  let label: SignalQualityLabel = 'NO_SIGNAL';
  let isActionable = false;
  let shouldAbstain = true;

  // Classification thresholds:
  // STRONG:
  // - scoreMargin >= 18
  // - confidenceScore >= 65
  // - effectiveIndependentFamilies >= 3.0
  // - familyAgreement >= 0.70
  // - entropy <= 0.88
  // - sampleAdequacy >= 0.50
  if (
    scoreMargin >= 18 &&
    confidenceScore >= 65 &&
    effectiveIndependentFamilies >= 3.0 &&
    familyAgreement >= 0.70 &&
    entropy <= 0.88 &&
    sampleAdequacy >= 0.50
  ) {
    label = 'STRONG';
    isActionable = true;
    shouldAbstain = false;
  }
  // MEDIUM:
  // - scoreMargin >= 10
  // - confidenceScore >= 40
  // - effectiveIndependentFamilies >= 2.0
  // - familyAgreement >= 0.55
  // - entropy <= 0.93
  // - sampleAdequacy >= 0.35
  else if (
    scoreMargin >= 10 &&
    confidenceScore >= 40 &&
    effectiveIndependentFamilies >= 2.0 &&
    familyAgreement >= 0.55 &&
    entropy <= 0.93 &&
    sampleAdequacy >= 0.35
  ) {
    label = 'MEDIUM';
    isActionable = true;
    shouldAbstain = false;
  }
  // WEAK:
  // - scoreMargin >= 5
  // - confidenceScore >= 20
  // - effectiveIndependentFamilies >= 1.5
  // - sampleAdequacy >= 0.20
  else if (
    scoreMargin >= 5 &&
    confidenceScore >= 20 &&
    effectiveIndependentFamilies >= 1.5 &&
    sampleAdequacy >= 0.20
  ) {
    label = 'WEAK';
    isActionable = false; // Weak signals are logged but conservative
    shouldAbstain = false;
  }
  // NO_SIGNAL:
  // If margin < 5 or sample adequacy < 0.20 or confidence < 20 or high entropy
  else {
    label = 'NO_SIGNAL';
    isActionable = false;
    shouldAbstain = true;
  }

  return {
    score: confidenceScore,
    label,
    scoreMargin,
    effectiveIndependentFamilies,
    familyAgreement,
    transitionReliability,
    markovReliability,
    motifReliability,
    analogReliability,
    regimeStability,
    entropy,
    sampleAdequacy,
    isActionable,
    shouldAbstain,
  };
}
