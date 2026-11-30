import { SpinItem } from '../../types/roulette';
import { getPocketColor, Majority50BaselineOutput, PredictedColor } from './colorPhase2Types';

/**
 * Competitor B: 50-Spin Majority Baseline
 * Simple baseline:
 * - Uses ONLY the 50 spins available BEFORE the target spin.
 * - Counts RED and BLACK.
 * - ZERO is ignored for the R/B comparison but preserved in history.
 * - RED > BLACK -> 'RED'
 * - BLACK > RED -> 'BLACK'
 * - RED == BLACK -> 'NO_SIGNAL'
 * - If fewer spins are available, uses all available pre-spin spins (up to 50).
 * - If 0 spins available or no RED/BLACK spins -> 'NO_SIGNAL'.
 */
export function computeMajority50Baseline(
  spins: SpinItem[],
  calculationIdPrefix: string = 'base50'
): Majority50BaselineOutput {
  const windowSpins = spins.slice(-50);
  let redCount = 0;
  let blackCount = 0;
  let zeroCount = 0;

  for (const s of windowSpins) {
    const col = getPocketColor(s.number);
    if (col === 'RED') redCount++;
    else if (col === 'BLACK') blackCount++;
    else if (col === 'ZERO') zeroCount++;
  }

  let prediction: PredictedColor = 'NO_SIGNAL';
  if (redCount > blackCount) {
    prediction = 'RED';
  } else if (blackCount > redCount) {
    prediction = 'BLACK';
  } else {
    prediction = 'NO_SIGNAL';
  }

  const calculationId = `${calculationIdPrefix}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

  return {
    prediction,
    redCount,
    blackCount,
    zeroCount,
    totalConsidered: redCount + blackCount + zeroCount,
    historyAvailable: spins.length,
    calculationId,
  };
}
