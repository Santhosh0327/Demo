import { SpinItem } from '../../types/roulette';
import {
  COLOR_P2_CONFIG_HASH,
  COLOR_P2_VERSION,
  ColorPhase2CandidateOutput,
  ColorPhase2Diagnostics,
  getPocketColor,
  PredictedColor,
  RouletteColor,
  SignalQualityLabel,
} from './colorPhase2Types';
import { computeColorPhase2MotifFamily } from './colorPhase2MotifFamily';
import { computeColorPhase2MultiWindowFamily } from './colorPhase2MultiWindowFamily';
import { computeColorPhase2TransitionFamily } from './colorPhase2TransitionFamily';
import { computeColorPhase2StreakFamily } from './colorPhase2StreakFamily';
import { computeColorPhase2RegimeFamily } from './colorPhase2RegimeFamily';
import { computeCrossTableStabilityPrior } from './colorPhase2CrossTablePrior';
import { computeColorP2HistoryHash } from './colorPhase2Utils';

/**
 * Competitor C: Color Phase-2 Cross-Table Candidate Engine
 *
 * Implements the frozen research candidate using ONLY pre-spin history.
 * Aggregates 5 information families + Cross-Table Stability Prior (Family F):
 * - Family A: R/B Motif Family (lengths 2-6, zero breaks motif, bayesian smoothing)
 * - Family B: Multi-Window Family (5, 10, 20, 30, 50, 100, full)
 * - Family C: Transition Family (1st order Markov with Laplace smoothing)
 * - Family D: Streak / Alternation Family (neutral bayesian prior)
 * - Family E: Regime Classification
 * - Family F: Cross-Table Stability Prior (conservative Bayesian shrinkage)
 *
 * NO artificial confidence floor. STRONG is difficult to reach.
 * If evidence is weak or contradictory: prediction = NO_SIGNAL.
 */
