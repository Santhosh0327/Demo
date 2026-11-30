import { RegimeState } from '../v2/v2Types';
import { RegimeAdaptiveDynamicsItem } from './v2Phase2Types';

/**
 * PHASE 2 REGIME-ADAPTIVE CANDIDATE INERTIA
 *
 * Replaces static age persistence with dynamic, regime-dependent modulation:
 * - STABLE: rewards established candidates (higher persistence bonus, steady ranks).
 * - HIGH_VOLATILITY: sharp reduction in persistence bonus, increased turnover pressure,
 *   accelerates rank eviction of stale non-hitting candidates.
 * - TRANSITIONING: moderate dampening, monitors velocity divergence.
 * - LOW_INFORMATION: conservative dampening (prevents wild churning on noise).
 */
export function computeRegimeAdaptiveInertia(
  pockets: string[],
  previousDynamics: Record<string, RegimeAdaptiveDynamicsItem> | undefined,
  previousRanks: Map<string, number>,
  previousScores: Map<string, number>,
  currentRawScores: Record<string, number>,
  regimeState: RegimeState,
  regimeStrength: number
): {
  adjustedScores: Record<string, number>;
  dynamicsMap: Record<string, RegimeAdaptiveDynamicsItem>;
  turnoverPressure: number;
} {
  // Determine regime-specific persistence multipliers
  let persistenceScale = 1.0;
  let turnoverPressure = 0.3; // baseline turnover pressure
  let velocitySensitivity = 1.0;

  switch (regimeState) {
    case 'STABLE':
      persistenceScale = 1.25 + 0.25 * regimeStrength;
      turnoverPressure = 0.15;
      velocitySensitivity = 0.8;
      break;
    case 'TRANSITIONING':
      persistenceScale = 0.85 - 0.2 * regimeStrength;
      turnoverPressure = 0.55;
      velocitySensitivity = 1.3;
      break;
    case 'HIGH_VOLATILITY':
      persistenceScale = 0.4 - 0.2 * regimeStrength; // sharp cut in inertia
      turnoverPressure = 0.85; // high turnover pressure
      velocitySensitivity = 1.7; // high responsiveness to recent velocity
      break;
    case 'LOW_INFORMATION':
      persistenceScale = 0.8;
      turnoverPressure = 0.25;
      velocitySensitivity = 0.7; // avoid churning on noise
      break;
  }

  const adjustedScores: Record<string, number> = {};
  const dynamicsMap: Record<string, RegimeAdaptiveDynamicsItem> = {};

  pockets.forEach((p) => {
    const rawScore = currentRawScores[p] || 0;
    const prevItem = previousDynamics ? previousDynamics[p] : null;
    const prevRank = previousRanks.get(p) ?? 19;
    const prevScore = previousScores.get(p) ?? rawScore;
    const prevAge = prevItem ? prevItem.candidateAge : 0;
    const sVel = Math.round((rawScore - prevScore) * 100) / 100;
    const prevRVel = prevItem ? prevItem.rankVelocity : 0;

    // In Top18, age accumulates; outside, age drops
    const wasInTop18 = prevRank <= 18;
    const age = wasInTop18 ? prevAge + 1 : 0;

    // Calculate persistence contribution:
    // Base bonus decays if candidate has been in Top18 for too long without hits
    let rawPersistenceBonus = 0;
    if (wasInTop18) {
      if (age <= 3) rawPersistenceBonus = 0.05 * age;
      else if (age <= 7) rawPersistenceBonus = 0.15;
      else rawPersistenceBonus = Math.max(0, 0.15 - 0.02 * (age - 7)); // Stale penalty for age > 7
    }

    const regimeAdjustment = rawPersistenceBonus * (persistenceScale - 1.0);
    const persistenceContribution = Math.max(0, rawPersistenceBonus + regimeAdjustment);

    // Dynamic velocity bonus/penalty
    const velocityAdj = (sVel > 0 ? 0.08 * sVel : 0.12 * sVel) * velocitySensitivity;

    // Final adjusted score
    const finalScore = Math.max(0, rawScore + persistenceContribution + velocityAdj);
    adjustedScores[p] = Math.round(finalScore * 10000) / 10000;

    // Determine state
    let state: RegimeAdaptiveDynamicsItem['state'] = 'STABLE';
    if (prevRVel >= 3) state = 'RISING';
    else if (prevRVel <= -3) state = 'FALLING';
    else if (age <= 1 && prevRank > 18) state = 'NEWLY_EMERGING';

    dynamicsMap[p] = {
      number: p,
      currentRank: prevRank, // will be updated once final sorting occurs
      previousRank: prevRank,
      rankVelocity: prevRVel,
      threeCycleRankVelocity: prevItem ? prevItem.threeCycleRankVelocity : 0,
      scoreVelocity: sVel,
      candidateAge: age,
      persistenceContribution: Math.round(persistenceContribution * 1000) / 1000,
      turnoverPressure: Math.round(turnoverPressure * 100) / 100,
      regimeAdjustment: Math.round(regimeAdjustment * 1000) / 1000,
      state,
    };
  });

  return {
    adjustedScores,
    dynamicsMap,
    turnoverPressure,
  };
}
