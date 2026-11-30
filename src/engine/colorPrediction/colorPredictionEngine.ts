import { SpinItem } from '../../types/roulette';
import {
  computeColorAnalogFamily,
  computeColorCalibrationMemoryFamily,
  computeColorEntropyFamily,
  computeColorFrequencyFamily,
  computeColorGapFamily,
  computeColorMotifFamily,
  computeColorStreakFamily,
  evaluateColorFamilyIndependence,
} from './colorFeatureFamilies';
import { computeColorMarkovModel } from './colorMarkovModel';
import { computeColorRegimeDetector } from './colorRegimeDetector';
import { evaluateColorSignalQuality } from './colorSignalQuality';
import { computeColorTransitionModel } from './colorTransitionModel';
import {
  COLOR_PHASE1_CONFIG_HASH,
  COLOR_PHASE1_VERSION,
  ColorPreSpinSnapshot,
  ColorSettlementRecord,
  FamilyColorOutput,
  getPocketColor,
  PredictedColor,
  RouletteColor,
} from './colorTypes';
import { computeColorHistoryHash } from './colorUtils';

/**
 * Computes the complete pre-spin Color Prediction Phase-1 cycle.
 * Takes the exact historical spins available BEFORE the future spin.
 * Evaluates all 10 feature families, de-correlates them, computes composite
 * scores, evaluates signal quality, and creates an immutable snapshot.
 */
export function computeColorPredictionCycle(
  spins: SpinItem[],
  validationRunId: string = 'val_color_default',
  validationSpinNumber: number = 0,
  priorSettledRecords: ColorSettlementRecord[] = []
): ColorPreSpinSnapshot {
  const historyLength = spins.length;
  const targetSpinIndex = historyLength + 1;
  const historyHash = computeColorHistoryHash(spins);
  const createdAt = Date.now();
  const predictionId = `color_p1_${targetSpinIndex}_${createdAt}_${Math.random().toString(36).substring(2, 6)}`;

  // Map spins to color sequence
  const colorHistory: RouletteColor[] = spins.map((s) => getPocketColor(s.number));

  // Compute all 10 feature families
  const famA = computeColorFrequencyFamily(colorHistory);
  const famB = computeColorTransitionModel(colorHistory);
  const famC = computeColorMarkovModel(colorHistory);
  const famD = computeColorStreakFamily(colorHistory);
  const famE = computeColorGapFamily(colorHistory);
  const famF = computeColorRegimeDetector(colorHistory);
  const famG = computeColorEntropyFamily(colorHistory);
  const famH = computeColorMotifFamily(colorHistory);
  const famI = computeColorAnalogFamily(colorHistory);
  const famJ = computeColorCalibrationMemoryFamily(priorSettledRecords);

  const familyOutputs: Record<string, FamilyColorOutput> = {
    familyA_frequency: famA.familyOutput,
    familyB_transition: famB.familyOutput,
    familyC_markov: famC.familyOutput,
    familyD_streaks: famD.familyOutput,
    familyE_gaps: famE.familyOutput,
    familyF_regime: famF.familyOutput,
    familyG_entropy: famG.familyOutput,
    familyH_motifs: famH.familyOutput,
    familyI_analog: famI.familyOutput,
    familyJ_calibration: famJ.familyOutput,
  };

  const familyReliabilities: Record<string, number> = {
    familyA_frequency: famA.familyOutput.reliability,
    familyB_transition: famB.familyOutput.reliability,
    familyC_markov: famC.familyOutput.reliability,
    familyD_streaks: famD.familyOutput.reliability,
    familyE_gaps: famE.familyOutput.reliability,
    familyF_regime: famF.familyOutput.reliability,
    familyG_entropy: famG.familyOutput.reliability,
    familyH_motifs: famH.familyOutput.reliability,
    familyI_analog: famI.familyOutput.reliability,
    familyJ_calibration: famJ.familyOutput.reliability,
  };

  // Evaluate family independence & de-correlation
  const allOutputsList = Object.values(familyOutputs);
  const independence = evaluateColorFamilyIndependence(allOutputsList);

  // Compute composite scores (0 to 100) using weighted reliability across families
  let weightedRedScore = 0;
  let weightedBlackScore = 0;
  let totalWeight = 0;

  // Primary predictive families have higher base weights
  const familyBaseWeights: Record<string, number> = {
    familyA_frequency: 1.0,
    familyB_transition: 1.4,
    familyC_markov: 1.5,
    familyD_streaks: 1.1,
    familyE_gaps: 0.6,
    familyF_regime: 0.9,
    familyG_entropy: 0.8,
    familyH_motifs: 1.2,
    familyI_analog: 1.1,
    familyJ_calibration: 1.0,
  };

  for (const [id, output] of Object.entries(familyOutputs)) {
    const baseW = familyBaseWeights[id] || 1.0;
    const effectiveW = baseW * (0.3 + 0.7 * output.reliability);
    weightedRedScore += output.redScore * effectiveW;
    weightedBlackScore += output.blackScore * effectiveW;
    totalWeight += effectiveW;
  }

  const redScore =
    totalWeight > 0 ? Math.round((weightedRedScore / totalWeight) * 10) / 10 : 50;
  const blackScore =
    totalWeight > 0 ? Math.round((weightedBlackScore / totalWeight) * 10) / 10 : 50;

  const scoreMargin = Math.round(Math.abs(redScore - blackScore) * 10) / 10;

  const sampleAdequacy = Math.min(1.0, historyLength / 40);
  const regimeStability = famF.stats.regime === 'STABLE' ? 0.9 : famF.stats.regime === 'SHIFTING' ? 0.6 : 0.2;

  // Signal Quality evaluation
  const signalQuality = evaluateColorSignalQuality({
    redScore,
    blackScore,
    scoreMargin,
    effectiveIndependentFamilies: independence.effectiveIndependentFamilies,
    familyAgreement: independence.familyAgreement,
    transitionReliability: famB.familyOutput.reliability,
    markovReliability: famC.familyOutput.reliability,
    motifReliability: famH.familyOutput.reliability,
    analogReliability: famI.familyOutput.reliability,
    regimeStability,
    entropy: famG.stats.shannonEntropy,
    sampleAdequacy,
  });

  // Predicted Color decision
  let predictedColor: PredictedColor = 'NO_SIGNAL';
  if (!signalQuality.shouldAbstain && signalQuality.label !== 'NO_SIGNAL') {
    if (redScore > blackScore) {
      predictedColor = 'RED';
    } else if (blackScore > redScore) {
      predictedColor = 'BLACK';
    }
  }

  // Zero diagnostic
  const zeroDiagnostic = {
    zeroProbabilityDiagnostic: famB.stats.transitionsFromCurrent.ZERO.shrunkProbability,
    zeroRecency: famE.stats.spinsSinceZero,
    zeroFrequency10: famA.stats.windows['w10']?.zeroCount || 0,
    zeroFrequency50: famA.stats.windows['w50']?.zeroCount || 0,
  };

  return {
    predictionId,
    validationRunId,
    spinNumber: validationSpinNumber,
    historyLength,
    historyHash,
    engineVersion: COLOR_PHASE1_VERSION,
    configHash: COLOR_PHASE1_CONFIG_HASH,
    redScore,
    blackScore,
    scoreMargin,
    predictedColor,
    signalQuality,
    confidenceScore: signalQuality.score,
    regime: famF.stats.regime,
    entropy: famG.stats.shannonEntropy,
    familyOutputs,
    familyReliabilities,
    effectiveIndependentFamilies: independence.effectiveIndependentFamilies,
    zeroDiagnostic,
    createdAt,
  };
}
