export interface CrossTableStabilityPriorResult {
  shrinkageFactor: number; // 0 to 1 (lower shrinks evidence closer to neutral)
  ruleConsistencyScore: number;
  sparsePatternPenalty: number;
  historicalStabilityFactor: number;
}

/**
 * Feature Family F: Cross-Table Stability Prior
 * Incorporates retrospective research findings from 5 independent tables:
 * - Apparent patterns frequently fail to generalize across tables.
 * - High historical % alone does not warrant high confidence.
 * - Sparse patterns are heavily penalized.
 * - Multi-family disagreement incurs significant shrinkage.
 * - Cross-table shrinkage strongly pulls raw margins toward neutral (50/50).
 */
export function computeCrossTableStabilityPrior(
  historyLength: number,
  agreementCount: number,
  conflictingCount: number,
  motifSupport: number,
  isHighEntropy: boolean
): CrossTableStabilityPriorResult {
  // 1. History sufficiency factor (asymptotes to 1.0 around 50+ spins)
  const historyFactor = Math.min(1.0, Math.max(0.2, historyLength / 40));

  // 2. Multi-family consensus vs conflict
  // 5 active families (Motif, MultiWindow, Transition, Streak, Regime)
  let consensusRatio = 0.5;
  const totalDecided = agreementCount + conflictingCount;
  if (totalDecided > 0) {
    consensusRatio = agreementCount / totalDecided;
  }

  // 3. Sparse pattern penalty: if motif support is small (< 5), penalize
  let sparsePatternPenalty = 1.0;
  if (motifSupport === 0) {
    sparsePatternPenalty = 0.75;
  } else if (motifSupport < 4) {
    sparsePatternPenalty = 0.55;
  } else if (motifSupport < 8) {
    sparsePatternPenalty = 0.80;
  }

  // 4. Entropy penalty: high entropy indicates pure noise regime
  const entropyMultiplier = isHighEntropy ? 0.6 : 1.0;

  // 5. Conflict penalty: if 2 or more families conflict, heavily shrink
  let conflictPenalty = 1.0;
  if (conflictingCount >= 2) {
    conflictPenalty = 0.45;
  } else if (conflictingCount === 1) {
    conflictPenalty = 0.80;
  }

  // 6. Base historical cross-table stability factor:
  // Retrospective research established that theoretical patterns had only ~50-51%
  // cross-table transferability. We apply a conservative base scaling of 0.65.
  const historicalStabilityFactor = 0.65;

  // Composite shrinkage factor (0 to 1)
  const rawShrinkage =
    historicalStabilityFactor *
    historyFactor *
    consensusRatio *
    sparsePatternPenalty *
    conflictPenalty *
    entropyMultiplier;

  const shrinkageFactor = Math.max(0.1, Math.min(0.95, rawShrinkage));

  return {
    shrinkageFactor: Math.round(shrinkageFactor * 1000) / 1000,
    ruleConsistencyScore: Math.round(consensusRatio * 1000) / 1000,
    sparsePatternPenalty: Math.round(sparsePatternPenalty * 1000) / 1000,
    historicalStabilityFactor,
  };
}
