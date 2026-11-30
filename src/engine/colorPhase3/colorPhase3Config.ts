import {
  COLOR_P3_CONFIG_HASH,
  COLOR_P3_VERSION,
} from './colorPhase3Types';
import {
  FROZEN_CALIBRATION_COEFFICIENTS,
  FROZEN_DECISION_THRESHOLDS,
  CalibrationCoefficients,
} from './colorPhase3Calibration';

export interface ColorPhase3Config {
  version: string;
  configHash: string;
  createdAt: number;
  isLocked: boolean;
  developmentDataset: string;
  candidateDefinitions: {
    competitorA: string;
    competitorB: string;
    competitorC: string;
    competitorD: string;
  };
  redundancyGroups: string[];
  calibrationCoefficients: CalibrationCoefficients;
  decisionThresholds: typeof FROZEN_DECISION_THRESHOLDS;
  windows: (number | 'full')[];
  zeroHandling: {
    zeroPocket: number;
    colorZeroResult: 'MISS';
    noSignalZeroResult: 'NOT_EVALUATED';
  };
}

/**
 * Permanently frozen experiment configuration for Color Phase-3 Research Engine.
 * Formally locked before Blind Validation Spin #1.
 */
export const FROZEN_COLOR_P3_CONFIG: ColorPhase3Config = {
  version: COLOR_P3_VERSION,
  configHash: COLOR_P3_CONFIG_HASH,
  createdAt: 1792300000000,
  isLocked: true,

  developmentDataset:
    'Retrospective Phase-2 completed 200-spin dataset (#1-#200). Excluded from Phase-3 validation metrics.',

  candidateDefinitions: {
    competitorA: 'Color Phase-1: Multi-family weighted Bayesian engine (frozen v1.0.0-research)',
    competitorB: '50-Spin Majority Baseline: Frequency majority over previous 50 spins (R vs B)',
    competitorC: 'Phase-2 Cross-Table Candidate: 6-family conservative Bayesian shrunk candidate engine',
    competitorD: 'Phase-3 Research Candidate: 5-latent non-redundant calibrated logistic engine with uncertainty gating',
  },

  redundancyGroups: [
    'shortMomentum',
    'mediumHorizon',
    'longBaseline',
    'divergence',
    'transition',
  ],

  calibrationCoefficients: { ...FROZEN_CALIBRATION_COEFFICIENTS },
  decisionThresholds: { ...FROZEN_DECISION_THRESHOLDS },
  windows: [5, 10, 15, 20, 30, 50, 75, 100, 'full'],

  zeroHandling: {
    zeroPocket: 0,
    colorZeroResult: 'MISS',
    noSignalZeroResult: 'NOT_EVALUATED',
  },
};
