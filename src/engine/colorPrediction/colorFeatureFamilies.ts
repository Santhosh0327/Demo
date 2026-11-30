import {
  calculateColorEntropy,
} from './colorUtils';
import {
  ColorAnalogStats,
  ColorCalibrationMemoryStats,
  ColorEntropyStats,
  ColorFamilyIndependence,
  ColorGapStats,
  ColorMotifStats,
  ColorSettlementRecord,
  ColorStreakStats,
  FamilyColorOutput,
  MultiWindowFrequencyStats,
  MultiWindowFrequencyWindow,
  RAW_COLOR_REFERENCE,
  RouletteColor,
  SignalQualityLabel,
} from './colorTypes';

const RED_PRIOR = RAW_COLOR_REFERENCE;
const BLACK_PRIOR = RAW_COLOR_REFERENCE;

// ============================================================================
// FAMILY A: MULTI-WINDOW COLOR FREQUENCY
// ============================================================================

export function computeColorFrequencyFamily(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: MultiWindowFrequencyStats;
} {
  const n = colorHistory.length;
  const windowSizes: (number | 'full')[] = [5, 10, 20, 30, 50, 100, 'full'];
  const windows: Record<string, MultiWindowFrequencyWindow> = {};

  for (const w of windowSizes) {
    const size = w === 'full' ? n : Math.min(n, w);
    const slice = size > 0 ? colorHistory.slice(-size) : [];
    let redCount = 0, blackCount = 0, zeroCount = 0;

    for (const c of slice) {
      if (c === 'RED') redCount++;
      else if (c === 'BLACK') blackCount++;
      else zeroCount++;
    }

    const total = slice.length;
    const redRate = total > 0 ? redCount / total : RED_PRIOR;
    const blackRate = total > 0 ? blackCount / total : BLACK_PRIOR;

    windows[`w${w}`] = {
      window: w,
      redCount,
      blackCount,
      zeroCount,
      total,
      redRate,
      blackRate,
      expectedRate: RED_PRIOR,
      redDeviation: redRate - RED_PRIOR,
      blackDeviation: blackRate - BLACK_PRIOR,
    };
  }

  const r5 = windows['w5'].redRate;
  const r10 = windows['w10'].redRate;
  const r20 = windows['w20'].redRate;
  const r50 = windows['w50'].redRate;

  const shortVsMediumMovement = r5 - r20;
  const mediumVsLongMovement = r20 - r50;
  const momentum = (r5 - RED_PRIOR) * 0.4 + (r10 - RED_PRIOR) * 0.3 + (r20 - RED_PRIOR) * 0.3;
  const acceleration = (r5 - r10) - (r10 - r20);

  const sampleSize = n;
  const reliability = Math.min(1.0, n / 40);

  // Score formulation:
  // Reflects mild empirical momentum without assuming deterministic due-ness
  const redScore = Math.max(
    0,
    Math.min(100, Math.round(50 + momentum * 100 * reliability))
  );
  const blackScore = Math.max(
    0,
    Math.min(100, Math.round(50 - momentum * 100 * reliability))
  );

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  if (redScore > blackScore + 2) preference = 'RED';
  else if (blackScore > redScore + 2) preference = 'BLACK';

  const evidenceStrength = Math.abs(redScore - blackScore) / 50;
  const uncertainty = 1.0 - Math.min(1.0, evidenceStrength * reliability);

  const stats: MultiWindowFrequencyStats = {
    windows,
    shortVsMediumMovement,
    mediumVsLongMovement,
    momentum,
    acceleration,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyA_frequency',
    familyName: 'Multi-Window Color Frequency',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.min(1.0, evidenceStrength),
    sampleSize,
    reliability,
    uncertainty,
    diagnostics: {
      momentum,
      shortVsMediumMovement,
      acceleration,
    },
  };

  return { familyOutput, stats };
}

// ============================================================================
// FAMILY D: RUN / STREAK STRUCTURE
// ============================================================================

