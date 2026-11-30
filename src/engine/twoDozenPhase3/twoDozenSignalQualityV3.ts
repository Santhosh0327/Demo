import {
  SignalQualityLabelPhase3,
  TwoDozenSignalQualityV3Result,
} from './twoDozenPhase3Types';

export interface SignalQualityV3Inputs {
  exclusionMargin: number;           // e.g. 0 to 50
  effectiveIndependentFamilies: number; // e.g. 1 to 7
  familyAgreement: number;            // 0 to 1
  horizonAgreement: number;           // 0 to 1
  transitionReliability: number;      // 0 to 1
  markovReliability: number;          // 0 to 1
  regimeStability: number;            // 0 to 1
  entropy: number;                    // 0 to 1.585
  historyLength: number;              // total spins
  pairReliability: number;            // 0 to 1
  exclusionCalibration: number;       // 0 to 1
}

/**
 * Computes Two-Dozen Signal Quality V3.
 * Uses multiplicative uncertainty gating with NO artificial baseline floor.
 * All 4 labels (STRONG, MEDIUM, WEAK, NO_SIGNAL) are mathematically reachable.
 */
export function computeTwoDozenSignalQualityV3(
  inputs: SignalQualityV3Inputs
): TwoDozenSignalQualityV3Result {
  const {
    exclusionMargin,
    effectiveIndependentFamilies,
    familyAgreement,
    horizonAgreement,
    transitionReliability,
    markovReliability,
    regimeStability,
    entropy,
    historyLength,
    pairReliability,
    exclusionCalibration,
  } = inputs;

  // 1. Raw Structural Score (0 to 100)
  // Combines margin, family agreement, horizon consensus, and independent family count.
  const normMargin = Math.min(1.0, exclusionMargin / 25.0); // 25+ margin gives 1.0
  const normFamilies = Math.min(1.0, effectiveIndependentFamilies / 5.0); // 5+ families gives 1.0

  const rawStructuralScore =
    normMargin * 35 +
    familyAgreement * 25 +
    horizonAgreement * 20 +
    normFamilies * 10 +
    regimeStability * 10;

  // 2. Sample Adequacy Gate (0 to 1)
  // Low history severely discounts confidence
  let sampleAdequacy = 1.0;
  if (historyLength < 10) {
    sampleAdequacy = 0.20;
  } else if (historyLength < 20) {
    sampleAdequacy = 0.50;
  } else if (historyLength < 35) {
    sampleAdequacy = 0.80;
  } else {
    sampleAdequacy = 1.0;
  }

  // 3. Entropy Gating Factor (0 to 1)
  // Shannon entropy for 3 states maxes out at ~1.585. High entropy = pure uncertainty.
  const maxEntropy = 1.585;
  const entropyRatio = Math.max(0, Math.min(1.0, (entropy - 0.8) / (maxEntropy - 0.8)));
  const entropyGate = Math.max(0.15, 1.0 - Math.pow(entropyRatio, 2) * 0.85);

  // 4. Model Reliability Factor (0 to 1)
  const avgModelReliability = (transitionReliability * 0.4 + markovReliability * 0.4 + exclusionCalibration * 0.2);
  const reliabilityGate = Math.max(0.20, avgModelReliability);

  // 5. Final Multiplicative Gating
  // Gating multiplier in [0, 1]
  const gatingMultiplier = Math.sqrt(sampleAdequacy * entropyGate * reliabilityGate);
  const finalScore = Math.round(Math.max(0, Math.min(100, rawStructuralScore * gatingMultiplier)) * 10) / 10;

  // 6. Label Determination
  let label: SignalQualityLabelPhase3;
  if (finalScore >= 65) {
    label = 'STRONG';
  } else if (finalScore >= 38) {
    label = 'MEDIUM';
  } else if (finalScore >= 12) {
    label = 'WEAK';
  } else {
    label = 'NO_SIGNAL';
  }

  const isActionable = label === 'STRONG' || label === 'MEDIUM';
  const shouldAbstain = label === 'NO_SIGNAL';

  return {
    score: finalScore,
    label,
    exclusionMargin,
    effectiveIndependentFamilies,
    familyAgreement,
    horizonAgreement,
    transitionReliability,
    markovReliability,
    regimeStability,
    entropy,
    sampleAdequacy,
    pairReliability,
    exclusionCalibration,
    isActionable,
    shouldAbstain,
  };
}
