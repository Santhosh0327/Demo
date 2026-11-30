import { RouletteColor } from './colorPhase2Types';

export interface MotifFamilyResult {
  preference: 'RED' | 'BLACK' | 'NEUTRAL';
  matchedMotif: string | null;
  supportCount: number;
  smoothedRedProbability: number;
  smoothedBlackProbability: number;
  downweightFactor: number;
  evidenceContribution: number; // -1 (strong black) to +1 (strong red)
  redScore: number; // 0 to 100
  blackScore: number; // 0 to 100
}

/**
 * Feature Family A: R/B Motif Family
 * - Lengths 2 through 6.
 * - ZERO breaks an R/B motif: NEVER join a motif across a ZERO.
 * - Require sufficient historical support (min 3 occurrences).
 * - Bayesian smoothing toward neutral (prior 0.5, alpha=1, beta=1).
 * - Longer motifs do not automatically receive more confidence.
 * - Sparse motifs are downweighted.
 */
export function computeColorPhase2MotifFamily(
  colorHistory: RouletteColor[]
): MotifFamilyResult {
  if (colorHistory.length < 5) {
    return {
      preference: 'NEUTRAL',
      matchedMotif: null,
      supportCount: 0,
      smoothedRedProbability: 0.5,
      smoothedBlackProbability: 0.5,
      downweightFactor: 0,
      evidenceContribution: 0,
      redScore: 50,
      blackScore: 50,
    };
  }

  // Find continuous non-zero segment ending at the latest spin
  let nonZeroSuffixStart = colorHistory.length;
  for (let i = colorHistory.length - 1; i >= 0; i--) {
    if (colorHistory[i] === 'ZERO') {
      nonZeroSuffixStart = i + 1;
      break;
    }
    if (i === 0) {
      nonZeroSuffixStart = 0;
    }
  }

  const continuousTail = colorHistory.slice(nonZeroSuffixStart);
  if (continuousTail.length < 2) {
    return {
      preference: 'NEUTRAL',
      matchedMotif: null,
      supportCount: 0,
      smoothedRedProbability: 0.5,
      smoothedBlackProbability: 0.5,
      downweightFactor: 0,
      evidenceContribution: 0,
      redScore: 50,
      blackScore: 50,
    };
  }

  // Find candidate motifs of length 2 to 6 that don't cross a ZERO
  // We search for matches in historical segments partitioned by ZERO
  const segments: RouletteColor[][] = [];
  let currentSegment: RouletteColor[] = [];
  for (const c of colorHistory) {
    if (c === 'ZERO') {
      if (currentSegment.length > 0) {
        segments.push(currentSegment);
        currentSegment = [];
      }
    } else {
      currentSegment.push(c);
    }
  }
  if (currentSegment.length > 0) {
    segments.push(currentSegment);
  }

  // Test motif lengths 2..6, from 2 up to Math.min(6, continuousTail.length)
  // We prefer motifs with sufficient support, downweighting sparse ones
  const maxL = Math.min(6, continuousTail.length);
  let bestResult: MotifFamilyResult | null = null;
  let bestSupport = 0;

  for (let length = 2; length <= maxL; length++) {
    const targetMotif = continuousTail.slice(continuousTail.length - length);
    const targetPatternStr = targetMotif.join('-');

    let redFollowCount = 0;
    let blackFollowCount = 0;

    // Scan all historical segments (excluding the very tail which has no next outcome yet)
    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const seg = segments[sIdx];
      const isLastSegment = sIdx === segments.length - 1;
      const limit = isLastSegment ? seg.length - length - 1 : seg.length - length;

      for (let i = 0; i <= limit; i++) {
        let match = true;
        for (let m = 0; m < length; m++) {
          if (seg[i + m] !== targetMotif[m]) {
            match = false;
            break;
          }
        }
        if (match) {
          const nextVal = seg[i + length];
          if (nextVal === 'RED') redFollowCount++;
          else if (nextVal === 'BLACK') blackFollowCount++;
        }
      }
    }

    const totalSupport = redFollowCount + blackFollowCount;

    // Require at least 3 historical occurrences
    if (totalSupport >= 3) {
      // Bayesian smoothing toward neutral (Laplace/Beta prior: alpha=1, beta=1)
      const smoothedRed = (redFollowCount + 1) / (totalSupport + 2);
      const smoothedBlack = (blackFollowCount + 1) / (totalSupport + 2);

      // Downweight factor: penalizes low support.
      // Longer motifs must not automatically receive more confidence.
      // Downweight scales smoothly from 0.4 at support=3 to 0.85 at support>=15
      const supportFactor = Math.min(1.0, totalSupport / 15);
      // Penalize longer motifs to prevent overfitting on long, fragile patterns
      const lengthPenalty = 1.0 - (length - 2) * 0.08;
      const downweight = supportFactor * lengthPenalty;

      const diff = smoothedRed - smoothedBlack;
      const evidence = diff * downweight;

      // Track the motif with most reliable support
      if (totalSupport > bestSupport) {
        bestSupport = totalSupport;
        bestResult = {
          preference: evidence > 0.03 ? 'RED' : evidence < -0.03 ? 'BLACK' : 'NEUTRAL',
          matchedMotif: targetPatternStr,
          supportCount: totalSupport,
          smoothedRedProbability: Math.round(smoothedRed * 1000) / 1000,
          smoothedBlackProbability: Math.round(smoothedBlack * 1000) / 1000,
          downweightFactor: Math.round(downweight * 1000) / 1000,
          evidenceContribution: Math.round(evidence * 1000) / 1000,
          redScore: Math.round((50 + evidence * 50) * 10) / 10,
          blackScore: Math.round((50 - evidence * 50) * 10) / 10,
        };
      }
    }
  }

  if (bestResult) {
    return bestResult;
  }

  return {
    preference: 'NEUTRAL',
    matchedMotif: null,
    supportCount: 0,
    smoothedRedProbability: 0.5,
    smoothedBlackProbability: 0.5,
    downweightFactor: 0,
    evidenceContribution: 0,
    redScore: 50,
    blackScore: 50,
  };
}