export function computeColorStreakFamily(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorStreakStats;
} {
  const n = colorHistory.length;
  if (n === 0) {
    const stats: ColorStreakStats = {
      currentRedStreak: 0,
      currentBlackStreak: 0,
      recentMaxRedStreak: 0,
      recentMaxBlackStreak: 0,
      repeatRate: 0.5,
      switchRate: 0.5,
      alternationLength: 0,
      twoRunActive: false,
      threeRunActive: false,
      reliability: 0,
    };
    const familyOutput: FamilyColorOutput = {
      familyId: 'familyD_streaks',
      familyName: 'Streak & Run Dynamics',
      preference: 'NEUTRAL',
      redScore: 50,
      blackScore: 50,
      evidenceStrength: 0,
      sampleSize: 0,
      reliability: 0,
      uncertainty: 1.0,
    };
    return { familyOutput, stats };
  }

  // Calculate current streak
  let currentRedStreak = 0;
  let currentBlackStreak = 0;
  const lastColor = colorHistory[n - 1];

  if (lastColor === 'RED') {
    for (let i = n - 1; i >= 0; i--) {
      if (colorHistory[i] === 'RED') currentRedStreak++;
      else break;
    }
  } else if (lastColor === 'BLACK') {
    for (let i = n - 1; i >= 0; i--) {
      if (colorHistory[i] === 'BLACK') currentBlackStreak++;
      else break;
    }
  }

  // Max streak in recent 50
  const recentSlice = colorHistory.slice(-50);
  let recentMaxRedStreak = 0;
  let recentMaxBlackStreak = 0;
  let curR = 0, curB = 0;

  for (const c of recentSlice) {
    if (c === 'RED') {
      curR++;
      curB = 0;
      if (curR > recentMaxRedStreak) recentMaxRedStreak = curR;
    } else if (c === 'BLACK') {
      curB++;
      curR = 0;
      if (curB > recentMaxBlackStreak) recentMaxBlackStreak = curB;
    } else {
      curR = 0;
      curB = 0;
    }
  }

  // Repeat and Switch rates
  let repeats = 0;
  let switches = 0;
  for (let i = 0; i < n - 1; i++) {
    const c1 = colorHistory[i];
    const c2 = colorHistory[i + 1];
    if (c1 === 'RED' && c2 === 'RED') repeats++;
    else if (c1 === 'BLACK' && c2 === 'BLACK') repeats++;
    else if ((c1 === 'RED' && c2 === 'BLACK') || (c1 === 'BLACK' && c2 === 'RED')) switches++;
  }
  const totalTransitions = repeats + switches;
  const repeatRate = totalTransitions > 0 ? repeats / totalTransitions : 0.5;
  const switchRate = totalTransitions > 0 ? switches / totalTransitions : 0.5;

  // Alternation length
  let alternationLength = 0;
  for (let i = n - 1; i >= 1; i--) {
    const cCurrent = colorHistory[i];
    const cPrev = colorHistory[i - 1];
    if (
      (cCurrent === 'RED' && cPrev === 'BLACK') ||
      (cCurrent === 'BLACK' && cPrev === 'RED')
    ) {
      alternationLength++;
    } else {
      break;
    }
  }

  // Two-run and three-run structure detection
  const twoRunActive =
    n >= 4 &&
    ((colorHistory[n - 4] === 'RED' &&
      colorHistory[n - 3] === 'RED' &&
      colorHistory[n - 2] === 'BLACK' &&
      colorHistory[n - 1] === 'BLACK') ||
      (colorHistory[n - 4] === 'BLACK' &&
        colorHistory[n - 3] === 'BLACK' &&
        colorHistory[n - 2] === 'RED' &&
        colorHistory[n - 1] === 'RED'));

  const threeRunActive =
    n >= 6 &&
    colorHistory[n - 3] === colorHistory[n - 2] &&
    colorHistory[n - 2] === colorHistory[n - 1] &&
    colorHistory[n - 1] !== 'ZERO';

  const reliability = Math.min(1.0, n / 30);

  // Preference evaluation based on structural tendencies
  let redScore = 50;
  let blackScore = 50;

  if (alternationLength >= 3) {
    // Active alternating chop: if switchRate > 0.55, next is expected to alternate
    if (lastColor === 'RED') {
      blackScore += Math.round(10 * reliability);
      redScore -= Math.round(10 * reliability);
    } else if (lastColor === 'BLACK') {
      redScore += Math.round(10 * reliability);
      blackScore -= Math.round(10 * reliability);
    }
  } else if (repeatRate > 0.56 && (currentRedStreak >= 2 || currentBlackStreak >= 2)) {
    // Trending repeat environment
    if (currentRedStreak >= 2) {
      redScore += Math.round(8 * reliability);
      blackScore -= Math.round(8 * reliability);
    } else if (currentBlackStreak >= 2) {
      blackScore += Math.round(8 * reliability);
      redScore -= Math.round(8 * reliability);
    }
  }

  redScore = Math.max(0, Math.min(100, redScore));
  blackScore = Math.max(0, Math.min(100, blackScore));

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  if (redScore > blackScore + 2) preference = 'RED';
  else if (blackScore > redScore + 2) preference = 'BLACK';

  const stats: ColorStreakStats = {
    currentRedStreak,
    currentBlackStreak,
    recentMaxRedStreak,
    recentMaxBlackStreak,
    repeatRate,
    switchRate,
    alternationLength,
    twoRunActive,
    threeRunActive,
    reliability,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyD_streaks',
    familyName: 'Streak & Run Dynamics',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.abs(redScore - blackScore) / 50,
    sampleSize: n,
    reliability,
    uncertainty: 1.0 - Math.min(1.0, (Math.abs(redScore - blackScore) / 50) * reliability),
    diagnostics: {
      currentRedStreak,
      currentBlackStreak,
      repeatRate,
      switchRate,
      alternationLength,
    },
  };

  return { familyOutput, stats };
}

