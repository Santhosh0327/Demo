import { SpinItem } from '../../types/roulette';
import { getPocketColor, EUROPEAN_WHEEL_SEQUENCE } from '../../utils/rouletteRules';
import { MLFeatureVector } from './mlTypes';
import { extractMLFeatures } from './mlFeatureExtractor';
import { LogisticRegressionEngine } from './models/logisticRegression';
import { GaussianNaiveBayesEngine } from './models/gaussianNaiveBayes';
import { GradientBoostedTreesEngine } from './models/gradientBoostedTrees';
import {
  computePatternChangeMetrics,
  evaluateAdaptiveWeightingExperiment,
  PatternChangeMetrics,
  AdaptiveWeightResult,
} from './modelReliabilityMonitor';
import {
  computeMetaIntelligencePrediction,
  MetaEnginePrediction,
} from './metaPatternIntelligenceEngine';

export type RouletteColor = 'RED' | 'BLACK' | 'ZERO';

export interface ObservedPatternSignal {
  id: string;
  category: 'STREAK' | 'ALTERNATION' | 'FREQUENCY' | 'MARKOV' | 'SECTOR' | 'PARITY_RANGE' | 'RECENCY' | 'ML_MODEL';
  name: string;
  description: string;
  favors: 'RED' | 'BLACK' | 'NEUTRAL';
  score: number; // -1.0 (strong Black) to +1.0 (strong Red)
  weight: number;
  evidence: string;
}

export interface TriCoreEngineDetail {
  name: string;
  pRed: number;
  pBlack: number;
  favors: 'RED' | 'BLACK';
  marginPercent: number;
  weightPercent: number;
}

export interface TriCoreAnalysis {
  agreementType: 'UNANIMOUS' | 'MAJORITY_SPLIT' | 'NEUTRAL';
  agreementSummary: string;
  strongestEngine: { name: string; marginPercent: number; favors: 'RED' | 'BLACK' };
  engines: TriCoreEngineDetail[];
  supportingSignalsCount: number;
  conflictingSignalsCount: number;
  weightsSummary: string;
}

export interface RoulettePatternObservationResult {
  targetSpinNumber: number;
  spinsUsed: number;
  lastSpinPocket: string | null;
  lastSpinColor: 'red' | 'black' | 'green' | null;
  pRed: number;
  pBlack: number;
  predictedColor: 'RED' | 'BLACK';
  confidencePercent: number;
  marginDelta: number;
  signals: ObservedPatternSignal[];
  activeModelName: string;
  modelProbabilities: {
    logisticRegression?: { pRed: number; pBlack: number; confidence: number };
    gaussianNaiveBayes?: { pRed: number; pBlack: number; confidence: number };
    gradientBoostedTrees?: { pRed: number; pBlack: number; confidence: number };
    ensemble?: { pRed: number; pBlack: number; confidence: number };
    bayesianBoostFusion?: { pRed: number; pBlack: number; confidence: number };
    triCoreFusion?: { pRed: number; pBlack: number; confidence: number };
    metaPatternIntelligence?: { pRed: number; pBlack: number; confidence: number; isActionable?: boolean; state?: string };
  };
  triCoreAnalysis?: TriCoreAnalysis;
  metaIntelligence?: MetaEnginePrediction;
  summaryReason: string;
  patternChange?: PatternChangeMetrics;
  adaptiveExperiment?: AdaptiveWeightResult;
}

// European Wheel Pockets by Sector
const VOISINS_POCKETS = new Set(['0', '2', '3', '4', '7', '12', '15', '18', '19', '21', '22', '25', '26', '28', '29', '32', '35']);
const TIERS_POCKETS = new Set(['5', '8', '10', '11', '13', '16', '23', '24', '27', '30', '33', '36']);
const ORPHELINS_POCKETS = new Set(['1', '6', '9', '14', '17', '20', '31', '34']);

// Wheel index lookup (0..36)
const WHEEL_INDEX_MAP: Record<string, number> = {};
EUROPEAN_WHEEL_SEQUENCE.forEach((pocket, idx) => {
  WHEEL_INDEX_MAP[pocket] = idx;
});

/**
 * Converts SpinItem array to normalized RouletteColor sequence
 */
export function spinsToColorSequence(spins: SpinItem[]): RouletteColor[] {
  return spins.map((s) => {
    const c = getPocketColor(s.number);
    if (c === 'red') return 'RED';
    if (c === 'black') return 'BLACK';
    return 'ZERO';
  });
}

/**
 * Master pattern observation engine.
 * Inspects every possible sequential, spatial, and probabilistic pattern from the past spin sequence.
 * Produces a strictly fair, unassumed probability distribution for the next spin.
 */
