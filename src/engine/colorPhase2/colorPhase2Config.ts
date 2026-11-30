import {
  COLOR_P2_CONFIG_HASH,
  COLOR_P2_VERSION,
  ExperimentConfig,
} from './colorPhase2Types';

/**
 * Frozen Experiment Configuration for Color Phase-2 Blind Validation.
 * Locked once validation run commences. No thresholds, weights, or rules
 * may change during active validation.
 */
export const FROZEN_COLOR_P2_EXPERIMENT_CONFIG: ExperimentConfig = {
  version: COLOR_P2_VERSION,
  configHash: COLOR_P2_CONFIG_HASH,
  createdAt: 1792200000000, // Frozen timestamp reference
  isLocked: true,

  researchDatasetDescription:
    'Retrospective research dataset containing approximately 1,212 spins across 5 independent roulette tables (Hindi Roulette, Goa Roulette, Elite Roulette, Mega Fire Blaze Roulette, Prestige Roulette). Excluded from fresh validation counters.',

  candidateDefinitions: {
    competitorA: 'Color Phase-1: Multi-family weighted Bayesian engine (frozen v1.0.0-research)',
    competitorB: '50-Spin Majority Baseline: Simple frequency majority over previous 50 spins (R vs B)',
    competitorC: 'Phase-2 Cross-Table Candidate: 6-family conservative Bayesian shrunk candidate engine',
  },

  thresholds: {
    marginStrong: 18.0,
    marginMedium: 12.0,
    marginWeak: 8.0,
    minAgreementStrong: 4,
    minAgreementMedium: 3,
    minAgreementWeak: 2,
    maxConflictStrong: 1,
    maxConflictMedium: 1,
    minStabilityStrong: 0.60,
  },

  motifSettings: {
    minMotifLength: 2,
    maxMotifLength: 6,
    zeroBreaksMotif: true,
    minSupportRequired: 3,
    bayesianAlpha: 1.0,
    bayesianBeta: 1.0,
  },

  regimeSettings: {
    regimes: [
      'BALANCED',
      'RED_DOMINANT',
      'BLACK_DOMINANT',
      'REPEAT_HEAVY',
      'SWITCH_HEAVY',
      'STREAKING',
      'ALTERNATING',
      'HIGH_ENTROPY',
      'LOW_ENTROPY',
      'TRANSITIONING',
    ],
    entropyWindow: 30,
    divergenceThreshold: 0.15,
  },

  windowSettings: {
    windows: [5, 10, 20, 30, 50, 100, 'full'],
  },

  zeroHandling: {
    zeroPocket: 0,
    redBlackZeroResult: 'MISS',
    noSignalZeroResult: 'NOT_EVALUATED',
  },

  noSignalRules: {
    minHistoryLength: 10,
    minMargin: 8.0,
    abstainOnConflict: true,
  },
};
