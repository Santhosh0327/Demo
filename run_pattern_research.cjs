const fs = require('fs');

// Load all 1,555 P3 evaluations and extract the chronological sequence of pockets and colors
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Evals = d.tables.colorP3Evaluations || [];
const sortedEvals = [...p3Evals].sort((a,b) => a.settledAt - b.settledAt);

const wheelEuropean = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];

const redPockets = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const blackPockets = new Set([2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35]);

function getCol(p) {
  const num = parseInt(p, 10);
  if (num === 0 || p === '0' || p === '00') return 'ZERO';
  if (redPockets.has(num)) return 'RED';
  if (blackPockets.has(num)) return 'BLACK';
  return 'ZERO';
}

const pockets = sortedEvals.map(e => parseInt(e.actualPocket, 10));
const colors = sortedEvals.map(e => e.actualColor);
const N = pockets.length;

console.log(`Analyzing N = ${N} chronological spins...`);

// ==========================================
// A. COLOR SEQUENCE ANALYSIS
// ==========================================

// 1. Transition Matrix (1st order Markov)
const trans = {
  RED: { RED: 0, BLACK: 0, ZERO: 0, total: 0 },
  BLACK: { RED: 0, BLACK: 0, ZERO: 0, total: 0 },
  ZERO: { RED: 0, BLACK: 0, ZERO: 0, total: 0 },
};

for (let i = 0; i < N - 1; i++) {
  const c1 = colors[i];
  const c2 = colors[i+1];
  if (trans[c1]) {
    trans[c1][c2] = (trans[c1][c2] || 0) + 1;
    trans[c1].total++;
  }
}

// 2. Streaks and Alternations
let currentStreak = 1;
let currentStreakCol = colors[0];
const streakDist = { RED: {}, BLACK: {} };
let maxStreak = { RED: 0, BLACK: 0 };

for (let i = 1; i < N; i++) {
  if (colors[i] === colors[i-1] && (colors[i] === 'RED' || colors[i] === 'BLACK')) {
    currentStreak++;
  } else {
    if (currentStreakCol === 'RED' || currentStreakCol === 'BLACK') {
      streakDist[currentStreakCol][currentStreak] = (streakDist[currentStreakCol][currentStreak] || 0) + 1;
      if (currentStreak > maxStreak[currentStreakCol]) maxStreak[currentStreakCol] = currentStreak;
    }
    currentStreak = 1;
    currentStreakCol = colors[i];
  }
}

// 3. Alternation sequences (e.g. R-B-R-B)
let currentAlt = 1;
const altDist = {};
let maxAlt = 0;
for (let i = 1; i < N; i++) {
  if ((colors[i] === 'RED' && colors[i-1] === 'BLACK') || (colors[i] === 'BLACK' && colors[i-1] === 'RED')) {
    currentAlt++;
  } else {
    altDist[currentAlt] = (altDist[currentAlt] || 0) + 1;
    if (currentAlt > maxAlt) maxAlt = currentAlt;
    currentAlt = 1;
  }
}

// 4. 2-color and 3-color motifs
const motif2 = {};
const motif3 = {};
for (let i = 0; i < N - 2; i++) {
  const m2 = `${colors[i]}-${colors[i+1]}`;
  const m3 = `${colors[i]}-${colors[i+1]}-${colors[i+2]}`;
  motif2[m2] = (motif2[m2] || 0) + 1;
  motif3[m3] = (motif3[m3] || 0) + 1;
}

// 5. Higher-Order Markov (2nd order: c[i-1],c[i] -> c[i+1])
const markov2 = {};
for (let i = 0; i < N - 2; i++) {
  const ctx = `${colors[i]}-${colors[i+1]}`;
  const next = colors[i+2];
  if (!markov2[ctx]) markov2[ctx] = { RED: 0, BLACK: 0, ZERO: 0, total: 0 };
  markov2[ctx][next]++;
  markov2[ctx].total++;
}

// 6. Conditional after GREEN
const afterGreen = { RED: 0, BLACK: 0, ZERO: 0, total: 0 };
for (let i = 0; i < N - 1; i++) {
  if (colors[i] === 'ZERO') {
    afterGreen[colors[i+1]]++;
    afterGreen.total++;
  }
}

