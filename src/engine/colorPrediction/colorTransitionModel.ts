import {
  ColorTransitionStats,
  FamilyColorOutput,
  getPocketColor,
  RAW_COLOR_REFERENCE,
  RouletteColor,
  TransitionContextStats,
} from './colorTypes';

const ZERO_PRIOR = 1 / 37;
const RED_PRIOR = RAW_COLOR_REFERENCE;   // 18 / 37
const BLACK_PRIOR = RAW_COLOR_REFERENCE; // 18 / 37

const BAYESIAN_SMOOTHING_PSEUDOCOUNT = 10;

/**
 * Computes Feature Family B: Bayesian Transition Model.
 * Calculates empirical transition counts from current color to next color,
 * applying empirical-Bayes shrinkage toward roulette priors.
 */
export function computeColorTransitionModel(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorTransitionStats;
} {
  const transitions: Record<string, number> = {
    'RED->RED': 0,
    'RED->BLACK': 0,
    'RED->ZERO': 0,
    'BLACK->RED': 0,
    'BLACK->BLACK': 0,
    'BLACK->ZERO': 0,
    'ZERO->RED': 0,
    'ZERO->BLACK': 0,
    'ZERO->ZERO': 0,
  };

  for (let i = 0; i < colorHistory.length - 1; i++) {
    const from = colorHistory[i];
    const to = colorHistory[i + 1];
    const key = `${from}->${to}`;
    if (transitions[key] !== undefined) {
      transitions[key]++;
    }
  }

  const currentState: RouletteColor =
    colorHistory.length > 0 ? colorHistory[colorHistory.length - 1] : 'ZERO';

  const contextTransitions: Record<RouletteColor, number> = {
    RED: transitions[`${currentState}->RED`] || 0,
    BLACK: transitions[`${currentState}->BLACK`] || 0,
    ZERO: transitions[`${currentState}->ZERO`] || 0,
  };

  const sampleSize = contextTransitions.RED + contextTransitions.BLACK + contextTransitions.ZERO;

  const buildStats = (targetColor: RouletteColor, prior: number): TransitionContextStats => {
    const count = contextTransitions[targetColor];
    const rawProbability = sampleSize > 0 ? count / sampleSize : prior;
    const shrunkProbability =
      (count + BAYESIAN_SMOOTHING_PSEUDOCOUNT * prior) /
      (sampleSize + BAYESIAN_SMOOTHING_PSEUDOCOUNT);
    const reliability = Math.min(1.0, sampleSize / 25);

    return {
      sampleSize,
      rawProbability,
      priorProbability: prior,
      shrunkProbability,
      reliability,
    };
  };

  const transitionRed = buildStats('RED', RED_PRIOR);
  const transitionBlack = buildStats('BLACK', BLACK_PRIOR);
  const transitionZero = buildStats('ZERO', ZERO_PRIOR);

  const overallReliability = Math.min(1.0, sampleSize / 20);

  // Convert shrunk probabilities into 0-100 scores
  // If shrunkProbability is equal to prior (18/37 = 0.4865), baseline score is 50.
  // Higher shrunk probability increases score up to 100.
  const redScore = Math.max(
    0,
    Math.min(100, Math.round(50 + (transitionRed.shrunkProbability - RED_PRIOR) * 100 * overallReliability))
  );
  const blackScore = Math.max(
    0,
    Math.min(100, Math.round(50 + (transitionBlack.shrunkProbability - BLACK_PRIOR) * 100 * overallReliability))
  );

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  if (redScore > blackScore + 2) preference = 'RED';
  else if (blackScore > redScore + 2) preference = 'BLACK';

  const evidenceStrength = Math.abs(transitionRed.shrunkProbability - transitionBlack.shrunkProbability) * 2;
  const uncertainty = 1.0 - Math.min(1.0, evidenceStrength * overallReliability);

  const stats: ColorTransitionStats = {
    currentState,
    transitionsFromCurrent: {
      RED: transitionRed,
      BLACK: transitionBlack,
      ZERO: transitionZero,
    },
    allTransitions: transitions,
    sampleSize,
    overallReliability,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyB_transition',
    familyName: 'Bayesian Transition Model',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.min(1.0, evidenceStrength),
    sampleSize,
    reliability: overallReliability,
    uncertainty,
    diagnostics: {
      currentState,
      shrunkRedProb: transitionRed.shrunkProbability,
      shrunkBlackProb: transitionBlack.shrunkProbability,
      shrunkZeroProb: transitionZero.shrunkProbability,
    },
  };

  return { familyOutput, stats };
}
