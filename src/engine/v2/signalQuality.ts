import { PocketRankScore } from '../../types/roulette';
import { RegimeDiagnostics, SignalQualityLabelV2, SignalQualityV2 } from './v2Types';

/**
 * Computes PRE-SPIN signal quality metrics without using any actual outcome information.
 */
export function computeSignalQualityV2(
  fullRanking: PocketRankScore[],
  familyAgreement: number,
  sampleReliability: number,
  windowAgreement: number,
  regime: RegimeDiagnostics,
  activeFamiliesCount: number
): SignalQualityV2 {
  if (!fullRanking || fullRanking.length === 0) {
    return {
      score: 0,
      label: 'NO_SIGNAL',
      familyAgreement: 0,
      rankingSeparation: 0,
      top18CutoffMargin: 0,
      entropy: 1.0,
      regimeStability: 0,
      sampleReliability: 0,
      windowAgreement: 0,
      rankingStability: 0,
    };
  }

  const rank1Score = fullRanking[0]?.totalScore || 0;
  const rank18Score = fullRanking.find((r) => r.rank === 18)?.totalScore || 0;
  const rank19Score = fullRanking.find((r) => r.rank === 19)?.totalScore || 0;
  const rank37Score = fullRanking[fullRanking.length - 1]?.totalScore || 0;

  const rankingSeparation = Math.round((rank1Score - rank18Score) * 100) / 100;
  const top18CutoffMargin =
    rank18Score > 0 ? Math.round(((rank18Score - rank19Score) / rank18Score) * 1000) / 1000 : 0;

  const totalRange = rank1Score - rank37Score || 1;
  const entropyVal = Math.max(0, Math.round((1 - (rank1Score - rank18Score) / totalRange) * 100) / 100);
  const regimeStability = Math.round((1 - regime.strength) * 100) / 100;

  // Composite Signal Quality Score (0..100)
  const normSep = Math.min(1.0, rankingSeparation / 10.0);
  const normCutoff = Math.min(1.0, top18CutoffMargin * 5.0);

  const compositeScore =
    0.25 * familyAgreement +
    0.20 * normSep +
    0.15 * normCutoff +
    0.15 * regimeStability +
    0.15 * sampleReliability +
    0.10 * windowAgreement;

  const score = Math.round(compositeScore * 100);

  // Determine Label
  let label: SignalQualityLabelV2 = 'WEAK';

  // Abstention triggers
  if (
    sampleReliability < 0.2 ||
    activeFamiliesCount < 2 ||
    regime.state === 'LOW_INFORMATION' ||
    score < 25
  ) {
    label = 'NO_SIGNAL';
  } else if (score >= 70 && top18CutoffMargin > 0.05) {
    label = 'STRONG';
  } else if (score >= 45) {
    label = 'MEDIUM';
  } else {
    label = 'WEAK';
  }

  return {
    score,
    label,
    familyAgreement: Math.round(familyAgreement * 100) / 100,
    rankingSeparation,
    top18CutoffMargin,
    entropy: entropyVal,
    regimeStability,
    sampleReliability: Math.round(sampleReliability * 100) / 100,
    windowAgreement: Math.round(windowAgreement * 100) / 100,
    rankingStability: 0.8,
  };
}