// ============================================================================
// FAMILY E: RECENCY / GAP
// ============================================================================

export function computeColorGapFamily(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorGapStats;
} {
  const n = colorHistory.length;

  let spinsSinceLastRed = n;
  let spinsSinceLastBlack = n;
  let spinsSinceZero = n;

  for (let i = n - 1; i >= 0; i--) {
    if (colorHistory[i] === 'RED' && spinsSinceLastRed === n) {
      spinsSinceLastRed = n - 1 - i;
    }
    if (colorHistory[i] === 'BLACK' && spinsSinceLastBlack === n) {
      spinsSinceLastBlack = n - 1 - i;
    }
    if (colorHistory[i] === 'ZERO' && spinsSinceZero === n) {
      spinsSinceZero = n - 1 - i;
    }
  }

  // Calculate gap distributions
  const redGaps: number[] = [];
  const blackGaps: number[] = [];
  let lastRedIdx = -1;
  let lastBlackIdx = -1;

  for (let i = 0; i < n; i++) {
    if (colorHistory[i] === 'RED') {
      if (lastRedIdx !== -1) redGaps.push(i - lastRedIdx);
      lastRedIdx = i;
    } else if (colorHistory[i] === 'BLACK') {
      if (lastBlackIdx !== -1) blackGaps.push(i - lastBlackIdx);
      lastBlackIdx = i;
    }
  }

  const calcMean = (arr: number[]) =>
    arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 2.05;
  const calcMedian = (arr: number[]) => {
    if (arr.length === 0) return 2;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  };
  const calcStd = (arr: number[], mean: number) => {
    if (arr.length <= 1) return 1.0;
    const variance = arr.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / arr.length;
    return Math.sqrt(variance);
  };

  const redMeanGap = calcMean(redGaps);
  const redMedianGap = calcMedian(redGaps);
  const redGapVolatility = calcStd(redGaps, redMeanGap);

  const blackMeanGap = calcMean(blackGaps);
  const blackMedianGap = calcMedian(blackGaps);
  const blackGapVolatility = calcStd(blackGaps, blackMeanGap);

  const reliability = Math.min(1.0, (redGaps.length + blackGaps.length) / 40);

  // No "due color" rule: keep scores near baseline
  const redScore = 50;
  const blackScore = 50;

  const stats: ColorGapStats = {
    spinsSinceLastRed,
    spinsSinceLastBlack,
    spinsSinceZero,
    redMeanGap,
    redMedianGap,
    redGapVolatility,
    blackMeanGap,
    blackMedianGap,
    blackGapVolatility,
    reliability,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyE_gaps',
    familyName: 'Recency & Gap Distributions',
    preference: 'NEUTRAL',
    redScore,
    blackScore,
    evidenceStrength: 0.1,
    sampleSize: n,
    reliability,
    uncertainty: 0.9,
    diagnostics: {
      spinsSinceLastRed,
      spinsSinceLastBlack,
      spinsSinceZero,
    },
  };

  return { familyOutput, stats };
}

