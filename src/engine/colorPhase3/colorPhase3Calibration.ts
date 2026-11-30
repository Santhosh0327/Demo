import {
  ColorPhase3RawFeatures,
  ColorPhase3RedundancyGroups,
  ColorPhase3SignalLevel,
  PredictedColor,
} from './colorPhase3Types';

export interface CalibrationCoefficients {
  bias: number;
  shortMomentum: number;
  mediumHorizon: number;
  longBaseline: number;
  divergence: number;
  transition: number;
}

/**
 * Frozen calibration coefficients derived strictly from Phase-2 development data (#1–#200).
 * Regularized with L2 penalty lambda = 0.05.
 */
export const FROZEN_CALIBRATION_COEFFICIENTS: CalibrationCoefficients = {
  bias: -0.111,
  shortMomentum: 0.093,
  mediumHorizon: -0.027,
  longBaseline: -0.076,
  divergence: 0.068,
  transition: -0.029,
};

/**
 * Gating thresholds derived from walk-forward calibration.
 */
export const FROZEN_DECISION_THRESHOLDS = {
  minHistoryLength: 50,
  noSignalMarginThreshold: 0.04,
  noSignalMaxUncertainty: 0.40,
  minIndependentEvidenceForSignal: 2,

  highEvidenceMargin: 0.12,
  highEvidenceMinAgreement: 4,
  highEvidenceMaxUncertainty: 0.22,

  moderateEvidenceMargin: 0.08,
  moderateEvidenceMinAgreement: 3,
  moderateEvidenceMaxUncertainty: 0.30,
};

/**
 * Collapses raw multi-window features into 5 distinct, non-redundant evidence groups.
 */
export function extractRedundancyGroups(
  features: ColorPhase3RawFeatures,
  coeffs: CalibrationCoefficients = FROZEN_CALIBRATION_COEFFICIENTS
): ColorPhase3RedundancyGroups {
  const { windows, transition, divergence } = features;

  // 1. Short Momentum: Average of w5 and w10, centered at 0
  const shortRed = (windows.w5.redShare + windows.w10.redShare) / 2;
  const shortScore = Number((shortRed - 0.5).toFixed(4));
  const shortFavored = shortScore > 0.02 ? 'RED' : shortScore < -0.02 ? 'BLACK' : 'NEUTRAL';
  const shortContrib = Number((coeffs.shortMomentum * shortScore * 10).toFixed(4));
  const shortModelDir = shortContrib > 0.01 ? 'RED' : shortContrib < -0.01 ? 'BLACK' : 'NEUTRAL';

  // 2. Medium Horizon: Average of w20 and w30, centered at 0
  const medRed = (windows.w20.redShare + windows.w30.redShare) / 2;
  const medScore = Number((medRed - 0.5).toFixed(4));
  const medFavored = medScore > 0.02 ? 'RED' : medScore < -0.02 ? 'BLACK' : 'NEUTRAL';
  const medContrib = Number((coeffs.mediumHorizon * medScore * 10).toFixed(4));
  const medModelDir = medContrib > 0.01 ? 'RED' : medContrib < -0.01 ? 'BLACK' : 'NEUTRAL';

  // 3. Long Baseline: Average of w50, w75, w100, centered at 0
  const longRed = (windows.w50.redShare + windows.w75.redShare + windows.w100.redShare) / 3;
  const longScore = Number((longRed - 0.5).toFixed(4));
  const longFavored = longScore > 0.02 ? 'RED' : longScore < -0.02 ? 'BLACK' : 'NEUTRAL';
  const longContrib = Number((coeffs.longBaseline * longScore * 10).toFixed(4));
  const longModelDir = longContrib > 0.01 ? 'RED' : longContrib < -0.01 ? 'BLACK' : 'NEUTRAL';

  // 4. Short-vs-Long Divergence: w10 - w50
  const divScore = Number(divergence.div_w10_w50.toFixed(4));
  const divFavored = divScore > 0.02 ? 'RED' : divScore < -0.02 ? 'BLACK' : 'NEUTRAL';
  const divContrib = Number((coeffs.divergence * divScore * 10).toFixed(4));
  const divModelDir = divContrib > 0.01 ? 'RED' : divContrib < -0.01 ? 'BLACK' : 'NEUTRAL';

  // 5. Transition Bias: Laplace smoothed P(Red after last) - 0.5
  const transScore = Number((transition.pRedAfterLast - 0.5).toFixed(4));
  const transFavored = transScore > 0.02 ? 'RED' : transScore < -0.02 ? 'BLACK' : 'NEUTRAL';
  const transContrib = Number((coeffs.transition * transScore * 10).toFixed(4));
  const transModelDir = transContrib > 0.01 ? 'RED' : transContrib < -0.01 ? 'BLACK' : 'NEUTRAL';

  const modelContributions = [shortContrib, medContrib, longContrib, divContrib, transContrib];
  const redAgreement = modelContributions.filter((c) => c > 0.01).length;
  const blackAgreement = modelContributions.filter((c) => c < -0.01).length;

  const rawGroupCount = 5;

  return {
    shortMomentum: {
      score: shortScore,
      favoredColor: shortFavored,
      magnitude: Math.abs(shortScore),
      effectiveContribution: shortContrib,
      modelDirection: shortModelDir,
    },
    mediumHorizon: {
      score: medScore,
      favoredColor: medFavored,
      magnitude: Math.abs(medScore),
      effectiveContribution: medContrib,
      modelDirection: medModelDir,
    },
    longBaseline: {
      score: longScore,
      favoredColor: longFavored,
      magnitude: Math.abs(longScore),
      effectiveContribution: longContrib,
      modelDirection: longModelDir,
    },
    divergence: {
      score: divScore,
      favoredColor: divFavored,
      magnitude: Math.abs(divScore),
      effectiveContribution: divContrib,
      modelDirection: divModelDir,
    },
    transition: {
      score: transScore,
      favoredColor: transFavored,
      magnitude: Math.abs(transScore),
      effectiveContribution: transContrib,
      modelDirection: transModelDir,
    },
    rawGroupCount,
    effectiveIndependentEvidenceCount: Math.max(redAgreement, blackAgreement),
    conflictingGroupCount: Math.min(redAgreement, blackAgreement),
  };
}