// 7. Monte Carlo Simulation comparison (10,000 runs of length N)
console.log('Running Monte Carlo simulation under H0 (independent fair wheel)...');
const mcSimRuns = 5000;
let mcMaxRedStreakSum = 0;
let mcMaxBlackStreakSum = 0;
let mcMaxAltSum = 0;

for (let sim = 0; sim < mcSimRuns; sim++) {
  let curStr = 1;
  let curCol = Math.random() < 18/37 ? 'RED' : (Math.random() < 36/37 ? 'BLACK' : 'ZERO');
  let simMaxRed = 0, simMaxBlack = 0, simMaxAlt = 0;
  let curAlt = 1;

  for (let step = 1; step < N; step++) {
    const rnd = Math.random();
    const nextCol = rnd < (18/37) ? 'RED' : (rnd < (36/37) ? 'BLACK' : 'ZERO');
    if (nextCol === curCol && (nextCol === 'RED' || nextCol === 'BLACK')) {
      curStr++;
    } else {
      if (curCol === 'RED' && curStr > simMaxRed) simMaxRed = curStr;
      if (curCol === 'BLACK' && curStr > simMaxBlack) simMaxBlack = curStr;
      curStr = 1;
      curCol = nextCol;
    }

    if ((nextCol === 'RED' && curCol === 'BLACK') || (nextCol === 'BLACK' && curCol === 'RED')) {
      curAlt++;
    } else {
      if (curAlt > simMaxAlt) simMaxAlt = curAlt;
      curAlt = 1;
    }
  }
  mcMaxRedStreakSum += simMaxRed;
  mcMaxBlackStreakSum += simMaxBlack;
  mcMaxAltSum += simMaxAlt;
}

const expectedMaxRedStreak = (mcMaxRedStreakSum / mcSimRuns).toFixed(2);
const expectedMaxBlackStreak = (mcMaxBlackStreakSum / mcSimRuns).toFixed(2);
const expectedMaxAlt = (mcMaxAltSum / mcSimRuns).toFixed(2);

// ==========================================
// B. ADVANCED STATISTICAL TESTS
// ==========================================

// 1. Wald-Wolfowitz Runs Test on Binary Red/Black (zeros omitted)
const binaryColors = colors.filter(c => c === 'RED' || c === 'BLACK');
const nRed = binaryColors.filter(c => c === 'RED').length;
const nBlack = binaryColors.filter(c => c === 'BLACK').length;
const nTotal = binaryColors.length;

let runsCount = 1;
for (let i = 1; i < nTotal; i++) {
  if (binaryColors[i] !== binaryColors[i-1]) runsCount++;
}

const expectedRuns = 1 + (2 * nRed * nBlack) / nTotal;
const varianceRuns = (2 * nRed * nBlack * (2 * nRed * nBlack - nTotal)) / (Math.pow(nTotal, 2) * (nTotal - 1));
const stdDevRuns = Math.sqrt(varianceRuns);
const zRuns = (runsCount - expectedRuns) / stdDevRuns;
// Two-sided p-value from normal approximation
function normalCdf(z) {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}
function erf(x) {
  // Abramowitz and Stegun approximation
  const a1 =  0.254829592, a2 = -0.284496736, a3 =  1.421413741;
  const a4 = -1.453152027, a5 =  1.061405429, p  =  0.3275911;
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
}
const pValRuns = 2 * (1 - normalCdf(Math.abs(zRuns)));

// 2. Autocorrelation Function (ACF) up to lag 20
// Map RED -> +1, BLACK -> -1
const binaryValues = binaryColors.map(c => c === 'RED' ? 1 : -1);
const meanVal = binaryValues.reduce((a, b) => a + b, 0) / binaryValues.length;
const varVal = binaryValues.reduce((acc, v) => acc + Math.pow(v - meanVal, 2), 0) / binaryValues.length;

const acfLags = {};
const ljungBoxStat = {};
let cumulativeQ = 0;

