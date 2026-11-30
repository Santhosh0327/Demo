import {
  ColorRegime,
  ColorRegimeStats,
  FamilyColorOutput,
  RouletteColor,
} from './colorTypes';

/**
 * Calculates Total Variation Distance (TVD) between color distributions in two windows.
 */
function calculateWindowTvd(
  history: RouletteColor[],
  windowShort: number,
  windowLong: number
): number {
  const n = history.length;
  if (n < windowShort) return 0;

  const actualShort = Math.min(n, windowShort);
  const actualLong = Math.min(n, windowLong);

  let redShort = 0, blackShort = 0, zeroShort = 0;
  for (let i = n - actualShort; i < n; i++) {
    if (history[i] === 'RED') redShort++;
    else if (history[i] === 'BLACK') blackShort++;
    else zeroShort++;
  }

  let redLong = 0, blackLong = 0, zeroLong = 0;
  for (let i = n - actualLong; i < n; i++) {
    if (history[i] === 'RED') redLong++;
    else if (history[i] === 'BLACK') blackLong++;
    else zeroLong++;
  }

  const pR_short = redShort / actualShort;
  const pB_short = blackShort / actualShort;
  const pZ_short = zeroShort / actualShort;

  const pR_long = redLong / actualLong;
  const pB_long = blackLong / actualLong;
  const pZ_long = zeroLong / actualLong;

  // TVD = 0.5 * sum(|p_i - q_i|)
  return 0.5 * (Math.abs(pR_short - pR_long) + Math.abs(pB_short - pB_long) + Math.abs(pZ_short - pZ_long));
}

/**
 * Computes Feature Family F: Regime / Change Point Detector.
 * Compares multi-scale color distributions across window pairs:
 * (5 vs 20, 10 vs 30, 20 vs 50, 30 vs 100).
 */
export function computeColorRegimeDetector(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorRegimeStats;
} {
  const n = colorHistory.length;

  if (n < 20) {
    const stats: ColorRegimeStats = {
      regime: 'LOW_INFORMATION',
      regimeStrength: 0.2,
      distributionShiftScore: 0.0,
      windowDivergences: {
        w5_vs_w20: 0,
        w10_vs_w30: 0,
        w20_vs_w50: 0,
        w30_vs_w100: 0,
      },
      reliability: 0.2,
    };

    const familyOutput: FamilyColorOutput = {
      familyId: 'familyF_regime',
      familyName: 'Regime Detector',
      preference: 'NEUTRAL',
      redScore: 50,
      blackScore: 50,
      evidenceStrength: 0.1,
      sampleSize: n,
      reliability: 0.2,
      uncertainty: 0.8,
      diagnostics: { regime: 'LOW_INFORMATION', shiftScore: 0 },
    };

    return { familyOutput, stats };
  }

  const div5_20 = calculateWindowTvd(colorHistory, 5, 20);
  const div10_30 = calculateWindowTvd(colorHistory, 10, 30);
  const div20_50 = calculateWindowTvd(colorHistory, 20, 50);
  const div30_100 = calculateWindowTvd(colorHistory, 30, 100);

  // Weighted distribution shift score
  const distributionShiftScore =
    div5_20 * 0.4 +
    div10_30 * 0.3 +
    div20_50 * 0.2 +
    div30_100 * 0.1;

  let regime: ColorRegime = 'STABLE';
  let regimeStrength = 0.5;

  if (distributionShiftScore > 0.32) {
    regime = 'VOLATILE';
    regimeStrength = Math.min(1.0, distributionShiftScore / 0.5);
  } else if (distributionShiftScore > 0.16) {
    regime = 'SHIFTING';
    regimeStrength = Math.min(1.0, (distributionShiftScore - 0.16) / 0.16);
  } else {
    regime = 'STABLE';
    regimeStrength = Math.min(1.0, (0.16 - distributionShiftScore) / 0.16);
  }

  // Calculate recent color drift to inform preference
  const last10 = colorHistory.slice(-10);
  const redCount10 = last10.filter((c) => c === 'RED').length;
  const blackCount10 = last10.filter((c) => c === 'BLACK').length;

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  let redScore = 50;
  let blackScore = 50;

  if (regime === 'STABLE') {
    // In stable regimes, steady trend or balanced
    if (redCount10 >= 7) {
      preference = 'RED';
      redScore = 58;
      blackScore = 42;
    } else if (blackCount10 >= 7) {
      preference = 'BLACK';
      blackScore = 58;
      redScore = 42;
    }
  } else if (regime === 'VOLATILE') {
    // High volatility implies higher uncertainty / pull to neutral
    redScore = 50;
    blackScore = 50;
    preference = 'NEUTRAL';
  } else {
    // SHIFTING
    if (redCount10 > blackCount10 + 2) {
      preference = 'RED';
      redScore = 55;
      blackScore = 45;
    } else if (blackCount10 > redCount10 + 2) {
      preference = 'BLACK';
      blackScore = 55;
      redScore = 45;
    }
  }

  const reliability = Math.min(1.0, n / 50);
  const uncertainty = regime === 'VOLATILE' ? 0.8 : regime === 'SHIFTING' ? 0.5 : 0.3;

  const stats: ColorRegimeStats = {
    regime,
    regimeStrength,
    distributionShiftScore,
    windowDivergences: {
      w5_vs_w20: div5_20,
      w10_vs_w30: div10_30,
      w20_vs_w50: div20_50,
      w30_vs_w100: div30_100,
    },
    reliability,
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyF_regime',
    familyName: 'Regime Detector',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.abs(redScore - blackScore) / 50,
    sampleSize: n,
    reliability,
    uncertainty,
    diagnostics: {
      regime,
      regimeStrength,
      distributionShiftScore,
    },
  };

  return { familyOutput, stats };
}
