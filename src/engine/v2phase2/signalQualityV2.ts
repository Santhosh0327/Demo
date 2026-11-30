import { SignalQualityLabelPhase2, SignalQualityPhase2Result } from './v2Phase2Types';
import { RegimeState } from '../v2/v2Types';

export interface SignalQualityV2Input {
  familyReliability: number;            // 0..1 (average reliability of active families)
  effectiveIndependentFamilies: number; // 1..7
  windowAgreement: number;              // 0..1 (agreement across multi-timescale windows)
  rankingSeparation: number;            // score margin between rank #18 and rank #19
  regimeState: RegimeState;
  regimeStrength: number;               // 0..1
  boundaryInstability: number;          // 0..1 (density of candidates within +/- 0.02 of cutoff)
  sampleSize: number;                   // total spins in context
}

/**
 * PHASE 2 SIGNAL QUALITY V2
 *
 * Replaces the flawed Phase-1 additive formula (which created an artificial floor at 48 points)
 * with a multiplicative uncertainty-gated architecture.
 *
 * Gating Factor:
 *   G = min(1.0, SampleReliability * WindowAgreement * (EffectiveFamilies / 4))
 * If evidence is sparse, conflicting, or unstable, G falls sharply,
 * allowing WEAK (< 40) and NO_SIGNAL (< 20) to be naturally and genuinely reachable.
 *
 * When G is high and ranking separation is strong, scores exceed 70 -> STRONG.
 */
export function computeSignalQualityV2(input: SignalQualityV2Input): SignalQualityPhase2Result {
  const {
    familyReliability,
    effectiveIndependentFamilies,
    windowAgreement,
    rankingSeparation,
    regimeState,
    regimeStrength,
    boundaryInstability,
    sampleSize,
  } = input;

  // 1. Minimum sample sizing gating:
  // Context under 15 spins has statistical insufficiency -> strong down-gating
  const sampleGating = Math.min(1.0, Math.max(0.1, sampleSize / 25));

  // 2. Regime Stability component
  let regimeStability = 0.5;
  switch (regimeState) {
    case 'STABLE':
      regimeStability = 0.7 + 0.3 * regimeStrength;
      break;
    case 'TRANSITIONING':
      regimeStability = 0.45;
      break;
    case 'HIGH_VOLATILITY':
      regimeStability = Math.max(0.1, 0.3 - 0.2 * regimeStrength);
      break;
    case 'LOW_INFORMATION':
      regimeStability = 0.2;
      break;
  }

  // 3. Multiplicative Gating Factor
  // Gating combines family reliability, sample gating, and window agreement
  const reliabilityMetric = Math.min(1.0, Math.max(0.1, familyReliability * (0.4 + 0.6 * sampleGating)));
  const consistencyMetric = Math.min(1.0, Math.max(0.1, 0.35 + 0.65 * windowAgreement));
  const gatingFactor = Math.min(1.0, Math.max(0.05, reliabilityMetric * consistencyMetric));

  // 4. Raw Structural Signal Strength (0..100 scale before gating)
  // Components:
  // - Effective independent family diversity (up to 30 pts)
  // - Ranking separation between Top18 and miss ranks (up to 30 pts)
  // - Regime stability (up to 25 pts)
  // - Boundary stability (up to 15 pts)
  const familyComponent = Math.min(30, (effectiveIndependentFamilies / 5.0) * 30);
  const separationComponent = Math.min(30, (rankingSeparation / 0.06) * 30);
  const regimeComponent = regimeStability * 25;
  const boundaryComponent = Math.max(0, (1.0 - boundaryInstability) * 15);

  const rawStructuralScore = familyComponent + separationComponent + regimeComponent + boundaryComponent;

  // 5. Apply Gating Multiplier: Score = sqrt(Gating) * RawStructuralScore
  // Using square-root gating avoids double-penalizing already weighted metrics
  // while guaranteeing that near-zero reliability forces near-zero final score.
  const gatedMultiplier = Math.sqrt(gatingFactor);
  const finalScore = Math.max(0, Math.min(100, Math.round(gatedMultiplier * rawStructuralScore)));

  // 6. Reachable Thresholds
  let label: SignalQualityLabelPhase2 = 'NO_SIGNAL';
  if (finalScore >= 65 && gatingFactor >= 0.60 && rankingSeparation >= 0.025) {
    label = 'STRONG';
  } else if (finalScore >= 35 && gatingFactor >= 0.28) {
    label = 'MEDIUM';
  } else if (finalScore >= 15 && gatingFactor >= 0.12) {
    label = 'WEAK';
  } else {
    label = 'NO_SIGNAL';
  }

  const isActionable = label === 'STRONG' || label === 'MEDIUM';

  return {
    score: finalScore,
    label,
    gatingFactor: Math.round(gatingFactor * 100) / 100,
    familyReliability: Math.round(familyReliability * 100) / 100,
    rankingSeparation: Math.round(rankingSeparation * 1000) / 1000,
    effectiveIndependentFamilies,
    windowAgreement: Math.round(windowAgreement * 100) / 100,
    regimeStability: Math.round(regimeStability * 100) / 100,
    boundaryInstability: Math.round(boundaryInstability * 100) / 100,
    isActionable,
  };
}
