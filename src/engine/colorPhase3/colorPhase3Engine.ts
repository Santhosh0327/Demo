import { SpinItem } from '../../types/roulette';
import { extractColorPhase3Features } from './colorPhase3Features';
import {
  evaluateCalibration,
  extractRedundancyGroups,
  FROZEN_CALIBRATION_COEFFICIENTS,
  FROZEN_DECISION_THRESHOLDS,
} from './colorPhase3Calibration';
import {
  COLOR_P3_CONFIG_HASH,
  COLOR_P3_VERSION,
  ColorPhase3Output,
} from './colorPhase3Types';

/**
 * Pure Pre-Spin Color Phase-3 Candidate Engine.
 * Operates strictly on pre-spin history up to T-1.
 * Applies:
 * 1. Multi-window descriptive feature extraction
 * 2. Redundancy collapse into 5 independent evidence groups
 * 3. Regularized calibrated logistic probability model
 * 4. Uncertainty & independent evidence signal gating
 */
export function generateColorPhase3Candidate(
  spins: SpinItem[],
  calculationTimestamp: number = Date.now()
): ColorPhase3Output {
  const features = extractColorPhase3Features(spins);
  const redundancyGroups = extractRedundancyGroups(features);
  const calibration = evaluateCalibration(
    features,
    redundancyGroups,
    spins.length,
    FROZEN_CALIBRATION_COEFFICIENTS,
    FROZEN_DECISION_THRESHOLDS
  );

  const calculationId = `p3_calc_${calculationTimestamp}_hist${spins.length}`;

  return {
    predictedColor: calibration.predictedColor,
    estimatedProbability: calibration.estimatedProbability,
    pRed: calibration.pRed,
    pBlack: calibration.pBlack,
    signalLevel: calibration.signalLevel,
    uncertainty: calibration.uncertainty,
    developmentSupport: spins.length,
    effectiveIndependentEvidenceCount: calibration.effectiveIndependentEvidenceCount,
    features,
    redundancyGroups,
    calculationId,
    timestamp: calculationTimestamp,
    engineVersion: COLOR_P3_VERSION,
    configHash: COLOR_P3_CONFIG_HASH,
  };
}
