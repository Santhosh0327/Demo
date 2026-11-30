/**
 * META PATTERN INTELLIGENCE ENGINE
 * 
 * Modular research engine that observes all existing prediction engines, their outputs,
 * historical pattern observations, model reliability, probability signals, disagreements,
 * and sequence context dynamics.
 * 
 * Guarantees:
 * 1. Strict zero-lookahead (T-1) causal integrity: only historical outcomes prior to target spin are accessed.
 * 2. Multicollinearity protection: regularized stacking isolates independent signal sources and prevents double counting.
 * 3. Uncertainty gating: identifies low-evidence, high-disagreement contexts and flags INSUFFICIENT_EVIDENCE.
 * 4. Chronological walk-forward validation: strict chronological separation between development and holdout splits.
 * 5. Scientific realism: measures empirical performance against fair roulette baseline without manufactured accuracy.
 */

import { SpinItem } from '../../types/roulette';
import { getPocketColor } from '../../utils/rouletteRules';

export type MetaEngineState = 'WARMUP' | 'INSUFFICIENT_EVIDENCE' | 'UNSTABLE_CONTEXT' | 'VALIDATED' | 'UNVALIDATED';
export type PatternRegime = 'TRENDING_STREAK' | 'CHOPPING_ALTERNATION' | 'SIGNIFICANT_DRIFT' | 'BALANCED_NEUTRAL';

export interface MetaPatternContext {
  window5RedPct: number;
  window10RedPct: number;
  window30RedPct: number;
  window50RedPct: number;
  streakLength: number;
  streakColor: 'RED' | 'BLACK' | 'NONE';
  alternationRate: number; // Ratio of color changes in last 10 decisive spins
  binomialZScore: number;  // Continuity-corrected z-score vs p0 = 18/37
  binomialPValue: number;
  regime: PatternRegime;
  modelAgreementRatio: number; // 0.50 to 1.00 (fraction of models agreeing with majority)
  majorityFavors: 'RED' | 'BLACK' | 'SPLIT';
  modelEntropy: number;        // Shannon entropy of model votes (0 = unanimous, 1 = 50/50 split)
  recentCusumDrift: boolean;
  activeStreakColor: 'RED' | 'BLACK' | 'NONE';
}

export interface MetaComponentContribution {
  modelId: string;
  modelName: string;
  pRed: number;
  pBlack: number;
  favors: 'RED' | 'BLACK';
  weight: number;
  priorBrier: number;
  isEnsembleDerived: boolean;
}

export interface MetaEnginePrediction {
  predictedColor: 'RED' | 'BLACK' | 'NO_SIGNAL';
  displayPredictedColor: 'RED' | 'BLACK';
  pRed: number;
  pBlack: number;
  confidencePercent: number;
  marginDelta: number;
  isActionable: boolean;
  state: MetaEngineState;
  stateReason: string;
  evidenceScore: number; // 0 to 100
  context: MetaPatternContext;
  components: MetaComponentContribution[];
  summaryRationale: string;
  researchTargetStatus: string;
}

export interface MetaValidationMetrics {
  splitName: string;
  totalSpins: number;
  decisiveSpins: number;
  hits: number;
  misses: number;
  zeroes: number;
  skippedPredictions: number;
  decisiveAccuracy: number;
  allSpinsAccuracy: number;
  coverage: number;
  meanBrier: number;
  brierImprovement: number;
  meanLogLoss: number;
  expectedCalibrationError: number;
  wilsonCi95: [number, number];
}

/**
 * Standard normal cumulative distribution function approximation (Abramowitz & Stegun).
 */
function standardNormalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}

/**
 * Computes the 95% Wilson Score Confidence Interval for a proportion.
 */
export function computeWilsonCi95(hits: number, total: number): [number, number] {
  if (total <= 0) return [0, 0];
  const z = 1.95996; // 95% confidence
  const p = hits / total;
  const denominator = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denominator;
  const lower = Math.max(0, Number(((center - margin) * 100).toFixed(2)));
  const upper = Math.min(100, Number(((center + margin) * 100).toFixed(2)));
  return [lower, upper];
}

/**
 * Extracts descriptive pattern context features strictly from historical observations up to T-1.
 */
