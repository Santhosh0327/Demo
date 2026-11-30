import { RouletteColor } from './colorPhase2Types';

export interface MultiWindowFamilyResult {
  preference: 'RED' | 'BLACK' | 'NEUTRAL';
  windows: Record<
    string,
    {
      redShare: number;
      blackShare: number;
      total: number;
    }
  >;
  shortVsLongDivergence: number;
  directionStability: number;
  momentum: number;
  persistence: number;
  favoredColor: 'RED' | 'BLACK' | 'NEUTRAL';
  evidenceContribution: number;
  redScore: number;
  blackScore: number;
}

/**
 * Feature Family B: Multi-Window Family
 * Windows: 5, 10, 20, 30, 50, 100, full history
 * Measures:
 * - RED share / BLACK share across windows
 * - Short vs Long divergence (e.g. W5 vs W50)
 * - Direction stability (proportion of windows agreeing on majority)
 * - Momentum (rate of change between short and medium windows)
 * - Persistence (how consistently the trend holds across consecutive window sizes)
 */
export function computeColorPhase2MultiWindowFamily(
  colorHistory: RouletteColor[]
): MultiWindowFamilyResult {
  const windowSizes = [5, 10, 20, 30, 50, 100];
  const windowsData: Record<string, { redShare: number; blackShare: number; total: number }> = {};

  let redWinsCount = 0;
  let blackWinsCount = 0;
  let validWindowCount = 0;

  for (const w of windowSizes) {
    if (colorHistory.length >= Math.min(w, 5)) {
      const slice = colorHistory.slice(-w);
      let r = 0;
      let b = 0;
      for (const col of slice) {
        if (col === 'RED') r++;
        else if (col === 'BLACK') b++;
      }
      const totalRb = r + b;
      const redShare = totalRb > 0 ? r / totalRb : 0.5;
      const blackShare = totalRb > 0 ? b / totalRb : 0.5;

      windowsData[`w${w}`] = {
        redShare: Math.round(redShare * 1000) / 1000,
        blackShare: Math.round(blackShare * 1000) / 1000,
        total: slice.length,
      };

      if (totalRb >= 4) {
        validWindowCount++;
        if (redShare > 0.53) redWinsCount++;
        else if (blackShare > 0.53) blackWinsCount++;
      }
    }
  }

  // Full history
  let fullR = 0;
  let fullB = 0;
  for (const col of colorHistory) {
    if (col === 'RED') fullR++;
    else if (col === 'BLACK') fullB++;
  }
  const fullRb = fullR + fullB;
  const fullRedShare = fullRb > 0 ? fullR / fullRb : 0.5;
  const fullBlackShare = fullRb > 0 ? fullB / fullRb : 0.5;
  windowsData['full'] = {
    redShare: Math.round(fullRedShare * 1000) / 1000,
    blackShare: Math.round(fullBlackShare * 1000) / 1000,
    total: colorHistory.length,
  };
  if (fullRb >= 5) {
    validWindowCount++;
    if (fullRedShare > 0.52) redWinsCount++;
    else if (fullBlackShare > 0.52) blackWinsCount++;
  }

  // Divergence: short (5 or 10) vs long (50 or full)
  const shortRed = windowsData['w5']?.redShare ?? windowsData['w10']?.redShare ?? 0.5;
  const longRed = windowsData['w50']?.redShare ?? windowsData['full']?.redShare ?? 0.5;
  const shortVsLongDivergence = Math.round((shortRed - longRed) * 1000) / 1000;

  // Momentum: movement from w20 to w5
  const w20Red = windowsData['w20']?.redShare ?? 0.5;
  const momentum = Math.round((shortRed - w20Red) * 1000) / 1000;

  // Direction stability: agreement fraction across valid windows
  const dominantCount = Math.max(redWinsCount, blackWinsCount);
  const directionStability = validWindowCount > 0 ? Math.round((dominantCount / validWindowCount) * 1000) / 1000 : 0;

  // Persistence: consistency across consecutive windows
  let consistentSteps = 0;
  const orderedKeys = ['w5', 'w10', 'w20', 'w30', 'w50'].filter((k) => windowsData[k]);
  for (let i = 0; i < orderedKeys.length - 1; i++) {
    const s1 = windowsData[orderedKeys[i]].redShare > 0.5;
    const s2 = windowsData[orderedKeys[i + 1]].redShare > 0.5;
    if (s1 === s2) consistentSteps++;
  }
  const persistence = orderedKeys.length > 1 ? Math.round((consistentSteps / (orderedKeys.length - 1)) * 1000) / 1000 : 0;

  // Preference determination with conservative threshold
  let favoredColor: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  let evidence = 0;

  if (colorHistory.length >= 10) {
    if (redWinsCount >= 3 && redWinsCount > blackWinsCount) {
      favoredColor = 'RED';
      evidence = (redWinsCount / Math.max(1, validWindowCount)) * 0.5 + Math.max(0, shortRed - 0.5);
    } else if (blackWinsCount >= 3 && blackWinsCount > redWinsCount) {
      favoredColor = 'BLACK';
      evidence = -(blackWinsCount / Math.max(1, validWindowCount)) * 0.5 - Math.max(0, (1 - shortRed) - 0.5);
    }
  }

  // Bound evidence to [-1, 1]
  evidence = Math.max(-1, Math.min(1, evidence));

  const redScore = Math.round((50 + evidence * 50) * 10) / 10;
  const blackScore = Math.round((50 - evidence * 50) * 10) / 10;

  return {
    preference: favoredColor,
    windows: windowsData,
    shortVsLongDivergence,
    directionStability,
    momentum,
    persistence,
    favoredColor,
    evidenceContribution: Math.round(evidence * 1000) / 1000,
    redScore,
    blackScore,
  };
}