for (let lag = 1; lag <= 20; lag++) {
  let cov = 0;
  for (let i = 0; i < binaryValues.length - lag; i++) {
    cov += (binaryValues[i] - meanVal) * (binaryValues[i + lag] - meanVal);
  }
  const r_k = cov / ((binaryValues.length - lag) * varVal);
  acfLags[lag] = Number(r_k.toFixed(4));

  cumulativeQ += (r_k * r_k) / (binaryValues.length - lag);
  ljungBoxStat[lag] = Number((binaryValues.length * (binaryValues.length + 2) * cumulativeQ).toFixed(4));
}

// 3. Chi-Square Goodness-of-Fit on 37 Pockets
const pocketFreq = {};
for (let i = 0; i <= 36; i++) pocketFreq[i] = 0;
pockets.forEach(p => {
  if (p >= 0 && p <= 36) pocketFreq[p]++;
});

const expectedPerPocket = N / 37;
let chiSquarePocket = 0;
for (let i = 0; i <= 36; i++) {
  const obs = pocketFreq[i];
  chiSquarePocket += Math.pow(obs - expectedPerPocket, 2) / expectedPerPocket;
}
// Degrees of freedom = 36. Chi-square critical at 0.05 is ~50.998.

// 4. Dozens & Columns
const dozens = { D1: 0, D2: 0, D3: 0, ZERO: 0 };
const columns = { C1: 0, C2: 0, C3: 0, ZERO: 0 };
pockets.forEach(p => {
  if (p === 0) {
    dozens.ZERO++;
    columns.ZERO++;
  } else {
    if (p <= 12) dozens.D1++;
    else if (p <= 24) dozens.D2++;
    else dozens.D3++;

    if (p % 3 === 1) columns.C1++;
    else if (p % 3 === 2) columns.C2++;
    else columns.C3++;
  }
});

// 5. Wheel Sectors (European physical wheel)
// Voisins: 22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25 (17 pockets)
// Tiers: 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33 (12 pockets)
// Orphelins: 1, 20, 14, 31, 9, 17, 34, 6 (8 pockets)
const voisinsSet = new Set([22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25]);
const tiersSet = new Set([27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33]);
const orphelinsSet = new Set([1, 20, 14, 31, 9, 17, 34, 6]);

const sectors = { voisins: 0, tiers: 0, orphelins: 0 };
pockets.forEach(p => {
  if (voisinsSet.has(p)) sectors.voisins++;
  else if (tiersSet.has(p)) sectors.tiers++;
  else if (orphelinsSet.has(p)) sectors.orphelins++;
});

// 6. Rolling metrics correlation with next outcome (Information Test)
// Test if rolling 10-spin Red ratio, rolling 20-spin Red ratio, rolling entropy predicts next color
let corW10Sum = 0, corW20Sum = 0, corW50Sum = 0, validRows = 0;
const rollingRecords = [];

for (let i = 50; i < N - 1; i++) {
  const slice10 = colors.slice(i - 10, i);
  const slice20 = colors.slice(i - 20, i);
  const slice50 = colors.slice(i - 50, i);

  const r10 = slice10.filter(c => c === 'RED').length / 10;
  const r20 = slice20.filter(c => c === 'RED').length / 20;
  const r50 = slice50.filter(c => c === 'RED').length / 50;

  const nextColor = colors[i];
  if (nextColor === 'RED' || nextColor === 'BLACK') {
    const nextY = nextColor === 'RED' ? 1 : 0;
    rollingRecords.push({ r10, r20, r50, nextY });
  }
}