export function computeColorPhase2Candidate(
  spins: SpinItem[],
  calculationIdPrefix: string = 'p2_cand'
): ColorPhase2CandidateOutput {
  const historyLength = spins.length;
  const historyHash = computeColorP2HistoryHash(spins);
  const timestamp = Date.now();
  const calculationId = `${calculationIdPrefix}_${historyLength}_${timestamp}_${Math.random().toString(36).substring(2, 6)}`;

  // Minimum history check
  if (historyLength < 10) {
    return {
      prediction: 'NO_SIGNAL',
      signal: 'NO_SIGNAL',
      diagnostics: {
        redScore: 50,
        blackScore: 50,
        scoreMargin: 0,
        motifEvidence: {
          matchedMotif: null,
          supportCount: 0,
          smoothedRedProbability: 0.5,
          smoothedBlackProbability: 0.5,
          downweightFactor: 0,
          evidenceContribution: 0,
        },
        multiWindowEvidence: {
          windows: {},
          shortVsLongDivergence: 0,
          directionStability: 0,
          momentum: 0,
          persistence: 0,
          favoredColor: 'NEUTRAL',
        },
        transitionEvidence: {
          lastColor: 'ZERO',
          transitionSample: 0,
          pRedAfterLast: 0.5,
          pBlackAfterLast: 0.5,
          transitionBias: 0,
        },
        streakEvidence: {
          currentStreakColor: null,
          currentRunLength: 0,
          alternationLength: 0,
          repeatTendency: 0.5,
          switchTendency: 0.5,
          alternationStrength: 0.5,
        },
        regimeEvidence: {
          detectedRegime: 'BALANCED',
          confidence: 0.5,
          entropy: 1.0,
          redRatioLong: 0.5,
        },
        crossTableStabilityEvidence: {
          shrinkageFactor: 0.1,
          ruleConsistencyScore: 0.5,
          sparsePatternPenalty: 0.5,
          historicalStabilityFactor: 0.65,
        },
        independentFamilyAgreementCount: 0,
        conflictingFamilyCount: 0,
        activeRegime: 'BALANCED',
        historyLength,
        historyHash,
        calculationId,
        engineVersion: COLOR_P2_VERSION,
        configHash: COLOR_P2_CONFIG_HASH,
        timestamp,
      },
    };
  }

  // Map spins to European RouletteColor sequence
  const colorHistory: RouletteColor[] = spins.map((s) => getPocketColor(s.number));

  // Compute 5 Families
  const famMotif = computeColorPhase2MotifFamily(colorHistory);
  const famMW = computeColorPhase2MultiWindowFamily(colorHistory);
  const famTrans = computeColorPhase2TransitionFamily(colorHistory);
  const famStreak = computeColorPhase2StreakFamily(colorHistory);
  const famRegime = computeColorPhase2RegimeFamily(colorHistory);

  // Count preferences across the 5 families
  const preferences = [
    famMotif.preference,
    famMW.preference,
    famTrans.preference,
    famStreak.preference,
    famRegime.preference,
  ];

  let redVotes = 0;
  let blackVotes = 0;
  let neutralVotes = 0;

  for (const p of preferences) {
    if (p === 'RED') redVotes++;
    else if (p === 'BLACK') blackVotes++;
    else neutralVotes++;
  }

  // Determine majority candidate direction
  const majorityColor: 'RED' | 'BLACK' | 'NEUTRAL' =
    redVotes > blackVotes ? 'RED' : blackVotes > redVotes ? 'BLACK' : 'NEUTRAL';

  const independentFamilyAgreementCount =
    majorityColor === 'RED' ? redVotes : majorityColor === 'BLACK' ? blackVotes : 0;
  const conflictingFamilyCount =
    majorityColor === 'RED' ? blackVotes : majorityColor === 'BLACK' ? redVotes : 0;

  // Family F: Cross-Table Stability Prior
  const isHighEntropy = famRegime.detectedRegime === 'HIGH_ENTROPY' || famRegime.entropy > 0.98;
  const stabilityPrior = computeCrossTableStabilityPrior(
    historyLength,
    independentFamilyAgreementCount,
    conflictingFamilyCount,
    famMotif.supportCount,
    isHighEntropy
  );

  // Weighted raw evidence accumulation across families:
  // Base weights reflect stability from retrospective research:
  // Motif: 0.8, MultiWindow: 1.0, Transition: 1.0, Streak: 0.7, Regime: 0.6
  const weights = {
    motif: 0.8,
    mw: 1.0,
    trans: 1.0,
    streak: 0.7,
    regime: 0.6,
  };
  const totalWeight = weights.motif + weights.mw + weights.trans + weights.streak + weights.regime;

  const rawEvidence =
    (famMotif.evidenceContribution * weights.motif +
      famMW.evidenceContribution * weights.mw +
      famTrans.evidenceContribution * weights.trans +
      famStreak.evidenceContribution * weights.streak +
      famRegime.evidenceContribution * weights.regime) /
    totalWeight;

  // Apply conservative Bayesian shrinkage from Cross-Table Prior
  const shrunkEvidence = rawEvidence * stabilityPrior.shrinkageFactor;

  // Final scores (0 to 100)
  const redScore = Math.round((50 + shrunkEvidence * 50) * 10) / 10;
  const blackScore = Math.round((50 - shrunkEvidence * 50) * 10) / 10;
  const scoreMargin = Math.round(Math.abs(redScore - blackScore) * 10) / 10;

  // Determine signal quality & prediction
  let signal: SignalQualityLabel = 'NO_SIGNAL';
  let prediction: PredictedColor = 'NO_SIGNAL';

  // Strict signal classification:
  // Gating rules:
  // 1. If conflicting families >= 2 and agreement < 4 -> NO_SIGNAL (contradictory evidence)
  // 2. If scoreMargin < 8.0 -> NO_SIGNAL
  // 3. STRONG: Margin >= 18.0, Agreement >= 4, Conflict <= 1, Stability >= 0.55, History >= 30
  // 4. MEDIUM: Margin >= 12.0, Agreement >= 3, Conflict <= 1, History >= 15
  // 5. WEAK: Margin >= 8.0, Agreement >= 2, Conflict <= 2, History >= 10
  const isContradictory = conflictingFamilyCount >= 2 && independentFamilyAgreementCount < 4;

  if (!isContradictory && majorityColor !== 'NEUTRAL') {
    if (
      scoreMargin >= 18.0 &&
      independentFamilyAgreementCount >= 4 &&
      conflictingFamilyCount <= 1 &&
      stabilityPrior.shrinkageFactor >= 0.55 &&
      historyLength >= 30
    ) {
      signal = 'STRONG';
      prediction = majorityColor;
    } else if (
      scoreMargin >= 12.0 &&
      independentFamilyAgreementCount >= 3 &&
      conflictingFamilyCount <= 1 &&
      historyLength >= 15
    ) {
      signal = 'MEDIUM';
      prediction = majorityColor;
    } else if (
      scoreMargin >= 8.0 &&
      independentFamilyAgreementCount >= 2 &&
      conflictingFamilyCount <= 2 &&
      historyLength >= 10
    ) {
      signal = 'WEAK';
      prediction = majorityColor;
    } else {
      signal = 'NO_SIGNAL';
      prediction = 'NO_SIGNAL';
    }
  } else {
    signal = 'NO_SIGNAL';
    prediction = 'NO_SIGNAL';
  }

  const diagnostics: ColorPhase2Diagnostics = {
    redScore,
    blackScore,
    scoreMargin,

    motifEvidence: {
      matchedMotif: famMotif.matchedMotif,
      supportCount: famMotif.supportCount,
      smoothedRedProbability: famMotif.smoothedRedProbability,
      smoothedBlackProbability: famMotif.smoothedBlackProbability,
      downweightFactor: famMotif.downweightFactor,
      evidenceContribution: famMotif.evidenceContribution,
    },

    multiWindowEvidence: {
      windows: famMW.windows,
      shortVsLongDivergence: famMW.shortVsLongDivergence,
      directionStability: famMW.directionStability,
      momentum: famMW.momentum,
      persistence: famMW.persistence,
      favoredColor: famMW.favoredColor,
    },

    transitionEvidence: {
      lastColor: famTrans.lastColor,
      transitionSample: famTrans.transitionSample,
      pRedAfterLast: famTrans.pRedAfterLast,
      pBlackAfterLast: famTrans.pBlackAfterLast,
      transitionBias: famTrans.transitionBias,
    },

    streakEvidence: {
      currentStreakColor: famStreak.currentStreakColor,
      currentRunLength: famStreak.currentRunLength,
      alternationLength: famStreak.alternationLength,
      repeatTendency: famStreak.repeatTendency,
      switchTendency: famStreak.switchTendency,
      alternationStrength: famStreak.alternationStrength,
    },

    regimeEvidence: {
      detectedRegime: famRegime.detectedRegime,
      confidence: famRegime.confidence,
      entropy: famRegime.entropy,
      redRatioLong: famRegime.redRatioLong,
    },

    crossTableStabilityEvidence: stabilityPrior,

    independentFamilyAgreementCount,
    conflictingFamilyCount,
    activeRegime: famRegime.detectedRegime,
    historyLength,
    historyHash,
    calculationId,
    engineVersion: COLOR_P2_VERSION,
    configHash: COLOR_P2_CONFIG_HASH,
    timestamp,
  };

  return {
    prediction,
    signal,
    diagnostics,
  };
}