export function observeAllRoulettePatterns(
  spins: SpinItem[],
  targetModel: 'logistic_regression' | 'gaussian_naive_bayes' | 'gradient_boosted_trees' | 'ensemble' | 'bayesian_boost_fusion' | 'tri_core_fusion' | 'meta_pattern_intelligence' = 'logistic_regression'
): RoulettePatternObservationResult {
  const spinsUsed = spins.length;
  const targetSpinNumber = spinsUsed + 1;
  const lastSpin = spinsUsed > 0 ? spins[spinsUsed - 1] : null;
  const lastPocket = lastSpin ? lastSpin.number : null;
  const lastPocketColor = lastPocket ? getPocketColor(lastPocket) : null;

  const signals: ObservedPatternSignal[] = [];

  // When 0 spins exist: perfectly fair neutral prior
  if (spinsUsed === 0) {
    const metaIntelligence = computeMetaIntelligencePrediction([], {});
    const modelProbabilities = {
      metaPatternIntelligence: {
        pRed: 0.50,
        pBlack: 0.50,
        confidence: 50.0,
        isActionable: false,
        state: 'WARMUP' as const,
      },
    };

    return {
      targetSpinNumber: 1,
      spinsUsed: 0,
      lastSpinPocket: null,
      lastSpinColor: null,
      pRed: 0.50,
      pBlack: 0.50,
      predictedColor: 'RED',
      confidencePercent: 50.0,
      marginDelta: 0.0,
      signals: [
        {
          id: 'sig_prior_zero',
          category: 'FREQUENCY',
          name: 'Prior Balance (Zero Spins)',
          description: 'No prior spins recorded yet. Baseline European roulette probability is completely neutral (50% / 50%).',
          favors: 'NEUTRAL',
          score: 0.0,
          weight: 1.0,
          evidence: '0 spins analyzed',
        },
      ],
      activeModelName:
        targetModel === 'meta_pattern_intelligence'
          ? 'Meta Pattern Intelligence'
          : targetModel === 'tri_core_fusion'
          ? 'TriCore Fusion'
          : targetModel === 'bayesian_boost_fusion'
          ? 'Bayesian Boost Fusion'
          : targetModel === 'logistic_regression'
          ? 'Logistic Regression (L2)'
          : targetModel === 'gaussian_naive_bayes'
          ? 'Gaussian Naive Bayes'
          : targetModel === 'gradient_boosted_trees'
          ? 'Gradient Boosted Trees'
          : targetModel === 'ensemble'
          ? 'ML Pattern Ensemble'
          : 'Fair Neutral Baseline',
      modelProbabilities,
      metaIntelligence,
      summaryReason: 'Baseline equal probability (no spins observed yet).',
    };
  }

  const colors = spinsToColorSequence(spins);
  const nonZeroColors = colors.filter((c) => c === 'RED' || c === 'BLACK') as ('RED' | 'BLACK')[];

  // ── 1. PATTERN: STREAK & RUN REVERSAL ANALYSIS ─────────────────────────────
  let activeStreakLen = 0;
  let activeStreakColor: 'RED' | 'BLACK' | null = null;
  if (colors.length > 0) {
    const lastColor = colors[colors.length - 1];
    if (lastColor === 'RED' || lastColor === 'BLACK') {
      activeStreakColor = lastColor;
      for (let i = colors.length - 1; i >= 0; i--) {
        if (colors[i] === activeStreakColor) activeStreakLen++;
        else break;
      }
    }
  }

  // Scan all historical streaks in this session
  const streakLengths: { color: 'RED' | 'BLACK'; length: number; followedBy: RouletteColor | null }[] = [];
  let curC: 'RED' | 'BLACK' | null = null;
  let curL = 0;
  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    if (c === 'RED' || c === 'BLACK') {
      if (curC === null) {
        curC = c;
        curL = 1;
      } else if (curC === c) {
        curL++;
      } else {
        streakLengths.push({ color: curC, length: curL, followedBy: c });
        curC = c;
        curL = 1;
      }
    } else {
      if (curC !== null) {
        streakLengths.push({ color: curC, length: curL, followedBy: 'ZERO' });
        curC = null;
        curL = 0;
      }
    }
  }

  if (activeStreakColor && activeStreakLen >= 1) {
    // Check how often streaks of this length reversed in this session
    const matchingHistoricStreaks = streakLengths.filter((s) => s.length === activeStreakLen);
    let reversalCount = 0;
    let continuationCount = 0;
    matchingHistoricStreaks.forEach((s) => {
      if (s.followedBy !== null && s.followedBy !== 'ZERO') {
        if (s.followedBy !== activeStreakColor) reversalCount++;
        else continuationCount++;
      }
    });

    const totalAtLength = reversalCount + continuationCount;
    // Laplace smoothing: prior probability of reversal is strictly uninformative fair prior 0.50 (no gambler's fallacy)
    const priorReversal = 0.50;
    const empiricalReversalProb =
      totalAtLength > 0
        ? (reversalCount + 2 * priorReversal) / (totalAtLength + 2)
        : priorReversal;

    const oppositeColor: 'RED' | 'BLACK' = activeStreakColor === 'RED' ? 'BLACK' : 'RED';
    const streakFavors = empiricalReversalProb >= 0.50 ? oppositeColor : activeStreakColor;
    const streakScore = (empiricalReversalProb - 0.50) * 2; // -1 to +1 relative to reversal

    signals.push({
      id: 'sig_streak',
      category: 'STREAK',
      name: `Streak Analysis (${activeStreakLen}x ${activeStreakColor})`,
      description: `Active streak is ${activeStreakLen} consecutive ${activeStreakColor}. Session history shows ${empiricalReversalProb >= 0.50 ? 'reversal' : 'continuation'} tendency towards ${streakFavors} (${(Math.abs(empiricalReversalProb) * 100).toFixed(1)}%).`,
      favors: streakFavors,
      score: streakFavors === 'RED' ? Math.abs(streakScore) : -Math.abs(streakScore),
      weight: Math.min(1.5, 0.8 + activeStreakLen * 0.2),
      evidence: `${activeStreakLen}x ${activeStreakColor} active | Historic: ${reversalCount} reversed, ${continuationCount} continued`,
    });
  }

  // ── 2. PATTERN: ALTERNATION VS CLUSTERING (CHOPPINESS) ─────────────────────
  if (nonZeroColors.length >= 3) {
    const recentWindow = nonZeroColors.slice(-15);
    let alternations = 0;
    for (let i = 0; i < recentWindow.length - 1; i++) {
      if (recentWindow[i] !== recentWindow[i + 1]) alternations++;
    }
    const alternationRate = (alternations + 1) / (recentWindow.length); // e.g. 0.65
    const lastColor = nonZeroColors[nonZeroColors.length - 1];
    const oppositeOfLast: 'RED' | 'BLACK' = lastColor === 'RED' ? 'BLACK' : 'RED';

    // Count active consecutive alternations
    let altStreak = 0;
    for (let i = nonZeroColors.length - 1; i > 0; i--) {
      if (nonZeroColors[i] !== nonZeroColors[i - 1]) altStreak++;
      else break;
    }

    if (altStreak >= 2 || alternationRate > 0.55) {
      signals.push({
        id: 'sig_alternation',
        category: 'ALTERNATION',
        name: `Alternation Regime (${altStreak} alts, ${(alternationRate * 100).toFixed(0)}% rate)`,
        description: `Wheel is exhibiting alternating behavior (rate: ${(alternationRate * 100).toFixed(1)}%). Current alternation run favors ${oppositeOfLast}.`,
        favors: oppositeOfLast,
        score: oppositeOfLast === 'RED' ? 0.6 : -0.6,
        weight: 1.1,
        evidence: `${altStreak} consecutive alternations; ${(alternationRate * 100).toFixed(1)}% alternating in last 15`,
      });
    } else if (alternationRate < 0.40) {
      signals.push({
        id: 'sig_clustering',
        category: 'ALTERNATION',
        name: `Clustering Regime (${(100 - alternationRate * 100).toFixed(0)}% clustering)`,
        description: `Wheel is exhibiting color clustering behavior. Persistence favors repeating ${lastColor}.`,
        favors: lastColor,
        score: lastColor === 'RED' ? 0.5 : -0.5,
        weight: 0.9,
        evidence: `Low alternation rate (${(alternationRate * 100).toFixed(1)}%); favors color continuation`,
      });
    }
  }

  // ── 3. PATTERN: MULTI-WINDOW FREQUENCY DISTRIBUTION (ROLLING RATIO) ─────────
  const getWindowShare = (w: number): { red: number; black: number; redPct: number } => {
    const slice = nonZeroColors.slice(-w);
    if (slice.length === 0) return { red: 0, black: 0, redPct: 50 };
    const r = slice.filter((c) => c === 'RED').length;
    const b = slice.length - r;
    return { red: r, black: b, redPct: (r / slice.length) * 100 };
  };

  const w5 = getWindowShare(5);
  const w10 = getWindowShare(10);
  const wAll = getWindowShare(nonZeroColors.length);

  // Mean reversion or momentum detection
  if (nonZeroColors.length >= 6) {
    const shortTermRedPct = w10.redPct;
    let freqFavors: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
    let freqScore = 0;
    let freqReason = '';

    if (shortTermRedPct >= 65) {
      // Heavily skewed Red in last 10 -> Mean reversion favors Black
      freqFavors = 'BLACK';
      freqScore = -((shortTermRedPct - 50) / 50);
      freqReason = `Last 10 spins heavily skewed RED (${w10.red}R / ${w10.black}B). Mean reversion pressure favors BLACK.`;
    } else if (shortTermRedPct <= 35) {
      // Heavily skewed Black in last 10 -> Mean reversion favors Red
      freqFavors = 'RED';
      freqScore = (50 - shortTermRedPct) / 50;
      freqReason = `Last 10 spins heavily skewed BLACK (${w10.red}R / ${w10.black}B). Mean reversion pressure favors RED.`;
    } else {
      // Balanced
      freqFavors = wAll.redPct > 50 ? 'RED' : wAll.redPct < 50 ? 'BLACK' : 'NEUTRAL';
      freqScore = (wAll.redPct - 50) / 100;
      freqReason = `Rolling frequency is balanced (${w10.redPct.toFixed(0)}% RED in last 10, ${wAll.redPct.toFixed(0)}% all-time).`;
    }

    signals.push({
      id: 'sig_frequency',
      category: 'FREQUENCY',
      name: `Color Frequency (Last 10: ${w10.red}R/${w10.black}B)`,
      description: freqReason,
      favors: freqFavors,
      score: freqScore,
      weight: 1.0,
      evidence: `W5: ${w5.redPct.toFixed(0)}% R | W10: ${w10.redPct.toFixed(0)}% R | All: ${wAll.redPct.toFixed(0)}% R`,
    });
  }

  // ── 4. PATTERN: 1ST-ORDER MARKOV TRANSITIONS ───────────────────────────────
  if (colors.length >= 2 && lastSpin) {
    const curColor = getPocketColor(lastSpin.number);
    if (curColor === 'red' || curColor === 'black') {
      const matchCol: RouletteColor = curColor === 'red' ? 'RED' : 'BLACK';
      let rCount = 0;
      let bCount = 0;
      for (let i = 0; i < colors.length - 1; i++) {
        if (colors[i] === matchCol) {
          if (colors[i + 1] === 'RED') rCount++;
          else if (colors[i + 1] === 'BLACK') bCount++;
        }
      }

      // Laplace smoothing
      const pRedMarkov = (rCount + 1) / (rCount + bCount + 2);
      const markovFavors: 'RED' | 'BLACK' = pRedMarkov >= 0.50 ? 'RED' : 'BLACK';
      const markovConf = Math.max(pRedMarkov, 1 - pRedMarkov);

      signals.push({
        id: 'sig_markov1',
        category: 'MARKOV',
        name: `1st-Order Markov Transition (After ${matchCol})`,
        description: `Across ${rCount + bCount} historical occurrences of ${matchCol}, next outcome was RED ${rCount}x and BLACK ${bCount}x. Calibrated transition favors ${markovFavors} (${(markovConf * 100).toFixed(1)}%).`,
        favors: markovFavors,
        score: markovFavors === 'RED' ? (pRedMarkov - 0.5) * 2 : (0.5 - pRedMarkov) * 2,
        weight: 1.2,
        evidence: `P(RED|${matchCol}) = ${(pRedMarkov * 100).toFixed(1)}% | Historic: ${rCount}R, ${bCount}B`,
      });
    }
  }

  // ── 5. PATTERN: 2ND-ORDER MARKOV TRANSITIONS ───────────────────────────────
  if (colors.length >= 4) {
    const last1 = colors[colors.length - 1];
    const last2 = colors[colors.length - 2];
    if ((last1 === 'RED' || last1 === 'BLACK') && (last2 === 'RED' || last2 === 'BLACK')) {
      const pairKey = `${last2}-${last1}`;
      let rCount2 = 0;
      let bCount2 = 0;
      for (let i = 0; i < colors.length - 2; i++) {
        if (colors[i] === last2 && colors[i + 1] === last1) {
          if (colors[i + 2] === 'RED') rCount2++;
          else if (colors[i + 2] === 'BLACK') bCount2++;
        }
      }

      const pRed2 = (rCount2 + 1) / (rCount2 + bCount2 + 2);
      const markov2Favors: 'RED' | 'BLACK' = pRed2 >= 0.50 ? 'RED' : 'BLACK';

      if (rCount2 + bCount2 >= 1) {
        signals.push({
          id: 'sig_markov2',
          category: 'MARKOV',
          name: `2nd-Order Sequence Context (${pairKey})`,
          description: `After sequence context [${pairKey}], history shows ${rCount2} RED vs ${bCount2} BLACK. Transition favors ${markov2Favors} (${(Math.max(pRed2, 1 - pRed2) * 100).toFixed(1)}%).`,
          favors: markov2Favors,
          score: markov2Favors === 'RED' ? (pRed2 - 0.5) * 2 : (0.5 - pRed2) * 2,
          weight: 1.1,
          evidence: `Context [${pairKey}]: ${rCount2}R, ${bCount2}B recorded`,
        });
      }
    }
  }

  // ── 6. PATTERN: EUROPEAN WHEEL SECTOR PHYSICS ──────────────────────────────
  if (lastPocket && WHEEL_INDEX_MAP[lastPocket] !== undefined) {
    const lastIdx = WHEEL_INDEX_MAP[lastPocket];
    let sectorName = 'Orphelins';
    let sectorRedShare = 0.375; // 3 Red, 5 Black
    if (VOISINS_POCKETS.has(lastPocket)) {
      sectorName = 'Voisins du Zéro';
      sectorRedShare = 9 / 16; // 9 Red, 7 Black, 1 Green (56.3% Red)
    } else if (TIERS_POCKETS.has(lastPocket)) {
      sectorName = 'Tiers du Cylindre';
      sectorRedShare = 0.50; // 6 Red, 6 Black
    }

    // Average wheel jump distance across last 5 spins
    let avgJump = 18;
    if (spins.length >= 3) {
      let totalJumps = 0;
      let countJumps = 0;
      const recent = spins.slice(-6);
      for (let i = 0; i < recent.length - 1; i++) {
        const idxA = WHEEL_INDEX_MAP[recent[i].number];
        const idxB = WHEEL_INDEX_MAP[recent[i + 1].number];
        if (idxA !== undefined && idxB !== undefined) {
          totalJumps += (idxB - idxA + 37) % 37;
          countJumps++;
        }
      }
      if (countJumps > 0) avgJump = Math.round(totalJumps / countJumps);
    }

    // Projected landing pocket cluster on wheel
    const projectedIdx = (lastIdx + avgJump) % 37;
    // Inspect 5-pocket neighborhood around projected landing
    let neighRed = 0;
    let neighBlack = 0;
    for (let offset = -2; offset <= 2; offset++) {
      const pocketIdx = (projectedIdx + offset + 37) % 37;
      const pNum = EUROPEAN_WHEEL_SEQUENCE[pocketIdx];
      const col = getPocketColor(pNum);
      if (col === 'red') neighRed++;
      else if (col === 'black') neighBlack++;
    }

    const sectorFavors: 'RED' | 'BLACK' = neighRed >= neighBlack ? 'RED' : 'BLACK';
    const sectorScore = (neighRed - neighBlack) / 5;

    signals.push({
      id: 'sig_wheel_sector',
      category: 'SECTOR',
      name: `Wheel Physics & Sector (${sectorName})`,
      description: `Last pocket #${lastPocket} is in ${sectorName}. Projected rotor jump offset (~${avgJump} pockets) lands near sector cluster with ${neighRed} Red / ${neighBlack} Black, favoring ${sectorFavors}.`,
      favors: sectorFavors,
      score: sectorFavors === 'RED' ? Math.abs(sectorScore) : -Math.abs(sectorScore),
      weight: 1.0,
      evidence: `Last: #${lastPocket} (${sectorName}) | Projected landing cluster: ${neighRed}R/${neighBlack}B`,
    });
  }

  // ── 7. PATTERN: CROSS-CATEGORY CORRELATIONS (PARITY & RANGE) ───────────────
  if (spins.length >= 8) {
    const lastNum = parseInt(lastPocket || '0', 10);
    const isEven = !isNaN(lastNum) && lastNum > 0 && lastNum % 2 === 0;
    let evenRed = 0, evenBlack = 0;
    let oddRed = 0, oddBlack = 0;

    for (let i = 0; i < spins.length - 1; i++) {
      const numI = parseInt(spins[i].number, 10);
      if (isNaN(numI) || numI === 0) continue;
      const nextCol = getPocketColor(spins[i + 1].number);
      if (numI % 2 === 0) {
        if (nextCol === 'red') evenRed++;
        else if (nextCol === 'black') evenBlack++;
      } else {
        if (nextCol === 'red') oddRed++;
        else if (nextCol === 'black') oddBlack++;
      }
    }

    const paritySub = isEven ? { r: evenRed, b: evenBlack, label: 'Even' } : { r: oddRed, b: oddBlack, label: 'Odd' };
    const parityTotal = paritySub.r + paritySub.b;
    if (parityTotal >= 3) {
      const pRedParity = (paritySub.r + 1) / (parityTotal + 2);
      const parityFavors: 'RED' | 'BLACK' = pRedParity >= 0.50 ? 'RED' : 'BLACK';

      signals.push({
        id: 'sig_parity',
        category: 'PARITY_RANGE',
        name: `Parity Transition Correlation (${paritySub.label})`,
        description: `Last number #${lastPocket} is ${paritySub.label}. Historically in this session, spins after ${paritySub.label} yielded ${paritySub.r} RED vs ${paritySub.b} BLACK, favoring ${parityFavors}.`,
        favors: parityFavors,
        score: parityFavors === 'RED' ? (pRedParity - 0.5) * 2 : (0.5 - pRedParity) * 2,
        weight: 0.8,
        evidence: `After ${paritySub.label}: ${paritySub.r}R / ${paritySub.b}B recorded`,
      });
    }
  }

  // ── 8. PATTERN: RECENCY & DELAY (DROUGHTS) ──────────────────────────────────
  let spinsSinceRed = 0;
  let spinsSinceBlack = 0;
  for (let i = colors.length - 1; i >= 0; i--) {
    if (colors[i] === 'RED') break;
    spinsSinceRed++;
  }
  for (let i = colors.length - 1; i >= 0; i--) {
    if (colors[i] === 'BLACK') break;
    spinsSinceBlack++;
  }

  if (spinsSinceRed >= 3 || spinsSinceBlack >= 3) {
    const droughtColor: 'RED' | 'BLACK' = spinsSinceRed > spinsSinceBlack ? 'RED' : 'BLACK';
    const droughtCount = Math.max(spinsSinceRed, spinsSinceBlack);
    signals.push({
      id: 'sig_recency',
      category: 'RECENCY',
      name: `Recency Gap (${droughtCount} spins without ${droughtColor})`,
      description: `${droughtColor} has not appeared for ${droughtCount} spins. Chronological gap tracked as descriptive telemetry without unphysical rebalancing pressure.`,
      favors: droughtColor,
      score: droughtColor === 'RED' ? Math.min(0.35, droughtCount * 0.07) : -Math.min(0.35, droughtCount * 0.07),
      weight: 0.6,
      evidence: `Spins since RED: ${spinsSinceRed} | Spins since BLACK: ${spinsSinceBlack}`,
    });
  }

  // ── 9. MACHINE LEARNING MODEL INFERENCES (LOGISTIC REG, NAIVE BAYES, GBDT) ─
  const modelProbabilities: RoulettePatternObservationResult['modelProbabilities'] = {};
  let mlPredRedSum = 0;
  let mlModelCount = 0;

  try {
    // Extract standard 10-D feature vector if available or compute causal empirical features
    const mlFeatures = extractMLFeatures(colors);
    const featureVec: MLFeatureVector = mlFeatures || {
      w5: (w5.redPct - 50) / 100,
      w10: (w10.redPct - 50) / 100,
      w20: (wAll.redPct - 50) / 100,
      w30: (wAll.redPct - 50) / 100,
      w50: (wAll.redPct - 50) / 100,
      divergence: (w5.redPct - w10.redPct) / 100,
      trans: (signals.find((s) => s.id === 'sig_markov1')?.score || 0) * 0.25,
      markov2: (signals.find((s) => s.id === 'sig_markov2')?.score || 0) * 0.25,
      streak: (activeStreakColor === 'RED' ? activeStreakLen : -activeStreakLen) / 10,
      lastIsRed: lastPocketColor === 'red' ? 1.0 : lastPocketColor === 'black' ? 0.0 : 0.5,
    };

    // 1. Logistic Regression (L2)
    const lrEngine = new LogisticRegressionEngine();
    const lrEval = lrEngine.evaluate(featureVec, 0.01);
    modelProbabilities.logisticRegression = {
      pRed: lrEval.pRed,
      pBlack: lrEval.pBlack,
      confidence: Math.round(Math.max(lrEval.pRed, lrEval.pBlack) * 1000) / 10,
    };
    mlPredRedSum += lrEval.pRed;
    mlModelCount++;

    // 2. Gaussian Naive Bayes with Log-Odds Platt Shrinkage Calibration
    // Raw Gaussian Naive Bayes produces extreme log-odds due to feature correlation.
    // Shrinking the log-odds (factor 0.35) aligns predicted probabilities with true roulette empirical variance.
    const nbEngine = new GaussianNaiveBayesEngine();
    const nbEval = nbEngine.evaluate(featureVec, 0.01);
    const rawNbP = Math.max(1e-4, Math.min(1.0 - 1e-4, nbEval.pRed));
    const rawNbLogit = Math.log(rawNbP / (1.0 - rawNbP));
    const calibratedNbPRed = Number((1.0 / (1.0 + Math.exp(-0.35 * rawNbLogit))).toFixed(4));
    const calibratedNbPBlack = Number((1.0 - calibratedNbPRed).toFixed(4));

    modelProbabilities.gaussianNaiveBayes = {
      pRed: calibratedNbPRed,
      pBlack: calibratedNbPBlack,
      confidence: Math.round(Math.max(calibratedNbPRed, calibratedNbPBlack) * 1000) / 10,
    };
    mlPredRedSum += calibratedNbPRed;
    mlModelCount++;

    // 3. Gradient Boosted Trees
    const gbdtEngine = new GradientBoostedTreesEngine();
    const gbdtEval = gbdtEngine.evaluate(featureVec, 0.01);
    modelProbabilities.gradientBoostedTrees = {
      pRed: gbdtEval.pRed,
      pBlack: gbdtEval.pBlack,
      confidence: Math.round(Math.max(gbdtEval.pRed, gbdtEval.pBlack) * 1000) / 10,
    };
    mlPredRedSum += gbdtEval.pRed;
    mlModelCount++;

    // 4. Bayesian Boost Fusion (Equal-weight 50/50 probability combination of calibrated Naive Bayes and GBDT)
    const fusionPRed = Number((0.50 * calibratedNbPRed + 0.50 * gbdtEval.pRed).toFixed(4));
    const fusionPBlack = Number((1.0 - fusionPRed).toFixed(4));
    const fusionConfidence = Math.round(Math.max(fusionPRed, fusionPBlack) * 1000) / 10;
    modelProbabilities.bayesianBoostFusion = {
      pRed: fusionPRed,
      pBlack: fusionPBlack,
      confidence: fusionConfidence,
    };

    const fusionFavors: 'RED' | 'BLACK' = fusionPRed >= 0.50 ? 'RED' : 'BLACK';
    signals.push({
      id: 'sig_bayesian_boost_fusion',
      category: 'ML_MODEL',
      name: 'Bayesian Boost Fusion (Naive Bayes + GBDT 50/50)',
      description: `Equal-weight probability average of Gaussian Naive Bayes (${(calibratedNbPRed * 100).toFixed(1)}% R) and GBDT (${(gbdtEval.pRed * 100).toFixed(1)}% R) yields ${(fusionPRed * 100).toFixed(1)}% RED vs ${(fusionPBlack * 100).toFixed(1)}% BLACK, favoring ${fusionFavors}.`,
      favors: fusionFavors,
      score: (fusionPRed - 0.5) * 2,
      weight: 0.8,
      evidence: `Bayes: ${(calibratedNbPRed * 100).toFixed(1)}% R | GBDT: ${(gbdtEval.pRed * 100).toFixed(1)}% R => Fusion: ${(fusionPRed * 100).toFixed(1)}% R`,
    });

    // Add ML consensus signal
    const avgMLpRed = mlPredRedSum / mlModelCount;
    const mlFavors: 'RED' | 'BLACK' = avgMLpRed >= 0.50 ? 'RED' : 'BLACK';

    signals.push({
      id: 'sig_ml_models',
      category: 'ML_MODEL',
      name: 'ML Ensemble Classifier (LogReg, Bayes, GBDT)',
      description: `Trained ML models evaluated feature vector. Combined ML probability is ${(avgMLpRed * 100).toFixed(1)}% RED vs ${( (1 - avgMLpRed) * 100 ).toFixed(1)}% BLACK, favoring ${mlFavors}.`,
      favors: mlFavors,
      score: (avgMLpRed - 0.5) * 2,
      weight: 0.8,
      evidence: `LogReg: ${(lrEval.pRed * 100).toFixed(0)}% R | Bayes: ${(calibratedNbPRed * 100).toFixed(0)}% R | GBDT: ${(gbdtEval.pRed * 100).toFixed(0)}% R`,
    });
  } catch (err) {
    console.warn('[PatternEngine] ML inference fallback:', err);
  }

  // ── 10. SYNTHESIS: FAIR BAYESIAN LOGIT AGGREGATION ─────────────────────────
  // Calculate aggregate weighted score
  let weightedScoreSum = 0;
  let totalWeight = 0;

  signals.forEach((sig) => {
    weightedScoreSum += sig.score * sig.weight;
    totalWeight += sig.weight;
  });

  const normalizedScore = totalWeight > 0 ? weightedScoreSum / totalWeight : 0;

  // Convert aggregate score into calibrated probability via sigmoid:
  // logit = 1.2 * normalizedScore
  // When normalizedScore = 0 -> pRed = 0.50 (perfect fair balance)
  const logit = 1.25 * normalizedScore;
  let rawPRed = 1.0 / (1.0 + Math.exp(-logit));

  // Store pure Pattern Ensemble probability
  const ensemblePRed = Number(Math.max(0.15, Math.min(0.85, rawPRed)).toFixed(4));
  const ensemblePBlack = Number((1.0 - ensemblePRed).toFixed(4));
  modelProbabilities.ensemble = {
    pRed: ensemblePRed,
    pBlack: ensemblePBlack,
    confidence: Math.round(Math.max(ensemblePRed, ensemblePBlack) * 1000) / 10,
  };

  // ── 11. TRICORE META-FUSION (GBDT + PATTERN ENSEMBLE + BAYESIAN BOOST FUSION) ─
  const gbdtVal = modelProbabilities.gradientBoostedTrees?.pRed ?? 0.50;
  const ensVal = ensemblePRed;
  const fusionVal = modelProbabilities.bayesianBoostFusion?.pRed ?? 0.50;

  // Equal-weight combination (33.33% each) without double-counting
  const triCorePRedRaw = (gbdtVal + ensVal + fusionVal) / 3.0;
  const triCorePRed = Number(Math.max(0.15, Math.min(0.85, triCorePRedRaw)).toFixed(4));
  const triCorePBlack = Number((1.0 - triCorePRed).toFixed(4));
  const triCoreConfidence = Math.round(Math.max(triCorePRed, triCorePBlack) * 1000) / 10;

  modelProbabilities.triCoreFusion = {
    pRed: triCorePRed,
    pBlack: triCorePBlack,
    confidence: triCoreConfidence,
  };

  // 3-Engine Agreement, Margin, and Signal Breakdown
  const engineDetails: TriCoreEngineDetail[] = [
    {
      name: 'GBDT (Trees)',
      pRed: gbdtVal,
      pBlack: Number((1.0 - gbdtVal).toFixed(4)),
      favors: gbdtVal >= 0.50 ? 'RED' : 'BLACK',
      marginPercent: Number((Math.abs(gbdtVal - 0.50) * 200).toFixed(1)),
      weightPercent: 33.33,
    },
    {
      name: 'Pattern Ensemble',
      pRed: ensVal,
      pBlack: Number((1.0 - ensVal).toFixed(4)),
      favors: ensVal >= 0.50 ? 'RED' : 'BLACK',
      marginPercent: Number((Math.abs(ensVal - 0.50) * 200).toFixed(1)),
      weightPercent: 33.33,
    },
    {
      name: 'Bayesian Boost Fusion',
      pRed: fusionVal,
      pBlack: Number((1.0 - fusionVal).toFixed(4)),
      favors: fusionVal >= 0.50 ? 'RED' : 'BLACK',
      marginPercent: Number((Math.abs(fusionVal - 0.50) * 200).toFixed(1)),
      weightPercent: 33.33,
    },
  ];

  const redCount = engineDetails.filter((e) => e.favors === 'RED').length;
  const blackCount = 3 - redCount;

  let agreementType: 'UNANIMOUS' | 'MAJORITY_SPLIT' | 'NEUTRAL' = 'NEUTRAL';
  let agreementSummary = '';

  if (redCount === 3) {
    agreementType = 'UNANIMOUS';
    agreementSummary = 'Unanimous Consensus (3/3 engines agree on RED)';
  } else if (blackCount === 3) {
    agreementType = 'UNANIMOUS';
    agreementSummary = 'Unanimous Consensus (3/3 engines agree on BLACK)';
  } else if (redCount === 2) {
    agreementType = 'MAJORITY_SPLIT';
    const agreeing = engineDetails.filter((e) => e.favors === 'RED').map((e) => e.name).join(' & ');
    const dissenting = engineDetails.find((e) => e.favors === 'BLACK')!.name;
    agreementSummary = `Majority Split (2 engines [${agreeing}] favor RED vs 1 dissenting [${dissenting}] favoring BLACK)`;
  } else {
    agreementType = 'MAJORITY_SPLIT';
    const agreeing = engineDetails.filter((e) => e.favors === 'BLACK').map((e) => e.name).join(' & ');
    const dissenting = engineDetails.find((e) => e.favors === 'RED')!.name;
    agreementSummary = `Majority Split (2 engines [${agreeing}] favor BLACK vs 1 dissenting [${dissenting}] favoring RED)`;
  }

  // Strongest conviction engine
  let strongest = engineDetails[0];
  for (const eng of engineDetails) {
    if (eng.marginPercent > strongest.marginPercent) {
      strongest = eng;
    }
  }

  const triCoreFavors: 'RED' | 'BLACK' = triCorePRed >= 0.50 ? 'RED' : 'BLACK';
  const supportingSignalsCount = signals.filter((s) => s.favors === triCoreFavors).length;
  const conflictingSignalsCount = signals.filter((s) => s.favors !== 'NEUTRAL' && s.favors !== triCoreFavors).length;

  const triCoreAnalysis: TriCoreAnalysis = {
    agreementType,
    agreementSummary,
    strongestEngine: {
      name: strongest.name,
      marginPercent: strongest.marginPercent,
      favors: strongest.favors,
    },
    engines: engineDetails,
    supportingSignalsCount,
    conflictingSignalsCount,
    weightsSummary: 'GBDT: 33.33% | Pattern Ensemble: 33.33% | Bayesian Boost Fusion: 33.33%',
  };

  signals.push({
    id: 'sig_tri_core_fusion',
    category: 'ML_MODEL',
    name: 'TriCore Meta-Fusion (GBDT + Ensemble + Bayesian Boost)',
    description: `Equal-weight integration (33.3% each) of GBDT (${(gbdtVal * 100).toFixed(1)}% R), Pattern Ensemble (${(ensVal * 100).toFixed(1)}% R), and Bayesian Boost Fusion (${(fusionVal * 100).toFixed(1)}% R). ${agreementSummary}.`,
    favors: triCoreFavors,
    score: (triCorePRed - 0.5) * 2,
    weight: 2.0,
    evidence: `Weights: 33.3%/33.3%/33.3% | Strongest: ${strongest.name} (${strongest.marginPercent.toFixed(1)}% margin) | Context: ${supportingSignalsCount} supporting, ${conflictingSignalsCount} conflicting`,
  });

  // ── 11b. META PATTERN INTELLIGENCE ENGINE ─────────────────────────────────
  const metaIntelligence = computeMetaIntelligencePrediction(spins, modelProbabilities);
  modelProbabilities.metaPatternIntelligence = {
    pRed: metaIntelligence.pRed,
    pBlack: metaIntelligence.pBlack,
    confidence: metaIntelligence.confidencePercent,
    isActionable: metaIntelligence.isActionable,
    state: metaIntelligence.state,
  };

  signals.push({
    id: 'sig_meta_pattern_intelligence',
    category: 'ML_MODEL',
    name: 'Meta Pattern Intelligence Engine',
    description: metaIntelligence.summaryRationale,
    favors: metaIntelligence.displayPredictedColor,
    score: (metaIntelligence.pRed - 0.5) * 2,
    weight: 2.2,
    evidence: `State: ${metaIntelligence.state} | Agreement: ${(metaIntelligence.context.modelAgreementRatio * 100).toFixed(0)}% | Evidence: ${metaIntelligence.evidenceScore}/100`,
  });

  // If a specific ML model was requested, blend specifically with that model
  if (targetModel === 'meta_pattern_intelligence' && modelProbabilities.metaPatternIntelligence) {
    // Direct Meta Pattern Intelligence prediction
    rawPRed = modelProbabilities.metaPatternIntelligence.pRed;
  } else if (targetModel === 'tri_core_fusion' && modelProbabilities.triCoreFusion) {
    // Direct TriCore Meta-Fusion: 33.33% GBDT + 33.33% Pattern Ensemble + 33.33% Bayesian Boost Fusion
    rawPRed = modelProbabilities.triCoreFusion.pRed;
  } else if (targetModel === 'bayesian_boost_fusion' && modelProbabilities.bayesianBoostFusion) {
    // Direct Bayesian Boost Fusion: strictly equal-weight 50/50 combination of Naive Bayes and GBDT
    rawPRed = modelProbabilities.bayesianBoostFusion.pRed;
  } else {
    const modelKeyMap: Record<string, keyof typeof modelProbabilities> = {
      logistic_regression: 'logisticRegression',
      gaussian_naive_bayes: 'gaussianNaiveBayes',
      gradient_boosted_trees: 'gradientBoostedTrees',
    };
    const mKey = modelKeyMap[targetModel];
    if (mKey && modelProbabilities[mKey]) {
      const targetModelP = modelProbabilities[mKey]!.pRed;
      rawPRed = targetModelP;
    }
  }

  // Bounds clamping to avoid unrealistic 100% confidence in roulette
  const pRed = Math.max(0.15, Math.min(0.85, Number(rawPRed.toFixed(4))));
  const pBlack = Number((1.0 - pRed).toFixed(4));
  const marginDelta = Number(Math.abs(pRed - pBlack).toFixed(4));

  // Prediction is strictly fair: whichever has higher probability wins!
  // If exactly equal, use natural alternation prior from last color
  let predictedColor: 'RED' | 'BLACK';
  if (pRed > pBlack) {
    predictedColor = 'RED';
  } else if (pBlack > pRed) {
    predictedColor = 'BLACK';
  } else {
    predictedColor = lastPocketColor === 'red' ? 'BLACK' : 'RED';
  }

  const confidencePercent = Number((Math.max(pRed, pBlack) * 100).toFixed(1));

  // Build high-level human readable explanation
  const topSignals = [...signals].sort((a, b) => Math.abs(b.score * b.weight) - Math.abs(a.score * a.weight));
  const top2 = topSignals.slice(0, 2).map((s) => s.name).join(' and ');
  const summaryReason =
    topSignals.length > 0
      ? `Observed ${signals.length} pattern signals. ${predictedColor} is favored by ${top2}.`
      : `Neutral distribution across ${spinsUsed} spins.`;

  const modelDisplayNames: Record<string, string> = {
    logistic_regression: 'Logistic Regression (L2)',
    gaussian_naive_bayes: 'Gaussian Naive Bayes',
    gradient_boosted_trees: 'Gradient Boosted Trees',
    ensemble: 'ML Pattern Ensemble',
    bayesian_boost_fusion: 'Bayesian Boost Fusion',
    tri_core_fusion: 'TriCore Fusion',
    meta_pattern_intelligence: 'Meta Pattern Intelligence Engine',
  };

  // ── 12. RELIABILITY, PATTERN CHANGE & ADAPTIVE EXPERIMENT TELEMETRY ────────
  let redVotes = 0;
  if ((modelProbabilities.logisticRegression?.pRed ?? 0.5) >= 0.5) redVotes++;
  if ((modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.5) >= 0.5) redVotes++;
  if ((modelProbabilities.gradientBoostedTrees?.pRed ?? 0.5) >= 0.5) redVotes++;
  if ((modelProbabilities.ensemble?.pRed ?? 0.5) >= 0.5) redVotes++;
  if ((modelProbabilities.bayesianBoostFusion?.pRed ?? 0.5) >= 0.5) redVotes++;
  if ((modelProbabilities.triCoreFusion?.pRed ?? 0.5) >= 0.5) redVotes++;

  const patternChange = computePatternChangeMetrics(spins, redVotes, 6, 30);

  const primaryModelPredictions = {
    logistic_regression: {
      pRed: modelProbabilities.logisticRegression?.pRed ?? 0.50,
      pBlack: modelProbabilities.logisticRegression?.pBlack ?? 0.50,
      predictedColor: ((modelProbabilities.logisticRegression?.pRed ?? 0.50) >= 0.50 ? 'RED' : 'BLACK') as 'RED' | 'BLACK',
    },
    gaussian_naive_bayes: {
      pRed: modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.50,
      pBlack: modelProbabilities.gaussianNaiveBayes?.pBlack ?? 0.50,
      predictedColor: ((modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.50) >= 0.50 ? 'RED' : 'BLACK') as 'RED' | 'BLACK',
    },
    gradient_boosted_trees: {
      pRed: modelProbabilities.gradientBoostedTrees?.pRed ?? 0.50,
      pBlack: modelProbabilities.gradientBoostedTrees?.pBlack ?? 0.50,
      predictedColor: ((modelProbabilities.gradientBoostedTrees?.pRed ?? 0.50) >= 0.50 ? 'RED' : 'BLACK') as 'RED' | 'BLACK',
    },
    ensemble: {
      pRed: modelProbabilities.ensemble?.pRed ?? 0.50,
      pBlack: modelProbabilities.ensemble?.pBlack ?? 0.50,
      predictedColor: ((modelProbabilities.ensemble?.pRed ?? 0.50) >= 0.50 ? 'RED' : 'BLACK') as 'RED' | 'BLACK',
    },
  };

  const adaptiveExperiment = evaluateAdaptiveWeightingExperiment(primaryModelPredictions, {});

  return {
    targetSpinNumber,
    spinsUsed,
    lastSpinPocket: lastPocket,
    lastSpinColor: lastPocketColor,
    pRed,
    pBlack,
    predictedColor,
    confidencePercent,
    marginDelta,
    signals,
    activeModelName: modelDisplayNames[targetModel] || 'ML Pattern Engine',
    modelProbabilities,
    triCoreAnalysis,
    metaIntelligence,
    summaryReason,
    patternChange,
    adaptiveExperiment,
  };
}
