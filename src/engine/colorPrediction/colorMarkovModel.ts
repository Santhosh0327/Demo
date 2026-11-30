import {
  ColorMarkovStats,
  FamilyColorOutput,
  RAW_COLOR_REFERENCE,
  RouletteColor,
} from './colorTypes';

const RED_PRIOR = RAW_COLOR_REFERENCE;
const BLACK_PRIOR = RAW_COLOR_REFERENCE;
const ZERO_PRIOR = 1 / 37;

// Minimum sample thresholds to use higher orders
const MIN_SAMPLES_ORDER_3 = 6;
const MIN_SAMPLES_ORDER_2 = 8;
const MIN_SAMPLES_ORDER_1 = 10;

/**
 * Computes Feature Family C: Markov Sequences with Hierarchical Backoff.
 * Evaluates Order-3, Order-2, Order-1 contexts, backing off gracefully
 * when sample support is insufficient.
 */
export function computeColorMarkovModel(
  colorHistory: RouletteColor[]
): {
  familyOutput: FamilyColorOutput;
  stats: ColorMarkovStats;
} {
  const n = colorHistory.length;

  // Extract trailing context strings
  const c1 = n >= 1 ? colorHistory[n - 1] : '';
  const c2 = n >= 2 ? `${colorHistory[n - 2]},${colorHistory[n - 1]}` : '';
  const c3 = n >= 3 ? `${colorHistory[n - 3]},${colorHistory[n - 2]},${colorHistory[n - 1]}` : '';

  // Count transitions for Order-1, Order-2, Order-3 across history
  const order3Counts: Record<string, Record<RouletteColor, number>> = {};
  const order2Counts: Record<string, Record<RouletteColor, number>> = {};
  const order1Counts: Record<string, Record<RouletteColor, number>> = {};

  for (let i = 0; i < n - 1; i++) {
    const nextColor = colorHistory[i + 1];

    // Order 1
    const ctx1 = colorHistory[i];
    if (!order1Counts[ctx1]) {
      order1Counts[ctx1] = { RED: 0, BLACK: 0, ZERO: 0 };
    }
    order1Counts[ctx1][nextColor]++;

    // Order 2
    if (i >= 1) {
      const ctx2 = `${colorHistory[i - 1]},${colorHistory[i]}`;
      if (!order2Counts[ctx2]) {
        order2Counts[ctx2] = { RED: 0, BLACK: 0, ZERO: 0 };
      }
      order2Counts[ctx2][nextColor]++;
    }

    // Order 3
    if (i >= 2) {
      const ctx3 = `${colorHistory[i - 2]},${colorHistory[i - 1]},${colorHistory[i]}`;
      if (!order3Counts[ctx3]) {
        order3Counts[ctx3] = { RED: 0, BLACK: 0, ZERO: 0 };
      }
      order3Counts[ctx3][nextColor]++;
    }
  }

  let orderUsed: 1 | 2 | 3 | 0 = 0;
  let backoffLevel = 3; // 0=Order3, 1=Order2, 2=Order1, 3=Prior
  let contextStr = 'GLOBAL_PRIOR';
  let sampleSize = 0;
  let counts: Record<RouletteColor, number> = { RED: 0, BLACK: 0, ZERO: 0 };
  let smoothingM = 10;

  if (c3 && order3Counts[c3]) {
    const total3 = order3Counts[c3].RED + order3Counts[c3].BLACK + order3Counts[c3].ZERO;
    if (total3 >= MIN_SAMPLES_ORDER_3) {
      orderUsed = 3;
      backoffLevel = 0;
      contextStr = c3;
      sampleSize = total3;
      counts = order3Counts[c3];
      smoothingM = 5;
    }
  }

  if (orderUsed === 0 && c2 && order2Counts[c2]) {
    const total2 = order2Counts[c2].RED + order2Counts[c2].BLACK + order2Counts[c2].ZERO;
    if (total2 >= MIN_SAMPLES_ORDER_2) {
      orderUsed = 2;
      backoffLevel = 1;
      contextStr = c2;
      sampleSize = total2;
      counts = order2Counts[c2];
      smoothingM = 6;
    }
  }

  if (orderUsed === 0 && c1 && order1Counts[c1]) {
    const total1 = order1Counts[c1].RED + order1Counts[c1].BLACK + order1Counts[c1].ZERO;
    if (total1 >= MIN_SAMPLES_ORDER_1) {
      orderUsed = 1;
      backoffLevel = 2;
      contextStr = c1;
      sampleSize = total1;
      counts = order1Counts[c1];
      smoothingM = 8;
    }
  }

  // Calculate smoothed probabilities
  const smoothedRed = (counts.RED + smoothingM * RED_PRIOR) / (sampleSize + smoothingM);
  const smoothedBlack = (counts.BLACK + smoothingM * BLACK_PRIOR) / (sampleSize + smoothingM);
  const smoothedZero = (counts.ZERO + smoothingM * ZERO_PRIOR) / (sampleSize + smoothingM);

  // Reliability scales with order and sample size
  let reliability = 0.1;
  if (orderUsed === 3) {
    reliability = Math.min(1.0, 0.4 + (sampleSize / 20) * 0.6);
  } else if (orderUsed === 2) {
    reliability = Math.min(0.8, 0.3 + (sampleSize / 25) * 0.5);
  } else if (orderUsed === 1) {
    reliability = Math.min(0.6, 0.2 + (sampleSize / 30) * 0.4);
  }

  const redScore = Math.max(
    0,
    Math.min(100, Math.round(50 + (smoothedRed - RED_PRIOR) * 100 * reliability))
  );
  const blackScore = Math.max(
    0,
    Math.min(100, Math.round(50 + (smoothedBlack - BLACK_PRIOR) * 100 * reliability))
  );

  let preference: 'RED' | 'BLACK' | 'NEUTRAL' = 'NEUTRAL';
  if (redScore > blackScore + 2) preference = 'RED';
  else if (blackScore > redScore + 2) preference = 'BLACK';

  const evidenceStrength = Math.abs(smoothedRed - smoothedBlack) * 2;
  const uncertainty = 1.0 - Math.min(1.0, evidenceStrength * reliability);

  const stats: ColorMarkovStats = {
    context: contextStr,
    orderUsed,
    sampleSize,
    backoffLevel,
    reliability,
    smoothedProbability: {
      RED: smoothedRed,
      BLACK: smoothedBlack,
      ZERO: smoothedZero,
    },
  };

  const familyOutput: FamilyColorOutput = {
    familyId: 'familyC_markov',
    familyName: 'Markov Hierarchical Backoff',
    preference,
    redScore,
    blackScore,
    evidenceStrength: Math.min(1.0, evidenceStrength),
    sampleSize,
    reliability,
    uncertainty,
    diagnostics: {
      context: contextStr,
      orderUsed,
      backoffLevel,
      sampleSize,
      smoothedRed,
      smoothedBlack,
    },
  };

  return { familyOutput, stats };
}
