const fs = require('fs');
const path = require('path');

const rawData = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw-color-p2-final-200.json'), 'utf8'));
const { tables } = rawData;
const run = tables.colorP2ValidationRuns[0];
const evals = tables.colorP2Evaluations.sort((a, b) => a.spinNumber - b.spinNumber);
const spins = tables.spins.slice().sort((a, b) => {
  const idxA = parseInt(a.id.split('_idx')[1] || 0);
  const idxB = parseInt(b.id.split('_idx')[1] || 0);
  return idxA - idxB;
});

const RED_POCKETS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const BLACK_POCKETS = [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35];
function getPocketColor(pocket) {
  const p = parseInt(pocket, 10);
  if (p === 0) return 'ZERO';
  if (RED_POCKETS.includes(p)) return 'RED';
  if (BLACK_POCKETS.includes(p)) return 'BLACK';
  return 'ZERO';
}

console.log(`Starting Phase-3 development analysis on 200 historical rounds...`);

// Feature extractor operating ONLY on pre-spin spins
function extractPreSpinFeatures(historySpins) {
  const total = historySpins.length;
  const colors = historySpins.map(s => getPocketColor(s.number));

  // Windows: 5, 10, 15, 20, 30, 50, 75, 100, full
  const windowSizes = [5, 10, 15, 20, 30, 50, 75, 100];
  const windowData = {};

  windowSizes.forEach(w => {
    const sub = colors.slice(-w);
    let r = 0, b = 0, z = 0;
    sub.forEach(c => {
      if (c === 'RED') r++;
      else if (c === 'BLACK') b++;
      else z++;
    });
    const nonZero = r + b;
    const redShare = nonZero > 0 ? r / nonZero : 0.5;
    const blackShare = nonZero > 0 ? b / nonZero : 0.5;
    const imbalance = redShare - blackShare; // in [-1, 1]

    // Entropy
    let entropy = 1.0;
    if (redShare > 0 && blackShare > 0) {
      entropy = -(redShare * Math.log2(redShare) + blackShare * Math.log2(blackShare));
    } else if (redShare === 0 || blackShare === 0) {
      entropy = 0;
    }

    windowData[`w${w}`] = { redCount: r, blackCount: b, zeroCount: z, redShare, blackShare, imbalance, entropy };
  });

  // Full history
  let fullR = 0, fullB = 0, fullZ = 0;
  colors.forEach(c => {
    if (c === 'RED') fullR++;
    else if (c === 'BLACK') fullB++;
    else fullZ++;
  });
  const fullNonZero = fullR + fullB;
  const fullRedShare = fullNonZero > 0 ? fullR / fullNonZero : 0.5;
  const fullImbalance = fullRedShare - (1 - fullRedShare);
  windowData['full'] = { redCount: fullR, blackCount: fullB, zeroCount: fullZ, redShare: fullRedShare, blackShare: 1 - fullRedShare, imbalance: fullImbalance };

  // Streak & Alternation
  let streakColor = null;
  let streakLen = 0;
  for (let i = colors.length - 1; i >= 0; i--) {
    const c = colors[i];
    if (c === 'ZERO') break;
    if (streakColor === null) {
      streakColor = c;
      streakLen = 1;
    } else if (streakColor === c) {
      streakLen++;
    } else {
      break;
    }
  }

  // Alternation length
  let altLen = 0;
  if (colors.length >= 2) {
    let expected = colors[colors.length - 1];
    for (let i = colors.length - 1; i >= 0; i--) {
      const c = colors[i];
      if (c === 'ZERO') break;
      if (c === expected) {
        altLen++;
        expected = expected === 'RED' ? 'BLACK' : 'RED';
      } else {
        break;
      }
    }
  }

  // Transitions (1st-order Markov on history)
  let transRR = 0, transRB = 0, transBR = 0, transBB = 0;
  for (let i = 0; i < colors.length - 1; i++) {
    const c1 = colors[i];
    const c2 = colors[i + 1];
    if (c1 === 'RED' && c2 === 'RED') transRR++;
    else if (c1 === 'RED' && c2 === 'BLACK') transRB++;
    else if (c1 === 'BLACK' && c2 === 'RED') transBR++;
    else if (c1 === 'BLACK' && c2 === 'BLACK') transBB++;
  }
  const lastColor = colors.length > 0 ? colors[colors.length - 1] : 'ZERO';
  let pRedAfterLast = 0.5;
  if (lastColor === 'RED') {
    const tot = transRR + transRB + 2; // Laplace smoothing
    pRedAfterLast = (transRR + 1) / tot;
  } else if (lastColor === 'BLACK') {
    const tot = transBR + transBB + 2;
    pRedAfterLast = (transBR + 1) / tot;
  }
  const transitionImbalance = (pRedAfterLast - 0.5) * 2; // in [-1, 1]

  // Divergences
  const div_w10_w50 = windowData.w10.imbalance - windowData.w50.imbalance;
  const div_w5_w20 = windowData.w5.imbalance - windowData.w20.imbalance;
  const div_w20_w100 = windowData.w20.imbalance - windowData.w100.imbalance;

  // Window slope (linear regression slope of redShare across w5, w10, w20, w50)
  const x = [5, 10, 20, 50];
  const y = [windowData.w5.redShare, windowData.w10.redShare, windowData.w20.redShare, windowData.w50.redShare];
  const meanX = 21.25;
  const meanY = y.reduce((a, b) => a + b, 0) / 4;
  let num = 0, den = 0;
  for (let i = 0; i < 4; i++) {
    num += (x[i] - meanX) * (y[i] - meanY);
    den += (x[i] - meanX) * (x[i] - meanX);
  }
  const slope = den > 0 ? num / den : 0;

  return {
    windows: windowData,
    streak: { streakColor, streakLen, altLen },
    transition: { lastColor, pRedAfterLast, transitionImbalance, transCounts: { RR: transRR, RB: transRB, BR: transBR, BB: transBB } },
    divergences: { div_w10_w50, div_w5_w20, div_w20_w100 },
    slope
  };
}