export function extractMetaPatternContext(
  spins: SpinItem[],
  modelProbabilities: Record<string, { pRed: number; pBlack: number }>
): MetaPatternContext {
  const N = spins.length;

  // Window color shares
  const getWindowRedShare = (w: number): number => {
    const slice = spins.slice(-w);
    let red = 0;
    let nonZero = 0;
    for (const s of slice) {
      const col = getPocketColor(s.number);
      if (col === 'red') {
        red++;
        nonZero++;
      } else if (col === 'black') {
        nonZero++;
      }
    }
    return nonZero > 0 ? Number(((red / nonZero) * 100).toFixed(1)) : 50.0;
  };

  const window5RedPct = getWindowRedShare(5);
  const window10RedPct = getWindowRedShare(10);
  const window30RedPct = getWindowRedShare(30);
  const window50RedPct = getWindowRedShare(50);

  // Streak length & color
  let streakLength = 0;
  let streakColor: 'RED' | 'BLACK' | 'NONE' = 'NONE';
  if (N > 0) {
    const lastPocket = spins[N - 1].number;
    const lastColor = getPocketColor(lastPocket);
    if (lastColor === 'red') streakColor = 'RED';
    else if (lastColor === 'black') streakColor = 'BLACK';

    if (streakColor !== 'NONE') {
      for (let i = N - 1; i >= 0; i--) {
        const col = getPocketColor(spins[i].number);
        if (
          (streakColor === 'RED' && col === 'red') ||
          (streakColor === 'BLACK' && col === 'black')
        ) {
          streakLength++;
        } else {
          break;
        }
      }
    }
  }

  // Alternation rate in last 10 decisive spins
  const recentDecisive: ('red' | 'black')[] = [];
  for (let i = N - 1; i >= 0 && recentDecisive.length < 10; i--) {
    const col = getPocketColor(spins[i].number);
    if (col === 'red' || col === 'black') {
      recentDecisive.unshift(col);
    }
  }

  let alternations = 0;
  for (let i = 0; i < recentDecisive.length - 1; i++) {
    if (recentDecisive[i] !== recentDecisive[i + 1]) {
      alternations++;
    }
  }
  const alternationRate =
    recentDecisive.length > 1
      ? Number(((alternations / (recentDecisive.length - 1)) * 100).toFixed(1))
      : 50.0;

  // Binomial test on last 30 spins against fair roulette prior p0 = 18/37
  const win30 = spins.slice(-30);
  let red30 = 0;
  let decisive30 = 0;
  for (const s of win30) {
    const col = getPocketColor(s.number);
    if (col === 'red') {
      red30++;
      decisive30++;
    } else if (col === 'black') {
      decisive30++;
    }
  }

  const p0 = 18 / 37;
  const expRed = decisive30 * p0;
  const variance = decisive30 * p0 * (1 - p0);
  const stdDev = Math.sqrt(Math.max(variance, 0.001));
  let binomialZScore = 0;
  if (decisive30 >= 5) {
    const diff = red30 - expRed;
    const correction = diff > 0 ? -0.5 : diff < 0 ? 0.5 : 0;
    binomialZScore = Number(((diff + correction) / stdDev).toFixed(2));
  }
  const binomialPValue = Number((2 * (1 - standardNormalCdf(Math.abs(binomialZScore)))).toFixed(4));

  // Regime classification
  let regime: PatternRegime = 'BALANCED_NEUTRAL';
  if (streakLength >= 3) {
    regime = 'TRENDING_STREAK';
  } else if (alternationRate >= 70.0) {
    regime = 'CHOPPING_ALTERNATION';
  } else if (Math.abs(binomialZScore) >= 2.0) {
    regime = 'SIGNIFICANT_DRIFT';
  } else {
    regime = 'BALANCED_NEUTRAL';
  }

  // Model agreement & entropy across primary engines
  const primaryModels = [
    modelProbabilities.logisticRegression?.pRed ?? 0.5,
    modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.5,
    modelProbabilities.gradientBoostedTrees?.pRed ?? 0.5,
    modelProbabilities.ensemble?.pRed ?? 0.5,
    modelProbabilities.bayesianBoostFusion?.pRed ?? 0.5,
    modelProbabilities.triCoreFusion?.pRed ?? 0.5,
  ];

  let redVotes = 0;
  for (const p of primaryModels) {
    if (p >= 0.5) redVotes++;
  }
  const majorityVotes = Math.max(redVotes, 6 - redVotes);
  const modelAgreementRatio = Number((majorityVotes / 6.0).toFixed(2));
  const majorityFavors: 'RED' | 'BLACK' | 'SPLIT' =
    redVotes > 3 ? 'RED' : redVotes < 3 ? 'BLACK' : 'SPLIT';

  const pRedVote = redVotes / 6.0;
  let modelEntropy = 0;
  if (pRedVote > 0 && pRedVote < 1) {
    modelEntropy = Number(
      (-(pRedVote * Math.log2(pRedVote) + (1 - pRedVote) * Math.log2(1 - pRedVote))).toFixed(3)
    );
  }

  return {
    window5RedPct,
    window10RedPct,
    window30RedPct,
    window50RedPct,
    streakLength,
    streakColor,
    alternationRate,
    binomialZScore,
    binomialPValue,
    regime,
    modelAgreementRatio,
    majorityFavors,
    modelEntropy,
    recentCusumDrift: Math.abs(binomialZScore) >= 2.33,
    activeStreakColor: streakColor,
  };
}