// ============================================================================
// FAMILY G: ENTROPY / UNCERTAINTY
// ============================================================================

export function computeColorEntropyFamily(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorEntropyStats;
} {
  const n = colorHistory.length;
  const slice = colorHistory.slice(-25);

  let redCount = 0, blackCount = 0, zeroCount = 0;
  for (const c of slice) {
    if (c === 'RED') redCount++;
    else if (c === 'BLACK') blackCount++;
    else zeroCount++;
  }

  const shannonEntropy = calculateColorEntropy(redCount, blackCount, zeroCount);

  // Near equal red and black creates high uncertainty
  const total = redCount + blackCount;
  const balanceFactor = total > 0 ? 1.0 - Math.abs(redCount - blackCount) / total : 1.0;
  const uncertaintyScore = shannonEntropy * 0.6 + balanceFactor * 0.4;
  const isHighUncertainty = uncertaintyScore > 0.85;
  const entropyPenalty = Math.max(0.0, (uncertaintyScore - 0.7) / 0.3);

  const stats: ColorEntropyStats = {
    shannonEntropy,
    uncertaintyScore,
    entropyPenalty,
    isHighUncertainty,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyG_entropy',
    familyName: 'Entropy & Uncertainty Gating',
    preference: 'NEUTRAL',
    redScore: 50,
    blackScore: 50,
    evidenceStrength: 1.0 - uncertaintyScore,
    sampleSize: slice.length,
    reliability: Math.min(1.0, slice.length / 25),
    uncertainty: uncertaintyScore,
    diagnostics: {
      shannonEntropy,
      uncertaintyScore,
      isHighUncertainty,
    },
  };

  return { familyOutput, stats };
}

// ============================================================================
// FAMILY H: SEQUENCE MOTIFS
// ============================================================================

export function computeColorMotifFamily(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorMotifStats;
} {
  const n = colorHistory.length;
  if (n < 6) {
    const stats: ColorMotifStats = {
      matchedMotif: null,
      support: 0,
      nextStateDistribution: { RED: 0, BLACK: 0, ZERO: 0 },
      recency: 0,
      sampleSize: 0,
      reliability: 0,
    };
    const familyOutput: FamilyColorOutput = {
      familyId: 'familyH_motifs',
      familyName: 'Sequence Motifs',
      preference: 'NEUTRAL',
      redScore: 50,
      blackScore: 50,
      evidenceStrength: 0,
      sampleSize: 0,
      reliability: 0,
      uncertainty: 1.0,
    };
    return { familyOutput, stats };
  }

  // Look for motif of length 3 at the tail: [C_{n-3}, C_{n-2}, C_{n-1}]
  const targetMotif = `${colorHistory[n - 3]},${colorHistory[n - 2]},${colorHistory[n - 1]}`;
  let support = 0;
  const nextCounts: Record<RouletteColor, number> = { RED: 0, BLACK: 0, ZERO: 0 };
  let mostRecentMatchIdx = -1;

  for (let i = 0; i < n - 4; i++) {
    const candidate = `${colorHistory[i]},${colorHistory[i + 1]},${colorHistory[i + 2]}`;
    if (candidate === targetMotif) {
      support++;
      mostRecentMatchIdx = i + 2;
      const follow = colorHistory[i + 3];
      nextCounts[follow]++;
    }
  }

  // Minimum sample requirements: at least 3 historical matches required
  const minMatches = 3;
  let reliability = 0;
  let redScore = 50;
  let blackScore = 50;

  if (support >= minMatches) {
    reliability = Math.min(1.0, support / 10);
    const totalFollow = nextCounts.RED + nextCounts.BLACK + nextCounts.ZERO;
    const pRed = totalFollow > 0 ? nextCounts.RED / totalFollow : RED_PRIOR;
    const pBlack = totalFollow > 0 ? nextCounts.BLACK / totalFollow : BLACK_PRIOR;

    redScore = Math.max(0, Math.min(100, Math.round(50 + (pRed - RED_PRIOR) * 100 * reliability)));
    blackScore = Math.max(0, Math.min(100, Math.round(50 + (pBlack - BLACK_PRIOR) * 100 * reliability)));
  }

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  if (redScore > blackScore + 2) preference = 'RED';
  else if (blackScore > redScore + 2) preference = 'BLACK';

  const stats: ColorMotifStats = {
    matchedMotif: targetMotif,
    support,
    nextStateDistribution: nextCounts,
    recency: mostRecentMatchIdx !== -1 ? n - 1 - mostRecentMatchIdx : 0,
    sampleSize: support,
    reliability,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyH_motifs',
    familyName: 'Sequence Motifs',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.abs(redScore - blackScore) / 50,
    sampleSize: support,
    reliability,
    uncertainty: 1.0 - reliability,
    diagnostics: {
      matchedMotif: targetMotif,
      support,
      nextCounts,
    },
  };

  return { familyOutput, stats };
}