/**
 * Computes calibrated probability and signal gating from redundancy groups.
 */
export function evaluateCalibration(
  features: ColorPhase3RawFeatures,
  groups: ColorPhase3RedundancyGroups,
  historyLength: number,
  coeffs: CalibrationCoefficients = FROZEN_CALIBRATION_COEFFICIENTS,
  thresholds = FROZEN_DECISION_THRESHOLDS
): {
  predictedColor: PredictedColor;
  estimatedProbability: number;
  pRed: number;
  pBlack: number;
  signalLevel: ColorPhase3SignalLevel;
  uncertainty: number;
  effectiveIndependentEvidenceCount: number;
} {
  // Linear logit combination
  const logit =
    coeffs.bias +
    coeffs.shortMomentum * (groups.shortMomentum.score * 10) +
    coeffs.mediumHorizon * (groups.mediumHorizon.score * 10) +
    coeffs.longBaseline * (groups.longBaseline.score * 10) +
    coeffs.divergence * (groups.divergence.score * 10) +
    coeffs.transition * (groups.transition.score * 10);

  // Sigmoid transform: P(RED) in (0, 1)
  const pRed = Number((1 / (1 + Math.exp(-logit))).toFixed(4));
  const pBlack = Number((1 - pRed).toFixed(4));

  // Determine direction
  const favoredDirection: 'RED' | 'BLACK' = pRed >= 0.5 ? 'RED' : 'BLACK';
  const margin = Number(Math.abs(pRed - 0.5).toFixed(4));

  // Feature contributions to logit in direction of favoredDirection
  const contributions = [
    groups.shortMomentum.effectiveContribution ?? (coeffs.shortMomentum * groups.shortMomentum.score * 10),
    groups.mediumHorizon.effectiveContribution ?? (coeffs.mediumHorizon * groups.mediumHorizon.score * 10),
    groups.longBaseline.effectiveContribution ?? (coeffs.longBaseline * groups.longBaseline.score * 10),
    groups.divergence.effectiveContribution ?? (coeffs.divergence * groups.divergence.score * 10),
    groups.transition.effectiveContribution ?? (coeffs.transition * groups.transition.score * 10),
  ];

  // Agreement count: number of features whose calibrated vote matches favored direction
  const agreementCount =
    favoredDirection === 'RED'
      ? contributions.filter((c) => c > 0.01).length
      : contributions.filter((c) => c < -0.01).length;

  // Uncertainty formula: accounts for evidence disagreement, window dispersion, and history
  const conflictFactor = 1.0 - agreementCount / 5.0;
  const dispersionFactor = Math.min(1.0, features.dispersion * 3.0);
  const uncertainty = Number(
    Math.min(1.0, Math.max(0.0, conflictFactor * 0.65 + dispersionFactor * 0.35)).toFixed(4)
  );

  // Abstention / Gating policy
  if (
    historyLength < thresholds.minHistoryLength ||
    margin < thresholds.noSignalMarginThreshold ||
    agreementCount < thresholds.minIndependentEvidenceForSignal ||
    uncertainty > thresholds.noSignalMaxUncertainty
  ) {
    return {
      predictedColor: 'NO_SIGNAL',
      estimatedProbability: 0.5,
      pRed,
      pBlack,
      signalLevel: 'NO_SIGNAL',
      uncertainty,
      effectiveIndependentEvidenceCount: agreementCount,
    };
  }

  // Signal categorization
  let signalLevel: ColorPhase3SignalLevel = 'LOW_EVIDENCE';
  if (
    margin >= thresholds.highEvidenceMargin &&
    agreementCount >= thresholds.highEvidenceMinAgreement &&
    uncertainty <= thresholds.highEvidenceMaxUncertainty
  ) {
    signalLevel = 'HIGH_EVIDENCE';
  } else if (
    margin >= thresholds.moderateEvidenceMargin &&
    agreementCount >= thresholds.moderateEvidenceMinAgreement &&
    uncertainty <= thresholds.moderateEvidenceMaxUncertainty
  ) {
    signalLevel = 'MODERATE_EVIDENCE';
  }

  const estimatedProbability = favoredDirection === 'RED' ? pRed : pBlack;

  return {
    predictedColor: favoredDirection,
    estimatedProbability,
    pRed,
    pBlack,
    signalLevel,
    uncertainty,
    effectiveIndependentEvidenceCount: agreementCount,
  };
}