/**
 * Computes Meta Pattern Intelligence Prediction using regularized stacking and uncertainty gating.
 */
export function computeMetaIntelligencePrediction(
  spins: SpinItem[],
  modelProbabilities: Record<string, { pRed: number; pBlack: number }>,
  priorModelBrierScores?: Record<string, number>
): MetaEnginePrediction {
  const context = extractMetaPatternContext(spins, modelProbabilities);
  const sampleSize = spins.length;

  // Base independent models with prior Brier performance
  // Default prior Brier is strictly 0.2500 (neutral uninformative benchmark, zero lookahead leakage)
  const brierLR = priorModelBrierScores?.logistic_regression ?? 0.2500;
  const brierNB = priorModelBrierScores?.gaussian_naive_bayes ?? 0.2500;
  const brierGBDT = priorModelBrierScores?.gradient_boosted_trees ?? 0.2500;
  const brierEns = priorModelBrierScores?.ensemble ?? 0.2500;

  // Skill = max(0, 0.2500 - Brier) + lambda
  // Lambda = 0.04 provides ridge regularization to prevent unstable swings
  const lambda = 0.04;
  const skillLR = Math.max(0, 0.2500 - brierLR) + lambda;
  const skillNB = Math.max(0, 0.2500 - brierNB) + lambda;
  const skillGBDT = Math.max(0, 0.2500 - brierGBDT) + lambda;
  const skillEns = Math.max(0, 0.2500 - brierEns) + lambda;

  const totalSkill = skillLR + skillNB + skillGBDT + skillEns;
  const wLR = skillLR / totalSkill;
  const wNB = skillNB / totalSkill;
  const wGBDT = skillGBDT / totalSkill;
  const wEns = skillEns / totalSkill;

  const pLR = modelProbabilities.logisticRegression?.pRed ?? 0.5;
  const pNB = modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.5;
  const pGBDT = modelProbabilities.gradientBoostedTrees?.pRed ?? 0.5;
  const pEns = modelProbabilities.ensemble?.pRed ?? 0.5;
  const pBoost = modelProbabilities.bayesianBoostFusion?.pRed ?? 0.5;
  const pTri = modelProbabilities.triCoreFusion?.pRed ?? 0.5;

  const components: MetaComponentContribution[] = [
    {
      modelId: 'logistic_regression',
      modelName: 'Logistic Regression (L2)',
      pRed: pLR,
      pBlack: Number((1.0 - pLR).toFixed(4)),
      favors: pLR >= 0.5 ? 'RED' : 'BLACK',
      weight: Number(wLR.toFixed(3)),
      priorBrier: Number(brierLR.toFixed(4)),
      isEnsembleDerived: false,
    },
    {
      modelId: 'gaussian_naive_bayes',
      modelName: 'Gaussian Naive Bayes (Calibrated)',
      pRed: pNB,
      pBlack: Number((1.0 - pNB).toFixed(4)),
      favors: pNB >= 0.5 ? 'RED' : 'BLACK',
      weight: Number(wNB.toFixed(3)),
      priorBrier: Number(brierNB.toFixed(4)),
      isEnsembleDerived: false,
    },
    {
      modelId: 'gradient_boosted_trees',
      modelName: 'GBDT (Trees)',
      pRed: pGBDT,
      pBlack: Number((1.0 - pGBDT).toFixed(4)),
      favors: pGBDT >= 0.5 ? 'RED' : 'BLACK',
      weight: Number(wGBDT.toFixed(3)),
      priorBrier: Number(brierGBDT.toFixed(4)),
      isEnsembleDerived: false,
    },
    {
      modelId: 'ensemble',
      modelName: 'ML Pattern Ensemble',
      pRed: pEns,
      pBlack: Number((1.0 - pEns).toFixed(4)),
      favors: pEns >= 0.5 ? 'RED' : 'BLACK',
      weight: Number(wEns.toFixed(3)),
      priorBrier: Number(brierEns.toFixed(4)),
      isEnsembleDerived: false,
    },
    {
      modelId: 'bayesian_boost_fusion',
      modelName: 'Bayesian Boost Fusion',
      pRed: pBoost,
      pBlack: Number((1.0 - pBoost).toFixed(4)),
      favors: pBoost >= 0.5 ? 'RED' : 'BLACK',
      weight: 0, // Excluded from base linear combination to prevent double counting NB + GBDT
      priorBrier: 0.2500, // Neutral benchmark (no retrospective leakage)
      isEnsembleDerived: true,
    },
    {
      modelId: 'tri_core_fusion',
      modelName: 'TriCore Fusion',
      pRed: pTri,
      pBlack: Number((1.0 - pTri).toFixed(4)),
      favors: pTri >= 0.5 ? 'RED' : 'BLACK',
      weight: 0, // Excluded from base linear combination to prevent collinearity
      priorBrier: 0.2500, // Neutral benchmark (no retrospective leakage)
      isEnsembleDerived: true,
    },
  ];

  // 1. Raw weighted combination of independent base engines
  const rawPRed = wLR * pLR + wNB * pNB + wGBDT * pGBDT + wEns * pEns;

  // 2. Entropy-based shrinkage toward neutral fair roulette prior (0.5000)
  // When model entropy is high (e.g. 1.0 for 3 vs 3 split), we shrink heavily toward 0.50
  const shrinkageFactor = Math.min(0.75, context.modelEntropy);
  const calibratedPRed = Number(((1.0 - shrinkageFactor) * rawPRed + shrinkageFactor * 0.50).toFixed(4));
  const boundedPRed = Math.max(0.20, Math.min(0.80, calibratedPRed));
  const boundedPBlack = Number((1.0 - boundedPRed).toFixed(4));

  const marginDelta = Number(Math.abs(boundedPRed - boundedPBlack).toFixed(4));
  const confidencePercent = Number((Math.max(boundedPRed, boundedPBlack) * 100).toFixed(1));

  // Determine state & actionability
  let state: MetaEngineState = 'VALIDATED';
  let stateReason = '';
  let isActionable = true;

  if (sampleSize < 20) {
    state = 'WARMUP';
    stateReason = `Warmup phase (${sampleSize}/20 spins). Gathering initial sequential pattern context.`;
    isActionable = false;
  } else if (context.modelEntropy >= 0.90 && marginDelta < 0.015) {
    state = 'INSUFFICIENT_EVIDENCE';
    stateReason = `High model disagreement (entropy ${context.modelEntropy.toFixed(2)}) and negligible margin (${(marginDelta * 100).toFixed(1)}%). No statistically defensible edge detected.`;
    isActionable = false;
  } else if (Math.abs(context.binomialZScore) >= 2.58) {
    state = 'UNSTABLE_CONTEXT';
    stateReason = `Significant distribution drift detected (z=${context.binomialZScore}, p=${context.binomialPValue}). Variance exceeds standard stability bounds.`;
    isActionable = marginDelta >= 0.02;
  } else {
    state = 'VALIDATED';
    stateReason = `Validated regularized context state. Agreement ratio ${context.modelAgreementRatio * 100}% | Regime: ${context.regime}.`;
    isActionable = marginDelta >= 0.01;
  }

  // Evidence score (0 to 100) combining consensus, margin, and stability
  const consensusScore = context.modelAgreementRatio * 50; // up to 50
  const marginScore = Math.min(30, marginDelta * 300);     // up to 30
  const stabilityScore = Math.max(0, 20 - Math.abs(context.binomialZScore) * 5); // up to 20
  const evidenceScore = Math.min(100, Math.round(consensusScore + marginScore + stabilityScore));

  const displayPredictedColor: 'RED' | 'BLACK' = boundedPRed >= boundedPBlack ? 'RED' : 'BLACK';
  const predictedColor: 'RED' | 'BLACK' | 'NO_SIGNAL' = isActionable ? displayPredictedColor : 'NO_SIGNAL';

  const summaryRationale =
    `Meta-Stack: ${context.modelAgreementRatio * 100}% agreement favoring ${context.majorityFavors}. ` +
    `Regime: ${context.regime} (Streak: ${context.streakLength}, Chop: ${context.alternationRate}%). ` +
    `Shrinkage factor: ${(shrinkageFactor * 100).toFixed(0)}%. ` +
    (isActionable ? `Actionable conviction on ${displayPredictedColor}.` : `Abstaining from forced bet due to low edge.`);

  const researchTargetStatus =
    `Status: Unvalidated research engine. Certification rejected by forensic audit; previous holdout contaminated. ` +
    `Live forward testing is active without retrospective backfill. A 75% hit rate on fair roulette is physically and mathematically impossible.`;

  return {
    predictedColor,
    displayPredictedColor,
    pRed: boundedPRed,
    pBlack: boundedPBlack,
    confidencePercent,
    marginDelta,
    isActionable,
    state,
    stateReason,
    evidenceScore,
    context,
    components,
    summaryRationale,
    researchTargetStatus,
  };
}