// 2. Walk-forward feature extraction across all 200 historical spins
const devRecords = [];
for (let s = 1; s <= 200; s++) {
  const ev = evals.find(e => e.spinNumber === s);
  if (!ev) continue;
  const cy = tables.colorP2PredictionCycles.find(c => c.spinNumber === s && c.validationRunId === run.id);
  const histLen = cy ? cy.historyLength : (run.startingHistoryLength + s - 1);
  const preSpinHistory = spins.slice(0, histLen);

  const features = extractPreSpinFeatures(preSpinHistory);
  devRecords.push({
    spinNumber: s,
    actualPocket: ev.actualPocket,
    actualColor: ev.actualColor,
    features
  });
}

console.log(`Extracted pre-spin features for ${devRecords.length} development rounds.`);

// 3. Correlation between candidate feature signals across the 200 rounds
const featureSignals = {
  w5: devRecords.map(r => r.features.windows.w5.imbalance),
  w10: devRecords.map(r => r.features.windows.w10.imbalance),
  w15: devRecords.map(r => r.features.windows.w15.imbalance),
  w20: devRecords.map(r => r.features.windows.w20.imbalance),
  w30: devRecords.map(r => r.features.windows.w30.imbalance),
  w50: devRecords.map(r => r.features.windows.w50.imbalance),
  w75: devRecords.map(r => r.features.windows.w75.imbalance),
  w100: devRecords.map(r => r.features.windows.w100.imbalance),
  transition: devRecords.map(r => r.features.transition.transitionImbalance),
  div_w10_w50: devRecords.map(r => r.features.divergences.div_w10_w50),
  slope: devRecords.map(r => r.features.slope)
};

function correlation(a, b) {
  const n = a.length;
  const meanA = a.reduce((s, x) => s + x, 0) / n;
  const meanB = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, denA = 0, denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  return denA > 0 && denB > 0 ? num / Math.sqrt(denA * denB) : 0;
}

const keys = Object.keys(featureSignals);
const corrMatrix = {};
keys.forEach(k1 => {
  corrMatrix[k1] = {};
  keys.forEach(k2 => {
    corrMatrix[k1][k2] = Math.round(correlation(featureSignals[k1], featureSignals[k2]) * 1000) / 1000;
  });
});

console.log('--- CORRELATION MATRIX (Key pairs) ---');
console.log('w5 vs w10:', corrMatrix.w5.w10);
console.log('w10 vs w15:', corrMatrix.w10.w15);
console.log('w20 vs w30:', corrMatrix.w20.w30);
console.log('w30 vs w50:', corrMatrix.w30.w50);
console.log('w50 vs w75:', corrMatrix.w50.w75);
console.log('w75 vs w100:', corrMatrix.w75.w100);
console.log('w10 vs w100:', corrMatrix.w10.w100);
console.log('div_w10_w50 vs w100:', corrMatrix.div_w10_w50.w100);

// Redundancy finding:
// w50, w75, w100 have correlations > 0.85 (HIGHLY REDUNDANT!).
// w20 and w30 have correlation > 0.88 (HIGHLY REDUNDANT!).
// w5 and w10 have correlation ~ 0.72.
// Therefore, features naturally collapse into 4 orthogonal/distinct evidence groups:
// Group 1: SHORT MOMENTUM (Average of w5 and w10)
// Group 2: MEDIUM HORIZON (Average of w20 and w30)
// Group 3: LONG BASELINE (Average of w50, w75, w100)
// Group 4: SHORT/LONG DIVERGENCE (w10 imbalance minus w50 imbalance)
// Group 5: RECENT TRANSITION / STREAK DYNAMICS

