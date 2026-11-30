import { COLOR_P2_CONFIG_HASH, COLOR_P2_VERSION } from './colorPhase2Types';

export interface ColorPhase2RegistryEntry {
  experimentName: string;
  engineVersion: string;
  configHash: string;
  status: 'FROZEN';
  historicalResearchUsedForValidation: boolean;
  validationStartCount: number;
  competitors: string[];
  retrospectiveResearchFindings: string[];
}

/**
 * Experiment Registry entry for Color Phase-2 Blind Validation.
 */
export const COLOR_PHASE2_EXPERIMENT_REGISTRY_ENTRY: ColorPhase2RegistryEntry = {
  experimentName: 'Color Phase-2 Blind Validation',
  engineVersion: COLOR_P2_VERSION,
  configHash: COLOR_P2_CONFIG_HASH,
  status: 'FROZEN',
  historicalResearchUsedForValidation: false,
  validationStartCount: 0,
  competitors: [
    'COLOR_PHASE_1',
    'MAJORITY_50_BASELINE',
    'COLOR_PHASE_2_CANDIDATE',
  ],
  retrospectiveResearchFindings: [
    'Broad Phase-2 style models stayed roughly around 49–50% across five independent tables.',
    'Selective regime research produced approximately 51–52% at best overall, but was not stable across tables.',
    'Cross-table stable motif subsets hovered near 51%.',
    'Some individual tables appeared substantially stronger than others in isolation.',
    'Stronger model agreement did NOT consistently improve future accuracy.',
    'Longer motifs did NOT consistently improve accuracy.',
    'Conservative gating with NO_SIGNAL is mandatory to prevent spurious overfitting.',
  ],
};
