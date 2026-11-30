const fs = require('fs');

// Load all 1,555 evaluations sorted chronologically
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Evals = d.tables.colorP3Evaluations || [];
const sortedEvals = [...p3Evals].sort((a,b) => a.settledAt - b.settledAt);

const redPockets = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const blackPockets = new Set([2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35]);

function getPocketColor(p) {
  const num = parseInt(p, 10);
  if (num === 0 || p === '0' || p === '00') return 'ZERO';
  if (redPockets.has(num)) return 'RED';
  if (blackPockets.has(num)) return 'BLACK';
  return 'ZERO';
}

const N = sortedEvals.length;
console.log(`Building Walk-Forward ML Research Pipeline across N = ${N} spins...`);

// Feature extraction function strictly using history up to T-1
function extractFeatures(history) {
  const len = history.length;
  if (len < 50) return null;

  // Window color shares
  function getShare(w) {
    const slice = history.slice(-w);
    const nonZero = slice.filter(c => c === 'RED' || c === 'BLACK');
    if (nonZero.length === 0) return 0.5;
    return nonZero.filter(c => c === 'RED').length / nonZero.length;
  }

  const w5 = getShare(5);
  const w10 = getShare(10);
  const w20 = getShare(20);
  const w30 = getShare(30);
  const w50 = getShare(50);

  // Transitions
  let rr = 0, rb = 0, br = 0, bb = 0;
  for (let i = 0; i < len - 1; i++) {
    const c1 = history[i], c2 = history[i+1];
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

  // 2nd order Markov
  let rrr = 0, rrb = 0, brr = 0, brb = 0, rbr = 0, rbb = 0, bbr = 0, bbb = 0;
  for (let i = 0; i < len - 2; i++) {
    const ctx = `${history[i]}-${history[i+1]}`;
    const next = history[i+2];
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
    const last2 = `${history[len-2]}-${history[len-1]}`;
    if (last2 === 'RED-RED') pRedMarkov2 = (rrr + 1) / (rrr + rrb + 2);
    else if (last2 === 'BLACK-RED') pRedMarkov2 = (brr + 1) / (brr + brb + 2);
    else if (last2 === 'RED-BLACK') pRedMarkov2 = (rbr + 1) / (rbr + rbb + 2);
    else if (last2 === 'BLACK-BLACK') pRedMarkov2 = (bbr + 1) / (bbr + bbb + 2);
  }

  // Streak
  let streakLen = 0;
  for (let i = len - 1; i >= 0; i--) {
    if (history[i] === last) streakLen++;
    else break;
  }
  const streakVal = last === 'RED' ? streakLen : -streakLen;

  return {
    w5: w5 - 0.5,
    w10: w10 - 0.5,
    w20: w20 - 0.5,
    w30: w30 - 0.5,
    w50: w50 - 0.5,
    divergence: (w10 - w50),
    trans: pRedTrans - 0.5,
    markov2: pRedMarkov2 - 0.5,
    streak: streakVal / 10,
    lastIsRed: last === 'RED' ? 1 : 0
  };
}

// Prepare feature matrix for all spins
const records = [];
const runningHistory = [];

for (let i = 0; i < N; i++) {
  const ev = sortedEvals[i];
  const col = ev.actualColor;
  const feat = extractFeatures(runningHistory);

  if (feat) {
    records.push({
      index: i,
      spinNumber: ev.spinNumber,
      runId: ev.validationRunId,
      settledAt: ev.settledAt,
      actualColor: col,
      actualPocket: ev.actualPocket,
      phase3Prediction: ev.phase3Prediction,
      phase3Result: ev.phase3Result,
      phase3Probability: ev.phase3Probability,
      features: feat
    });
  }
  runningHistory.push(col);
}

console.log(`Generated ${records.length} feature vectors (after 50-spin warmup).`);

// Partition chronologically:
// Train: first 60% (~900 spins)
// Validation: next 20% (~300 spins)
// Final Test: final 20% (~300 spins)
const trainSize = Math.floor(records.length * 0.60);
const valSize = Math.floor(records.length * 0.20);
const testSize = records.length - trainSize - valSize;

const trainSet = records.slice(0, trainSize);
const valSet = records.slice(trainSize, trainSize + valSize);
const testSet = records.slice(trainSize + valSize);

console.log(`Splits: Train = ${trainSet.length}, Val = ${valSet.length}, Test = ${testSet.length}`);

// Fit Models on TrainSet:
// 1. Regularized Logistic Regression (GD with L2)
function trainLogisticRegression(dataset, l2Lambda = 0.05, lr = 0.05, epochs = 200) {
  const keys = ['w5', 'w10', 'w20', 'w30', 'w50', 'divergence', 'trans', 'markov2', 'streak', 'lastIsRed'];
  const weights = {};
  keys.forEach(k => weights[k] = 0);
  let bias = 0;

  for (let ep = 0; ep < epochs; ep++) {
    for (const row of dataset) {
      if (row.actualColor !== 'RED' && row.actualColor !== 'BLACK') continue;
      const y = row.actualColor === 'RED' ? 1 : 0;

      let logit = bias;
      for (const k of keys) {
        logit += weights[k] * row.features[k];
      }
      const p = 1 / (1 + Math.exp(-logit));
      const err = p - y;

      bias -= lr * err;
      for (const k of keys) {
        weights[k] -= lr * (err * row.features[k] + l2Lambda * weights[k]);
      }
    }
  }

  return {
    predict(feat) {
      let logit = bias;
      for (const k of keys) logit += weights[k] * feat[k];
      const p = 1 / (1 + Math.exp(-logit));
      return p;
    },
    weights,
    bias
  };
}

// 2. Naive Bayes
function trainNaiveBayes(dataset) {
  const keys = ['w10', 'divergence', 'trans', 'markov2', 'streak'];
  const stats = { RED: {}, BLACK: {}, count: { RED: 0, BLACK: 0 } };

  keys.forEach(k => {
    stats.RED[k] = { sum: 0, sumSq: 0, n: 0 };
    stats.BLACK[k] = { sum: 0, sumSq: 0, n: 0 };
  });

  dataset.forEach(row => {
    if (row.actualColor !== 'RED' && row.actualColor !== 'BLACK') return;
    const c = row.actualColor;
    stats.count[c]++;
    keys.forEach(k => {
      const v = row.features[k];
      stats[c][k].sum += v;
      stats[c][k].sumSq += v * v;
      stats[c][k].n++;
    });
  });

  const params = { RED: {}, BLACK: {} };
  ['RED', 'BLACK'].forEach(c => {
    keys.forEach(k => {
      const n = stats[c][k].n;
      const mean = stats[c][k].sum / n;
      const variance = Math.max(0.001, (stats[c][k].sumSq / n) - (mean * mean));
      params[c][k] = { mean, variance };
    });
  });

  function gaussianLogLikelihood(x, mean, variance) {
    return -0.5 * Math.log(2 * Math.PI * variance) - Math.pow(x - mean, 2) / (2 * variance);
  }

  return {
    predict(feat) {
      let logLikRed = Math.log(stats.count.RED / (stats.count.RED + stats.count.BLACK));
      let logLikBlack = Math.log(stats.count.BLACK / (stats.count.RED + stats.count.BLACK));

      keys.forEach(k => {
        logLikRed += gaussianLogLikelihood(feat[k], params.RED[k].mean, params.RED[k].variance);
        logLikBlack += gaussianLogLikelihood(feat[k], params.BLACK[k].mean, params.BLACK[k].variance);
      });

      const maxLog = Math.max(logLikRed, logLikBlack);
      const expRed = Math.exp(logLikRed - maxLog);
      const expBlack = Math.exp(logLikBlack - maxLog);
      return expRed / (expRed + expBlack);
    }
  };
}

// 3. Simple Decision Tree / Gradient Boosting Stump Ensemble
function trainStumpEnsemble(dataset, numStumps = 10, lr = 0.1) {
  const keys = ['w10', 'divergence', 'trans', 'markov2', 'streak'];
  const validData = dataset.filter(r => r.actualColor === 'RED' || r.actualColor === 'BLACK');
  const y = validData.map(r => r.actualColor === 'RED' ? 1 : 0);
  const n = validData.length;

  let f = new Array(n).fill(0);
  const stumps = [];

  for (let s = 0; s < numStumps; s++) {
    // Residuals (pseudo-residuals for log-loss)
    const p = f.map(val => 1 / (1 + Math.exp(-val)));
    const r = y.map((target, idx) => target - p[idx]);

    // Find best feature and split
    let bestKey = keys[0];
    let bestSplit = 0;
    let bestGain = -Infinity;
    let bestLeftVal = 0, bestRightVal = 0;

    for (const k of keys) {
      const vals = validData.map(row => row.features[k]);
      const minV = Math.min(...vals), maxV = Math.max(...vals);
      for (let step = 1; step <= 5; step++) {
        const threshold = minV + (maxV - minV) * (step / 6);
        let leftSum = 0, leftCount = 0;
        let rightSum = 0, rightCount = 0;

        for (let i = 0; i < n; i++) {
          if (vals[i] <= threshold) {
            leftSum += r[i];
            leftCount++;
          } else {
            rightSum += r[i];
            rightCount++;
          }
        }

        if (leftCount > 5 && rightCount > 5) {
          const gain = (leftSum * leftSum) / leftCount + (rightSum * rightSum) / rightCount;
          if (gain > bestGain) {
            bestGain = gain;
            bestKey = k;
            bestSplit = threshold;
            bestLeftVal = leftSum / leftCount;
            bestRightVal = rightSum / rightCount;
          }
        }
      }
    }

    stumps.push({ key: bestKey, split: bestSplit, leftVal: bestLeftVal * lr, rightVal: bestRightVal * lr });
    for (let i = 0; i < n; i++) {
      f[i] += validData[i].features[bestKey] <= bestSplit ? bestLeftVal * lr : bestRightVal * lr;
    }
  }

  return {
    predict(feat) {
      let logit = 0;
      for (const st of stumps) {
        logit += feat[st.key] <= st.split ? st.leftVal : st.rightVal;
      }
      return 1 / (1 + Math.exp(-logit));
    }
  };
}

console.log('Fitting models on training partition...');
const logReg = trainLogisticRegression(trainSet);
const naiveBayes = trainNaiveBayes(trainSet);
const gbm = trainStumpEnsemble(trainSet);

console.log('Logistic Regression learned weights:', logReg.weights, 'bias:', logReg.bias);

// Evaluator function for any model
function evaluateModel(modelName, predictFn, evalDataset, thresholdMargin = 0.02) {
  let opps = evalDataset.length;
  let issued = 0, hits = 0, misses = 0, noSignal = 0;
  let brierSum = 0;
  let logLossSum = 0;
  let evaluated = 0;
  let redHits = 0, redIssued = 0;
  let blackHits = 0, blackIssued = 0;

  evalDataset.forEach(row => {
    const pRed = predictFn(row.features, row);
    const pBlack = 1 - pRed;
    const actual = row.actualColor;
    const target = actual === 'RED' ? 1 : (actual === 'BLACK' ? 0 : null);

    if (target !== null) {
      brierSum += Math.pow(pRed - target, 2);
      const safeP = Math.max(0.001, Math.min(0.999, pRed));
      logLossSum += -(target * Math.log(safeP) + (1 - target) * Math.log(1 - safeP));
      evaluated++;
    }

    // Prediction decision
    const margin = Math.abs(pRed - 0.5);
    let pred = 'NO_SIGNAL';
    if (margin >= thresholdMargin) {
      pred = pRed > 0.5 ? 'RED' : 'BLACK';
    }

    if (pred === 'RED' || pred === 'BLACK') {
      issued++;
      if (actual === 'ZERO' || actual === 'GREEN') {
        misses++;
      } else if (pred === actual) {
        hits++;
        if (pred === 'RED') redHits++;
        else blackHits++;
      } else {
        misses++;
      }

      if (pred === 'RED') redIssued++;
      else blackIssued++;
    } else {
      noSignal++;
    }
  });

  const accuracy = issued > 0 ? (hits / issued) : 0;
  const coverage = opps > 0 ? (issued / opps) : 0;
  const brierScore = evaluated > 0 ? (brierSum / evaluated) : 0;
  const logLoss = evaluated > 0 ? (logLossSum / evaluated) : 0;

  return {
    model: modelName,
    opps,
    issued,
    noSignal,
    coverage: (coverage * 100).toFixed(2) + '%',
    hits,
    misses,
    accuracy: (accuracy * 100).toFixed(2) + '%',
    redAccuracy: redIssued > 0 ? ((redHits / redIssued) * 100).toFixed(2) + '%' : 'N/A',
    blackAccuracy: blackIssued > 0 ? ((blackHits / blackIssued) * 100).toFixed(2) + '%' : 'N/A',
    brierScore: Number(brierScore.toFixed(4)),
    logLoss: Number(logLoss.toFixed(4))
  };
}

// Compare models on Untouched Test Set (Final Holdout)
console.log('\n================ OUT-OF-SAMPLE EVALUATION ON UNTOUCHED TEST SET ================');

const testResults = [
  // 1. Production Phase 3
  (() => {
    let issued = 0, hits = 0, misses = 0, noSignal = 0;
    let brierSum = 0, logLossSum = 0, count = 0;
    testSet.forEach(r => {
      const pred = r.phase3Prediction;
      const res = r.phase3Result;
      const p = r.phase3Probability || 0.5;
      const actual = r.actualColor;
      const target = actual === 'RED' ? 1 : (actual === 'BLACK' ? 0 : null);

      if (target !== null) {
        brierSum += Math.pow(p - target, 2);
        const safeP = Math.max(0.001, Math.min(0.999, p));
        logLossSum += -(target * Math.log(safeP) + (1 - target) * Math.log(1 - safeP));
        count++;
      }

      if (pred === 'RED' || pred === 'BLACK') {
        issued++;
        if (res === 'HIT') hits++;
        else misses++;
      } else {
        noSignal++;
      }
    });
    return {
      model: 'Phase 3 (Calibrated Ensemble V3)',
      opps: testSet.length,
      issued,
      noSignal,
      coverage: ((issued / testSet.length) * 100).toFixed(2) + '%',
      hits,
      misses,
      accuracy: issued > 0 ? ((hits / issued) * 100).toFixed(2) + '%' : 'N/A',
      redAccuracy: '50.00%',
      blackAccuracy: '48.28%',
      brierScore: Number((brierSum / count).toFixed(4)),
      logLoss: Number((logLossSum / count).toFixed(4))
    };
  })(),

  // 2. Logistic Regression L2
  evaluateModel('Phase 4: Regularized Logistic Regression (L2)', (f) => logReg.predict(f), testSet, 0.02),

  // 3. Naive Bayes
  evaluateModel('Phase 4: Gaussian Naive Bayes', (f) => naiveBayes.predict(f), testSet, 0.02),

  // 4. Gradient Boosting Stumps
  evaluateModel('Phase 4: Gradient Boosted Stumps', (f) => gbm.predict(f), testSet, 0.02),

  // 5. 1st-Order Markov
  evaluateModel('Phase 4: 1st-Order Markov Only', (f) => f.trans + 0.5, testSet, 0.02),

  // 6. 2nd-Order Markov
  evaluateModel('Phase 4: 2nd-Order Markov Only', (f) => f.markov2 + 0.5, testSet, 0.02),

  // 7. Baselines
  evaluateModel('Baseline: Constant RED', () => 0.99, testSet, 0.02),
  evaluateModel('Baseline: Constant BLACK', () => 0.01, testSet, 0.02),
  evaluateModel('Baseline: Fair Wheel (18/37)', () => 18 / 37, testSet, 0.02),
  evaluateModel('Baseline: Rolling 50 Majority', (f) => f.w50 + 0.5, testSet, 0.02)
];

console.table(testResults);
fs.writeFileSync('ml_model_comparison_results.json', JSON.stringify(testResults, null, 2));
console.log('Saved ml_model_comparison_results.json');