// ============================================================================
// FAMILY I: ANALOG WINDOW SEARCH
// ============================================================================

export function computeColorAnalogFamily(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorAnalogStats;
} {
  const n = colorHistory.length;
  const windowLength = 8;

  if (n < windowLength + 10) {
    const stats: ColorAnalogStats = {
      numberOfMatches: 0,
      averageSimilarity: 0,
      redFollowCount: 0,
      blackFollowCount: 0,
      zeroFollowCount: 0,
      reliability: 0,
    };
    const familyOutput: FamilyColorOutput = {
      familyId: 'familyI_analog',
      familyName: 'Analog Window Search',
      preference: 'NEUTRAL',
      redScore: 50,
      blackScore: 50,
      evidenceStrength: 0,
      sampleSize: 0,
      reliability: 0,
      uncertainty: 1.0,
    };
    return { familyOutput, stats };
  }

  const recentWindow = colorHistory.slice(-windowLength);
  let matchesCount = 0;
  let totalSim = 0;
  let redFollow = 0, blackFollow = 0, zeroFollow = 0;

  // Search prior history (strictly excluding overlapping tail)
  for (let i = 0; i <= n - windowLength - 2; i++) {
    let matchPockets = 0;
    for (let j = 0; j < windowLength; j++) {
      if (colorHistory[i + j] === recentWindow[j]) {
        matchPockets++;
      }
    }

    const similarity = matchPockets / windowLength;
    if (similarity >= 0.75) {
      matchesCount++;
      totalSim += similarity;
      const follow = colorHistory[i + windowLength];
      if (follow === 'RED') redFollow++;
      else if (follow === 'BLACK') blackFollow++;
      else zeroFollow++;
    }
  }

  const avgSim = matchesCount > 0 ? totalSim / matchesCount : 0;
  const reliability = matchesCount >= 3 ? Math.min(1.0, (matchesCount / 8) * avgSim) : 0;

  let redScore = 50;
  let blackScore = 50;

  if (reliability > 0.1) {
    const total = redFollow + blackFollow + zeroFollow;
    const pR = total > 0 ? redFollow / total : RED_PRIOR;
    const pB = total > 0 ? blackFollow / total : BLACK_PRIOR;
    redScore = Math.max(0, Math.min(100, Math.round(50 + (pR - RED_PRIOR) * 100 * reliability)));
    blackScore = Math.max(0, Math.min(100, Math.round(50 + (pB - BLACK_PRIOR) * 100 * reliability)));
  }

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  if (redScore > blackScore + 2) preference = 'RED';
  else if (blackScore > redScore + 2) preference = 'BLACK';

  const stats: ColorAnalogStats = {
    numberOfMatches: matchesCount,
    averageSimilarity: avgSim,
    redFollowCount: redFollow,
    blackFollowCount: blackFollow,
    zeroFollowCount: zeroFollow,
    reliability,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyI_analog',
    familyName: 'Analog Window Search',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.abs(redScore - blackScore) / 50,
    sampleSize: matchesCount,
    reliability,
    uncertainty: 1.0 - reliability,
    diagnostics: {
      matchesCount,
      avgSim,
      redFollow,
      blackFollow,
    },
  };

  return { familyOutput, stats };
}

