import { MLFeatureVector } from './mlTypes';

export const ML_MIN_WARMUP_SPINS = 50;

export const ML_FEATURE_NAMES: (keyof MLFeatureVector)[] = [
  'w5',
  'w10',
  'w20',
  'w30',
  'w50',
  'divergence',
  'trans',
  'markov2',
  'streak',
  'lastIsRed',
];

/**
 * Extracts normalized statistical features strictly from historical observations up to T-1.
 * Guaranteed zero look-ahead: only the provided slice is inspected.
 * 
 * @param history Array of color outcomes up to T-1 ('RED' | 'BLACK' | 'ZERO')
 * @returns MLFeatureVector or null if history < ML_MIN_WARMUP_SPINS
 */
export function extractMLFeatures(history: ('RED' | 'BLACK' | 'ZERO')[]): MLFeatureVector | null {
  const len = history.length;
  if (len < ML_MIN_WARMUP_SPINS) {
    return null;
  }

  // 1. Multi-window color shares (conditional on non-zero outcomes)
  function getShare(w: number): number {
    const slice = history.slice(-w);
    const nonZero = slice.filter((c) => c === 'RED' || c === 'BLACK');
    if (nonZero.length === 0) return 0.5;
    const redCount = nonZero.filter((c) => c === 'RED').length;
    return redCount / nonZero.length;
  }

  const w5 = getShare(5);
  const w10 = getShare(10);
  const w20 = getShare(20);
  const w30 = getShare(30);
  const w50 = getShare(50);

  // 2. 1st-order Markov Transition Model (with Laplace +1 smoothing)
  let rr = 0;
  let rb = 0;
  let br = 0;
  let bb = 0;

  for (let i = 0; i < len - 1; i++) {
    const c1 = history[i];
    const c2 = history[i + 1];
    if (c1 === 'RED' && c2 === 'RED') rr++;
    else if (c1 === 'RED' && c2 === 'BLACK') rb++;
    else if (c1 === 'BLACK' && c2 === 'RED') br++;
    else if (c1 === 'BLACK' && c2 === 'BLACK') bb++;
  }

  const last = history[len - 1];
  let pRedTrans = 0.5;
  if (last === 'RED') {
    pRedTrans = (rr + 1) / (rr + rb + 2);
  } else if (last === 'BLACK') {
    pRedTrans = (br + 1) / (br + bb + 2);
  }

  // 3. 2nd-order Markov Transition Model (with Laplace +1 smoothing)
  let rrr = 0, rrb = 0, brr = 0, brb = 0;
  let rbr = 0, rbb = 0, bbr = 0, bbb = 0;

  for (let i = 0; i < len - 2; i++) {
    const ctx = `${history[i]}-${history[i + 1]}`;
    const next = history[i + 2];
    if (ctx === 'RED-RED' && next === 'RED') rrr++;
    else if (ctx === 'RED-RED' && next === 'BLACK') rrb++;
    else if (ctx === 'BLACK-RED' && next === 'RED') brr++;
    else if (ctx === 'BLACK-RED' && next === 'BLACK') brb++;
    else if (ctx === 'RED-BLACK' && next === 'RED') rbr++;
    else if (ctx === 'RED-BLACK' && next === 'BLACK') rbb++;
    else if (ctx === 'BLACK-BLACK' && next === 'RED') bbr++;
    else if (ctx === 'BLACK-BLACK' && next === 'BLACK') bbb++;
  }

  let pRedMarkov2 = 0.5;
  if (len >= 2) {
    const last2 = `${history[len - 2]}-${history[len - 1]}`;
    if (last2 === 'RED-RED') pRedMarkov2 = (rrr + 1) / (rrr + rrb + 2);
    else if (last2 === 'BLACK-RED') pRedMarkov2 = (brr + 1) / (brr + brb + 2);
    else if (last2 === 'RED-BLACK') pRedMarkov2 = (rbr + 1) / (rbr + rbb + 2);
    else if (last2 === 'BLACK-BLACK') pRedMarkov2 = (bbr + 1) / (bbr + bbb + 2);
  }

  // 4. Consecutive streak dynamics (ZERO breaks consecutive color streak)
  let streakLen = 0;
  if (last === 'RED' || last === 'BLACK') {
    for (let i = len - 1; i >= 0; i--) {
      if (history[i] === last) streakLen++;
      else break;
    }
  }
  const signedStreak = last === 'RED' ? streakLen : last === 'BLACK' ? -streakLen : 0;

  return {
    w5: Number((w5 - 0.5).toFixed(4)),
    w10: Number((w10 - 0.5).toFixed(4)),
    w20: Number((w20 - 0.5).toFixed(4)),
    w30: Number((w30 - 0.5).toFixed(4)),
    w50: Number((w50 - 0.5).toFixed(4)),
    divergence: Number((w10 - w50).toFixed(4)),
    trans: Number((pRedTrans - 0.5).toFixed(4)),
    markov2: Number((pRedMarkov2 - 0.5).toFixed(4)),
    streak: Number((signedStreak / 10).toFixed(4)),
    lastIsRed: last === 'RED' ? 1.0 : last === 'BLACK' ? 0.0 : 0.5,
  };
}