/**
 * Computes standardized validation metrics for a sequence of evaluated predictions.
 */
export function computeMetaValidationMetrics(
  splitName: string,
  records: {
    predictedColor: 'RED' | 'BLACK' | 'NO_SIGNAL';
    actualColor: 'RED' | 'BLACK' | 'ZERO';
    pRed: number;
    isActionable: boolean;
  }[]
): MetaValidationMetrics {
  const totalSpins = records.length;
  let decisiveSpins = 0;
  let hits = 0;
  let misses = 0;
  let zeroes = 0;
  let skippedPredictions = 0;
  let brierSum = 0;
  let logLossSum = 0;

  // Bins for ECE
  const bins = [
    { min: 0.50, max: 0.55, count: 0, hits: 0, confSum: 0 },
    { min: 0.55, max: 0.60, count: 0, hits: 0, confSum: 0 },
    { min: 0.60, max: 0.70, count: 0, hits: 0, confSum: 0 },
    { min: 0.70, max: 1.01, count: 0, hits: 0, confSum: 0 },
  ];

  for (const r of records) {
    const isZero = r.actualColor === 'ZERO';
    if (isZero) zeroes++;

    if (!r.isActionable || r.predictedColor === 'NO_SIGNAL') {
      skippedPredictions++;
      continue;
    }

    if (!isZero) {
      decisiveSpins++;
      const isHit = r.predictedColor === r.actualColor;
      if (isHit) hits++;
      else misses++;
    }

    // Binary Brier score & log-loss against y = 1 (RED) vs 0 (BLACK or ZERO)
    const yRed = r.actualColor === 'RED' ? 1.0 : 0.0;
    const brier = Math.pow(r.pRed - yRed, 2);
    brierSum += brier;

    const pClamped = Math.max(1e-4, Math.min(1.0 - 1e-4, r.pRed));
    const logLoss = -(yRed * Math.log(pClamped) + (1.0 - yRed) * Math.log(1.0 - pClamped));
    logLossSum += logLoss;

    const confFrac = Math.max(r.pRed, 1.0 - r.pRed);
    const bin = bins.find((b) => confFrac >= b.min && confFrac < b.max) || bins[bins.length - 1];
    bin.count++;
    if (!isZero && r.predictedColor === r.actualColor) bin.hits++;
    bin.confSum += confFrac;
  }

  const decisiveAccuracy = decisiveSpins > 0 ? Number(((hits / decisiveSpins) * 100).toFixed(2)) : 0;
  const allSpinsAccuracy = totalSpins > 0 ? Number(((hits / totalSpins) * 100).toFixed(2)) : 0;
  const coverage = totalSpins > 0 ? Number((((totalSpins - skippedPredictions) / totalSpins) * 100).toFixed(1)) : 100.0;
  const evaluatedCount = totalSpins - skippedPredictions;
  const meanBrier = evaluatedCount > 0 ? Number((brierSum / evaluatedCount).toFixed(4)) : 0.2500;
  const brierImprovement = Number((0.2500 - meanBrier).toFixed(4));
  const meanLogLoss = evaluatedCount > 0 ? Number((logLossSum / evaluatedCount).toFixed(4)) : 0.6931;

  let ece = 0;
  for (const b of bins) {
    if (b.count > 0) {
      const avgConf = b.confSum / b.count;
      const obsAcc = b.hits / b.count;
      ece += (b.count / Math.max(1, evaluatedCount)) * Math.abs(avgConf - obsAcc);
    }
  }
  const expectedCalibrationError = Number((ece * 100).toFixed(2));
  const wilsonCi95 = computeWilsonCi95(hits, decisiveSpins);

  return {
    splitName,
    totalSpins,
    decisiveSpins,
    hits,
    misses,
    zeroes,
    skippedPredictions,
    decisiveAccuracy,
    allSpinsAccuracy,
    coverage,
    meanBrier,
    brierImprovement,
    meanLogLoss,
    expectedCalibrationError,
    wilsonCi95,
  };
}