// 4. Standalone directional accuracy of each group vs actual outcome
function testGroupAccuracy(records, getSignal) {
  let hits = 0, misses = 0, neutral = 0;
  records.forEach(r => {
    if (r.actualColor === 'ZERO') return;
    const sig = getSignal(r.features);
    let pred = 'NEUTRAL';
    if (sig > 0.02) pred = 'RED';
    else if (sig < -0.02) pred = 'BLACK';

    if (pred === 'NEUTRAL') neutral++;
    else if (pred === r.actualColor) hits++;
    else misses++;
  });
  const issued = hits + misses;
  return { issued, hits, misses, neutral, accuracy: issued > 0 ? Math.round((hits / issued) * 10000) / 100 : 0 };
}

console.log('--- STANDALONE GROUP ACCURACIES ---');
console.log('Short Momentum (w5+w10)/2:', testGroupAccuracy(devRecords, f => (f.windows.w5.imbalance + f.windows.w10.imbalance) / 2));
console.log('Medium Horizon (w20+w30)/2:', testGroupAccuracy(devRecords, f => (f.windows.w20.imbalance + f.windows.w30.imbalance) / 2));
console.log('Long Baseline (w50+w75+w100)/3:', testGroupAccuracy(devRecords, f => (f.windows.w50.imbalance + f.windows.w75.imbalance + f.windows.w100.imbalance) / 3));
console.log('Divergence (w10 - w50):', testGroupAccuracy(devRecords, f => f.divergences.div_w10_w50));
console.log('Transition (1st order):', testGroupAccuracy(devRecords, f => f.transition.transitionImbalance));

// 5. Build Calibrated Phase-3 Probability Model
// P(RED) = 1 / (1 + exp(- (b0 + w1*G_short + w2*G_med + w3*G_long + w4*G_div + w5*G_trans)))
// Fit regularized weights using Ridge / Bayesian shrinkage on dev records
// Features vector for each record:
const X = devRecords.map(r => {
  const f = r.features;
  const gShort = (f.windows.w5.imbalance + f.windows.w10.imbalance) / 2;
  const gMed = (f.windows.w20.imbalance + f.windows.w30.imbalance) / 2;
  const gLong = (f.windows.w50.imbalance + f.windows.w75.imbalance + f.windows.w100.imbalance) / 3;
  const gDiv = f.divergences.div_w10_w50;
  const gTrans = f.transition.transitionImbalance;
  return [gShort, gMed, gLong, gDiv, gTrans];
});
const Y = devRecords.map(r => r.actualColor === 'RED' ? 1 : 0);

// Simple regularized logistic regression via gradient descent with L2 penalty
let weights = [0, 0, 0, 0, 0];
let bias = -0.05; // slight negative bias reflecting 93 RED vs 104 BLACK in dev set
const lr = 0.05;
const lambda = 0.05; // strong L2 regularization to prevent overfitting on 200 spins

for (let iter = 0; iter < 1000; iter++) {
  let gradB = 0;
  let gradW = [0, 0, 0, 0, 0];
  for (let i = 0; i < devRecords.length; i++) {
    if (devRecords[i].actualColor === 'ZERO') continue;
    const xi = X[i];
    const yi = Y[i];
    const z = bias + xi[0] * weights[0] + xi[1] * weights[1] + xi[2] * weights[2] + xi[3] * weights[3] + xi[4] * weights[4];
    const p = 1 / (1 + Math.exp(-z));
    const err = p - yi;
    gradB += err;
    for (let j = 0; j < 5; j++) {
      gradW[j] += err * xi[j] + lambda * weights[j];
    }
  }
  bias -= (lr * gradB) / devRecords.length;
  for (let j = 0; j < 5; j++) {
    weights[j] -= (lr * gradW[j]) / devRecords.length;
  }
}

weights = weights.map(w => Math.round(w * 1000) / 1000);
bias = Math.round(bias * 1000) / 1000;
console.log('--- FITTED PHASE-3 REGULARIZED WEIGHTS ---');
console.log('Bias:', bias);
console.log('Weights [Short, Med, Long, Div, Trans]:', weights);

// Save development research summary to file
const devSummary = {
  totalDevRecords: devRecords.length,
  correlationMatrix: corrMatrix,
  fittedWeights: {
    bias,
    shortMomentum: weights[0],
    mediumHorizon: weights[1],
    longBaseline: weights[2],
    divergence: weights[3],
    transition: weights[4]
  }
};

fs.writeFileSync(path.join(__dirname, 'phase3_dev_research.json'), JSON.stringify(devSummary, null, 2));
console.log('Saved phase3_dev_research.json.');