// ============================================================================
// FAMILY J: PREDICTION CALIBRATION MEMORY
// ============================================================================

export function computeColorCalibrationMemoryFamily(
  priorRecords: ColorSettlementRecord[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorCalibrationMemoryStats;
} {
  const n = priorRecords.length;

  const defaultSignalRel: Record<SignalQualityLabel, number> = {
    STRONG: 0.5,
    MEDIUM: 0.5,
    WEAK: 0.5,
    NO_SIGNAL: 0.5,
  };

  if (n === 0) {
    const stats: ColorCalibrationMemoryStats = {
      recentRedReliability: 0.5,
      recentBlackReliability: 0.5,
      signalLevelReliability: defaultSignalRel,
      regimeSpecificHitRate: 0.5,
      totalPriorSettledEvaluated: 0,
      reliability: 0,
    };
    const familyOutput: FamilyColorOutput = {
      familyId: 'familyJ_calibration',
      familyName: 'Prediction Calibration Memory',
      preference: 'NEUTRAL',
      redScore: 50,
      blackScore: 50,
      evidenceStrength: 0,
      sampleSize: 0,
      reliability: 0,
      uncertainty: 1.0,
    };
    return { familyOutput, stats };
  }

  const recent20 = priorRecords.slice(-20);
  const redEvaluated = recent20.filter((r) => r.preSpinSnapshot.predictedColor === 'RED' && !r.isNotBet);
  const blackEvaluated = recent20.filter((r) => r.preSpinSnapshot.predictedColor === 'BLACK' && !r.isNotBet);

  const redHits = redEvaluated.filter((r) => r.isHit).length;
  const blackHits = blackEvaluated.filter((r) => r.isHit).length;

  const recentRedReliability = redEvaluated.length > 0 ? redHits / redEvaluated.length : 0.5;
  const recentBlackReliability = blackEvaluated.length > 0 ? blackHits / blackEvaluated.length : 0.5;

  // Signal level reliability
  const signalMap: Record<SignalQualityLabel, { total: number; hits: number }> = {
    STRONG: { total: 0, hits: 0 },
    MEDIUM: { total: 0, hits: 0 },
    WEAK: { total: 0, hits: 0 },
    NO_SIGNAL: { total: 0, hits: 0 },
  };

  for (const r of recent20) {
    const lbl = r.preSpinSnapshot.signalQuality.label;
    if (lbl !== 'NO_SIGNAL') {
      signalMap[lbl].total++;
      if (r.isHit) signalMap[lbl].hits++;
    }
  }

  const signalLevelReliability: Record<SignalQualityLabel, number> = {
    STRONG: signalMap.STRONG.total > 0 ? signalMap.STRONG.hits / signalMap.STRONG.total : 0.5,
    MEDIUM: signalMap.MEDIUM.total > 0 ? signalMap.MEDIUM.hits / signalMap.MEDIUM.total : 0.5,
    WEAK: signalMap.WEAK.total > 0 ? signalMap.WEAK.hits / signalMap.WEAK.total : 0.5,
    NO_SIGNAL: 0.5,
  };

  const reliability = Math.min(1.0, n / 25);

  // Slight dampening or boost based on recent calibration without loss chasing
  let redScore = 50;
  let blackScore = 50;

  if (redEvaluated.length >= 5 && recentRedReliability > 0.6) {
    redScore += Math.round(5 * reliability);
  } else if (redEvaluated.length >= 5 && recentRedReliability < 0.4) {
    redScore -= Math.round(5 * reliability);
  }

  if (blackEvaluated.length >= 5 && recentBlackReliability > 0.6) {
    blackScore += Math.round(5 * reliability);
  } else if (blackEvaluated.length >= 5 && recentBlackReliability < 0.4) {
    blackScore -= Math.round(5 * reliability);
  }

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  if (redScore > blackScore + 2) preference = 'RED';
  else if (blackScore > redScore + 2) preference = 'BLACK';

  const stats: ColorCalibrationMemoryStats = {
    recentRedReliability,
    recentBlackReliability,
    signalLevelReliability,
    regimeSpecificHitRate: 0.5,
    totalPriorSettledEvaluated: n,
    reliability,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyJ_calibration',
    familyName: 'Prediction Calibration Memory',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.abs(redScore - blackScore) / 50,
    sampleSize: n,
    reliability,
    uncertainty: 1.0 - reliability,
    diagnostics: {
      recentRedReliability,
      recentBlackReliability,
      totalEvaluated: n,
    },
  };

  return { familyOutput, stats };
}

// ============================================================================
// FAMILY INDEPENDENCE & DE-CORRELATION
// ============================================================================

export function evaluateColorFamilyIndependence(
  outputs: FamilyColorOutput[]
): ColorFamilyIndependence {
  // Cluster related families into 5 orthogonal domains:
  // Cluster 1: Frequency & Momentum (Family A, Family F)
  // Cluster 2: Sequential Dynamics (Family B, Family C)
  // Cluster 3: Patterns & Motifs (Family D, Family H)
  // Cluster 4: Analog & Recency (Family E, Family I)
  // Cluster 5: Calibration & Entropy (Family G, Family J)

  const outputMap = new Map<string, FamilyColorOutput>();
  for (const o of outputs) {
    outputMap.set(o.familyId, o);
  }

  const resolveCluster = (id1: string, id2: string): 'RED' | 'BLACK' | 'NEUTRAL' => {
    const o1 = outputMap.get(id1);
    const o2 = outputMap.get(id2);

    let redSum = (o1?.redScore || 50) + (o2?.redScore || 50);
    let blackSum = (o1?.blackScore || 50) + (o2?.blackScore || 50);

    if (redSum > blackSum + 6) return 'RED';
    if (blackSum > redSum + 6) return 'BLACK';
    return 'NEUTRAL';
  };

  const c1 = resolveCluster('familyA_frequency', 'familyF_regime');
  const c2 = resolveCluster('familyB_transition', 'familyC_markov');
  const c3 = resolveCluster('familyD_streaks', 'familyH_motifs');
  const c4 = resolveCluster('familyE_gaps', 'familyI_analog');
  const c5 = resolveCluster('familyG_entropy', 'familyJ_calibration');

  const clusters = [c1, c2, c3, c4, c5];

  const redClusters = clusters.filter((c) => c === 'RED').length;
  const blackClusters = clusters.filter((c) => c === 'BLACK').length;
  const neutralClusters = clusters.filter((c) => c === 'NEUTRAL').length;

  // Active independent clusters with reliable vote
  const activeClusters = redClusters + blackClusters;
  const dominantClusterCount = Math.max(redClusters, blackClusters);

  const familyAgreement = activeClusters > 0 ? dominantClusterCount / activeClusters : 0.5;
  const familyConflict =
    activeClusters > 0 ? (Math.min(redClusters, blackClusters) * 2) / activeClusters : 0.0;

  // Effective independent families: weighted number of active independent clusters
  const effectiveIndependentFamilies = Math.max(1, dominantClusterCount + (neutralClusters > 0 ? 0.5 : 0));

  return {
    effectiveIndependentFamilies: Math.round(effectiveIndependentFamilies * 10) / 10,
    familyAgreement,
    familyConflict,
    clusterAgreements: {
      frequencyMomentum: c1,
      sequentialDynamics: c2,
      patternsMotifs: c3,
      analogRecency: c4,
      calibrationEntropy: c5,
    },
  };
}