// Compute Pearson correlation of rolling features with next color (0 or 1)
function pearsonCorrelation(records, featKey) {
  const n = records.length;
  const sumX = records.reduce((a, r) => a + r[featKey], 0);
  const sumY = records.reduce((a, r) => a + r.nextY, 0);
  const sumXY = records.reduce((a, r) => a + r[featKey] * r.nextY, 0);
  const sumX2 = records.reduce((a, r) => a + Math.pow(r[featKey], 2), 0);
  const sumY2 = records.reduce((a, r) => a + Math.pow(r.nextY, 2), 0);

  const denom = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

const corrR10 = pearsonCorrelation(rollingRecords, 'r10');
const corrR20 = pearsonCorrelation(rollingRecords, 'r20');
const corrR50 = pearsonCorrelation(rollingRecords, 'r50');

const results = {
  sampleSize: N,
  colors: {
    RED: nRed,
    BLACK: nBlack,
    ZERO: N - nRed - nBlack,
    redPct: ((nRed / N) * 100).toFixed(2) + '%',
    blackPct: ((nBlack / N) * 100).toFixed(2) + '%',
    zeroPct: (((N - nRed - nBlack) / N) * 100).toFixed(2) + '%'
  },
  transitions: {
    afterRed: {
      toRed: trans.RED.RED,
      toBlack: trans.RED.BLACK,
      toZero: trans.RED.ZERO,
      pRed: (trans.RED.RED / trans.RED.total).toFixed(4),
      pBlack: (trans.RED.BLACK / trans.RED.total).toFixed(4)
    },
    afterBlack: {
      toRed: trans.BLACK.RED,
      toBlack: trans.BLACK.BLACK,
      toZero: trans.BLACK.ZERO,
      pRed: (trans.BLACK.RED / trans.BLACK.total).toFixed(4),
      pBlack: (trans.BLACK.BLACK / trans.BLACK.total).toFixed(4)
    },
    afterGreen: {
      toRed: afterGreen.RED,
      toBlack: afterGreen.BLACK,
      toZero: afterGreen.ZERO,
      pRed: afterGreen.total > 0 ? (afterGreen.RED / afterGreen.total).toFixed(4) : 0,
      pBlack: afterGreen.total > 0 ? (afterGreen.BLACK / afterGreen.total).toFixed(4) : 0
    }
  },
  streaks: {
    observedMaxRed: maxStreak.RED,
    observedMaxBlack: maxStreak.BLACK,
    simulatedExpectedMaxRed: expectedMaxRedStreak,
    simulatedExpectedMaxBlack: expectedMaxBlackStreak,
    observedMaxAlternation: maxAlt,
    simulatedExpectedMaxAlternation: expectedMaxAlt
  },
  runsTest: {
    totalBinary: nTotal,
    observedRuns: runsCount,
    expectedRuns: Number(expectedRuns.toFixed(2)),
    stdDevRuns: Number(stdDevRuns.toFixed(2)),
    zScore: Number(zRuns.toFixed(4)),
    pValue: Number(pValRuns.toFixed(4)),
    verdict: pValRuns > 0.05 ? 'CONSISTENT_WITH_RANDOM' : 'REJECT_RANDOMNESS'
  },
  autocorrelation: {
    lags: acfLags,
    ljungBoxLag10: ljungBoxStat[10],
    ljungBoxLag20: ljungBoxStat[20]
  },
  chiSquarePocket: {
    stat: Number(chiSquarePocket.toFixed(4)),
    df: 36,
    critical05: 50.998,
    verdict: chiSquarePocket < 50.998 ? 'UNIFORM_RANDOM' : 'NON_UNIFORM'
  },
  dozens: {
    D1: dozens.D1,
    D2: dozens.D2,
    D3: dozens.D3,
    ZERO: dozens.ZERO,
    pcts: {
      D1: ((dozens.D1 / N) * 100).toFixed(2) + '%',
      D2: ((dozens.D2 / N) * 100).toFixed(2) + '%',
      D3: ((dozens.D3 / N) * 100).toFixed(2) + '%'
    }
  },
  sectors: {
    voisins: sectors.voisins,
    tiers: sectors.tiers,
    orphelins: sectors.orphelins,
    pcts: {
      voisins: ((sectors.voisins / N) * 100).toFixed(2) + '% (exp: 45.9%)',
      tiers: ((sectors.tiers / N) * 100).toFixed(2) + '% (exp: 32.4%)',
      orphelins: ((sectors.orphelins / N) * 100).toFixed(2) + '% (exp: 21.6%)'
    }
  },
  rollingPredictiveCorrelation: {
    corrR10: Number(corrR10.toFixed(4)),
    corrR20: Number(corrR20.toFixed(4)),
    corrR50: Number(corrR50.toFixed(4))
  }
};

fs.writeFileSync('statistical_pattern_research_results.json', JSON.stringify(results, null, 2));
console.log('Saved statistical_pattern_research_results.json');
console.log(JSON.stringify(results, null, 2));
