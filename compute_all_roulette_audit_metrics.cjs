const fs = require('fs');
const path = require('path');

// Wilson score interval
function wilsonScoreInterval(hits, total, confidence = 0.95) {
  if (total === 0) return { lower: 0, upper: 0, point: 0 };
  const z = 1.95996398454;
  const p = hits / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return {
    point: p,
    lower: Math.max(0, center - margin),
    upper: Math.min(1, center + margin)
  };
}

function logFact(n) {
  let ans = 0;
  for (let i = 2; i <= n; i++) ans += Math.log(i);
  return ans;
}

function binomialTestPValue(hits, n, p0) {
  if (n === 0) return 1.0;
  let pValue = 0;
  for (let k = hits; k <= n; k++) {
    const logPmf = logFact(n) - logFact(k) - logFact(n - k) + k * Math.log(p0) + (n - k) * Math.log(1 - p0);
    pValue += Math.exp(logPmf);
  }
  return Math.min(1.0, Math.max(0, pValue));
}

function computeMetrics(items, predKey, resultKey) {
  let opps = items.length;
  let issued = 0;
  let noSignal = 0;
  let hits = 0;
  let misses = 0;
  let redPreds = 0, redHits = 0, redMiss = 0;
  let blackPreds = 0, blackHits = 0, blackMiss = 0;
  let greenOutcomes = 0, greenMisses = 0, greenAbstains = 0;

  let currentWinStreak = 0, maxWinStreak = 0;
  let currentLossStreak = 0, maxLossStreak = 0;

  items.forEach(it => {
    const pred = it[predKey];
    const res = it[resultKey];
    const actualColor = it.actualColor || it.color;

    if (actualColor === 'ZERO' || actualColor === 'GREEN' || it.actualPocket === 0 || it.actualPocket === '0' || it.actualPocket === '00') {
      greenOutcomes++;
      if (pred === 'RED' || pred === 'BLACK') {
        greenMisses++;
      } else {
        greenAbstains++;
      }
    }

    if (pred === 'RED' || pred === 'BLACK') {
      issued++;
      if (res === 'HIT') {
        hits++;
        currentWinStreak++;
        currentLossStreak = 0;
        if (currentWinStreak > maxWinStreak) maxWinStreak = currentWinStreak;
      } else if (res === 'MISS') {
        misses++;
        currentLossStreak++;
        currentWinStreak = 0;
        if (currentLossStreak > maxLossStreak) maxLossStreak = currentLossStreak;
      }

      if (pred === 'RED') {
        redPreds++;
        if (res === 'HIT') redHits++;
        else if (res === 'MISS') redMiss++;
      } else if (pred === 'BLACK') {
        blackPreds++;
        if (res === 'HIT') blackHits++;
        else if (res === 'MISS') blackMiss++;
      }
    } else {
      noSignal++;
    }
  });

  const evaluated = hits + misses;
  const acc = evaluated > 0 ? (hits / evaluated) : 0;
  const coverage = opps > 0 ? (issued / opps) : 0;
  const redAcc = (redHits + redMiss) > 0 ? (redHits / (redHits + redMiss)) : 0;
  const blackAcc = (blackHits + blackMiss) > 0 ? (blackHits / (blackHits + blackMiss)) : 0;
  const ci = wilsonScoreInterval(hits, evaluated);
  const pValRoulette = binomialTestPValue(hits, evaluated, 18 / 37);
  const pValCoin = binomialTestPValue(hits, evaluated, 0.50);

  return {
    opps,
    issued,
    noSignal,
    coverage: (coverage * 100).toFixed(2) + '%',
    coverageDec: coverage,
    evaluated,
    hits,
    misses,
    accuracy: (acc * 100).toFixed(2) + '%',
    accuracyDec: acc,
    ci95: `[${(ci.lower * 100).toFixed(2)}%, ${(ci.upper * 100).toFixed(2)}%]`,
    ciLower: ci.lower,
    ciUpper: ci.upper,
    pValRoulette: pValRoulette.toFixed(4),
    pValCoin: pValCoin.toFixed(4),
    red: {
      count: redPreds,
      hits: redHits,
      misses: redMiss,
      accuracy: (redAcc * 100).toFixed(2) + '%'
    },
    black: {
      count: blackPreds,
      hits: blackHits,
      misses: blackMiss,
      accuracy: (blackAcc * 100).toFixed(2) + '%'
    },
    green: {
      total: greenOutcomes,
      pctOfOpps: ((greenOutcomes / opps) * 100).toFixed(2) + '%',
      missesCaused: greenMisses,
      abstained: greenAbstains
    },
    streaks: {
      longestWin: maxWinStreak,
      longestLoss: maxLossStreak
    }
  };
}

// Main execution
const rawData = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Runs = rawData.tables.colorP3ValidationRuns || [];
const p3EvalsAll = rawData.tables.colorP3Evaluations || [];
const p3CyclesAll = rawData.tables.colorP3PredictionCycles || [];
const p2Runs = rawData.tables.colorP2ValidationRuns || [];
const p2EvalsAll = rawData.tables.colorP2Evaluations || [];
const p2CyclesAll = rawData.tables.colorP2PredictionCycles || [];
const spins = rawData.tables.spins || [];

// Active Phase 3 run
const activeP3RunId = 'val_color_p3_1793097648187_o194z4';
const activeP3Run = p3Runs.find(r => r.id === activeP3RunId);
const activeP3Evals = p3EvalsAll.filter(e => e.validationRunId === activeP3RunId || e.runId === activeP3RunId);
activeP3Evals.sort((a,b) => a.spinNumber - b.spinNumber);
const activeP3Cycles = p3CyclesAll.filter(c => c.validationRunId === activeP3RunId || c.runId === activeP3RunId);
activeP3Cycles.sort((a,b) => a.spinNumber - b.spinNumber);

// Active Phase 2 run
const activeP2RunId = 'val_color_p2_1793098501511_iikhzn';
const activeP2Run = p2Runs.find(r => r.id === activeP2RunId);
const activeP2Evals = p2EvalsAll.filter(e => e.validationRunId === activeP2RunId || e.runId === activeP2RunId);
activeP2Evals.sort((a,b) => a.spinNumber - b.spinNumber);

// Archived Phase 2 Final 200 Run
const archP2RunId = 'val_color_p2_1792261221945_wt4vhb';
const archP2Evals = p2EvalsAll.filter(e => e.validationRunId === archP2RunId);
archP2Evals.sort((a,b) => a.spinNumber - b.spinNumber);

console.log('Computing metrics for Active Phase-3 Blind Run (N=61)...');
const p3ActiveMetrics = {
  phase3: computeMetrics(activeP3Evals, 'phase3Prediction', 'phase3Result'),
  phase1: computeMetrics(activeP3Evals, 'phase1Prediction', 'phase1Result'),
  phase2: computeMetrics(activeP3Evals, 'phase2Prediction', 'phase2Result'),
  baseline50: computeMetrics(activeP3Evals, 'baseline50Prediction', 'baseline50Result')
};

console.log('Computing metrics for Archived Phase-2 Final 200 (N=200)...');
const p2ArchivedMetrics = {
  phase2: computeMetrics(archP2Evals, 'phase2Prediction', 'phase2Result'),
  phase1: computeMetrics(archP2Evals, 'phase1Prediction', 'phase1Result'),
  baseline50: computeMetrics(archP2Evals, 'baseline50Prediction', 'baseline50Result')
};

console.log('Computing metrics for Active Phase-2 Run (N=35)...');
const p2ActiveMetrics = {
  phase2: computeMetrics(activeP2Evals, 'phase2Prediction', 'phase2Result'),
  phase1: computeMetrics(activeP2Evals, 'phase1Prediction', 'phase1Result'),
  baseline50: computeMetrics(activeP2Evals, 'baseline50Prediction', 'baseline50Result')
};

// Chronological segments for Active P3
const seg25_1 = computeMetrics(activeP3Evals.slice(0, 25), 'phase3Prediction', 'phase3Result');
const seg25_2 = computeMetrics(activeP3Evals.slice(25, 50), 'phase3Prediction', 'phase3Result');
const seg25_3 = computeMetrics(activeP3Evals.slice(50), 'phase3Prediction', 'phase3Result');

const q1 = computeMetrics(activeP3Evals.slice(0, 15), 'phase3Prediction', 'phase3Result');
const q2 = computeMetrics(activeP3Evals.slice(15, 30), 'phase3Prediction', 'phase3Result');
const q3 = computeMetrics(activeP3Evals.slice(30, 45), 'phase3Prediction', 'phase3Result');
const q4 = computeMetrics(activeP3Evals.slice(45), 'phase3Prediction', 'phase3Result');

// Concordance / Agreement Analysis on N=61 spins
let agreeP1P2 = 0, matchP1P2Issued = 0, p1HitsWhenAgreeP2 = 0;
let agreeP2P3 = 0, matchP2P3Issued = 0, p3HitsWhenAgreeP2 = 0;
let agreeP1P3 = 0, matchP1P3Issued = 0, p3HitsWhenAgreeP1 = 0;
let agreeAllThree = 0, matchAllThreeIssued = 0, allAgreeHits = 0;
let disagreeP2P3 = 0, p3HitsWhenDisagreeP2 = 0, p2HitsWhenDisagreeP3 = 0;

activeP3Evals.forEach(e => {
  const p1 = e.phase1Prediction;
  const p2 = e.phase2Prediction;
  const p3 = e.phase3Prediction;
  const act = e.actualColor;

  // P1 & P2
  if ((p1 === 'RED' || p1 === 'BLACK') && (p2 === 'RED' || p2 === 'BLACK')) {
    matchP1P2Issued++;
    if (p1 === p2) {
      agreeP1P2++;
      if (p1 === act) p1HitsWhenAgreeP2++;
    }
  }

  // P2 & P3
  if ((p2 === 'RED' || p2 === 'BLACK') && (p3 === 'RED' || p3 === 'BLACK')) {
    matchP2P3Issued++;
    if (p2 === p3) {
      agreeP2P3++;
      if (p3 === act) p3HitsWhenAgreeP2++;
    } else {
      disagreeP2P3++;
      if (p3 === act) p3HitsWhenDisagreeP2++;
      if (p2 === act) p2HitsWhenDisagreeP3++;
    }
  }

  // P1 & P3
  if ((p1 === 'RED' || p1 === 'BLACK') && (p3 === 'RED' || p3 === 'BLACK')) {
    matchP1P3Issued++;
    if (p1 === p3) {
      agreeP1P3++;
      if (p3 === act) p3HitsWhenAgreeP1++;
    }
  }

  // All Three
  if ((p1 === 'RED' || p1 === 'BLACK') && (p2 === 'RED' || p2 === 'BLACK') && (p3 === 'RED' || p3 === 'BLACK')) {
    matchAllThreeIssued++;
    if (p1 === p2 && p2 === p3) {
      agreeAllThree++;
      if (p3 === act) allAgreeHits++;
    }
  }
});

const concordance = {
  p1_p2: {
    bothIssued: matchP1P2Issued,
    agreedCount: agreeP1P2,
    agreementRate: matchP1P2Issued > 0 ? ((agreeP1P2 / matchP1P2Issued) * 100).toFixed(2) + '%' : '0%',
    accuracyWhenAgreed: agreeP1P2 > 0 ? ((p1HitsWhenAgreeP2 / agreeP1P2) * 100).toFixed(2) + '%' : '0%'
  },
  p2_p3: {
    bothIssued: matchP2P3Issued,
    agreedCount: agreeP2P3,
    agreementRate: matchP2P3Issued > 0 ? ((agreeP2P3 / matchP2P3Issued) * 100).toFixed(2) + '%' : '0%',
    accuracyWhenAgreed: agreeP2P3 > 0 ? ((p3HitsWhenAgreeP2 / agreeP2P3) * 100).toFixed(2) + '%' : '0%',
    disagreedCount: disagreeP2P3,
    p3AccWhenDisagreed: disagreeP2P3 > 0 ? ((p3HitsWhenDisagreeP2 / disagreeP2P3) * 100).toFixed(2) + '%' : '0%',
    p2AccWhenDisagreed: disagreeP2P3 > 0 ? ((p2HitsWhenDisagreeP3 / disagreeP2P3) * 100).toFixed(2) + '%' : '0%'
  },
  p1_p3: {
    bothIssued: matchP1P3Issued,
    agreedCount: agreeP1P3,
    agreementRate: matchP1P3Issued > 0 ? ((agreeP1P3 / matchP1P3Issued) * 100).toFixed(2) + '%' : '0%',
    accuracyWhenAgreed: agreeP1P3 > 0 ? ((p3HitsWhenAgreeP1 / agreeP1P3) * 100).toFixed(2) + '%' : '0%'
  },
  allThree: {
    allThreeIssued: matchAllThreeIssued,
    agreedCount: agreeAllThree,
    agreementRate: matchAllThreeIssued > 0 ? ((agreeAllThree / matchAllThreeIssued) * 100).toFixed(2) + '%' : '0%',
    accuracyWhenAgreed: agreeAllThree > 0 ? ((allAgreeHits / agreeAllThree) * 100).toFixed(2) + '%' : '0%'
  }
};

// Timing and Integrity Audit for Phase 3
const integrityChecks = {
  totalEvals: activeP3Evals.length,
  totalCycles: activeP3Cycles.length,
  preSpinGuarantee: true,
  timingDeltas: [],
  configLocked: activeP3Run?.isConfigLocked === true,
  engineVersion: activeP3Run?.engineVersion,
  configHash: activeP3Run?.configHash,
  startingHistoryLength: activeP3Run?.startingHistoryLength,
  greenPocketChecks: {
    totalGreens: 0,
    properlyRecognized: 0,
    settledAsMissWhenBet: 0,
    settledAsNotBetWhenAbstain: 0
  },
  duplicateSpins: [],
  skippedSpins: [],
  outOfOrderSpins: []
};

for (let i = 0; i < activeP3Evals.length; i++) {
  const ev = activeP3Evals[i];
  const cyc = activeP3Cycles.find(c => c.spinNumber === ev.spinNumber);
  if (!cyc) {
    integrityChecks.preSpinGuarantee = false;
  } else {
    const delta = ev.settledAt - cyc.createdAt;
    integrityChecks.timingDeltas.push(delta);
    if (delta < 0) integrityChecks.preSpinGuarantee = false;
  }

  if (i > 0 && ev.spinNumber <= activeP3Evals[i - 1].spinNumber) {
    integrityChecks.outOfOrderSpins.push(ev.spinNumber);
  }

  // Check green handling
  if (ev.actualPocket === 0 || ev.actualPocket === '0' || ev.actualPocket === '00' || ev.actualColor === 'ZERO' || ev.actualColor === 'GREEN') {
    integrityChecks.greenPocketChecks.totalGreens++;
    if (ev.actualColor === 'ZERO' || ev.actualColor === 'GREEN') {
      integrityChecks.greenPocketChecks.properlyRecognized++;
    }
    if (ev.phase3Prediction === 'RED' || ev.phase3Prediction === 'BLACK') {
      if (ev.phase3Result === 'MISS') {
        integrityChecks.greenPocketChecks.settledAsMissWhenBet++;
      }
    } else {
      if (ev.phase3Result === 'NOT_EVALUATED') {
        integrityChecks.greenPocketChecks.settledAsNotBetWhenAbstain++;
      }
    }
  }
}

const minDelta = Math.min(...integrityChecks.timingDeltas);
const maxDelta = Math.max(...integrityChecks.timingDeltas);
const avgDelta = (integrityChecks.timingDeltas.reduce((a, b) => a + b, 0) / integrityChecks.timingDeltas.length).toFixed(1);

// Write JSON export summary
const auditExport = {
  auditGeneratedAt: new Date().toISOString(),
  environment: {
    host: 'localhost:5174',
    storageOrigin: 'http_localhost_5174.indexeddb.leveldb',
    browser: 'Microsoft Edge (Default Profile)',
    totalSpinsInSession: spins.length,
    activePhase3RunId: activeP3RunId,
    activePhase2RunId: activeP2RunId,
    archivedPhase2RunId: archP2RunId
  },
  activePhase3RunSummary: {
    runId: activeP3RunId,
    status: activeP3Run?.status,
    engineVersion: activeP3Run?.engineVersion,
    configHash: activeP3Run?.configHash,
    startingHistoryLength: activeP3Run?.startingHistoryLength,
    totalSpinsEvaluated: activeP3Evals.length,
    timing: {
      minDeltaMs: minDelta,
      maxDeltaMs: maxDelta,
      avgDeltaMs: avgDelta,
      allPreSpinStrict: integrityChecks.preSpinGuarantee
    },
    performance: p3ActiveMetrics,
    segments: {
      seg25_1_spins1_25: seg25_1,
      seg25_2_spins26_50: seg25_2,
      seg25_3_spins51_61: seg25_3,
      quarters: { q1, q2, q3, q4 }
    },
    concordance
  },
  archivedPhase2RunSummary: {
    runId: archP2RunId,
    status: 'COMPLETED_200_SPIN_MILESTONE',
    engineVersion: '2.0.0-candidate',
    configHash: 'color_p2_candidate_frozen_2026_10_17',
    totalSpinsEvaluated: archP2Evals.length,
    performance: p2ArchivedMetrics
  },
  activePhase2RunSummary: {
    runId: activeP2RunId,
    status: activeP2Run?.status,
    engineVersion: activeP2Run?.engineVersion,
    configHash: activeP2Run?.configHash,
    startingHistoryLength: activeP2Run?.startingHistoryLength,
    totalSpinsEvaluated: activeP2Evals.length,
    performance: p2ActiveMetrics
  },
  allPhase3RunsInventory: p3Runs.map(r => {
    const evs = p3EvalsAll.filter(e => e.validationRunId === r.id || e.runId === r.id);
    evs.sort((a,b) => a.spinNumber - b.spinNumber);
    return {
      runId: r.id,
      status: r.status,
      engineVersion: r.engineVersion,
      configHash: r.configHash,
      startingHistoryLength: r.startingHistoryLength,
      totalOpportunities: r.totalOpportunities,
      evaluationsCount: evs.length,
      firstSettledAt: evs[0]?.settledAt ? new Date(evs[0].settledAt).toISOString() : null,
      lastSettledAt: evs[evs.length - 1]?.settledAt ? new Date(evs[evs.length - 1].settledAt).toISOString() : null
    };
  }),
  allPhase2RunsInventory: p2Runs.map(r => {
    const evs = p2EvalsAll.filter(e => e.validationRunId === r.id || e.runId === r.id);
    evs.sort((a,b) => a.spinNumber - b.spinNumber);
    return {
      runId: r.id,
      status: r.status,
      engineVersion: r.engineVersion,
      configHash: r.configHash,
      startingHistoryLength: r.startingHistoryLength,
      totalOpportunities: r.totalOpportunities,
      evaluationsCount: evs.length,
      firstSettledAt: evs[0]?.settledAt ? new Date(evs[0].settledAt).toISOString() : null,
      lastSettledAt: evs[evs.length - 1]?.settledAt ? new Date(evs[evs.length - 1].settledAt).toISOString() : null
    };
  })
};

fs.writeFileSync('roulette_audit_summary.json', JSON.stringify(auditExport, null, 2));
console.log('Saved roulette_audit_summary.json successfully.');

// Write CSV: Active P3 Evaluations
let csvP3 = 'spinNumber,actualPocket,actualColor,p3Pred,p3Signal,p3Prob,p3Uncert,p3Result,p1Pred,p1Result,p2Pred,p2Result,b50Pred,b50Result,settledAt,cycleCreatedAt,deltaMs\n';
activeP3Evals.forEach(e => {
  const cyc = activeP3Cycles.find(c => c.spinNumber === e.spinNumber);
  const delta = cyc ? e.settledAt - cyc.createdAt : 'N/A';
  csvP3 += `${e.spinNumber},"${e.actualPocket}",${e.actualColor},${e.phase3Prediction},${e.phase3Signal},${e.phase3Probability || ''},${e.phase3Uncertainty || ''},${e.phase3Result},${e.phase1Prediction},${e.phase1Result},${e.phase2Prediction},${e.phase2Result},${e.baseline50Prediction},${e.baseline50Result},${e.settledAt},${cyc?.createdAt || ''},${delta}\n`;
});
fs.writeFileSync('roulette_audit_active_p3_evaluations.csv', csvP3);
console.log('Saved roulette_audit_active_p3_evaluations.csv successfully.');

// Write CSV: Matched Comparison
let csvMatched = 'Metric,Phase 3 (Ensemble V3),Phase 1 (Heuristic V1),Phase 2 (Candidate V2),Baseline 50 (Majority V1)\n';
csvMatched += `Opportunities,${p3ActiveMetrics.phase3.opps},${p3ActiveMetrics.phase1.opps},${p3ActiveMetrics.phase2.opps},${p3ActiveMetrics.baseline50.opps}\n`;
csvMatched += `Predictions Issued,${p3ActiveMetrics.phase3.issued},${p3ActiveMetrics.phase1.issued},${p3ActiveMetrics.phase2.issued},${p3ActiveMetrics.baseline50.issued}\n`;
csvMatched += `NO_SIGNAL / Abstained,${p3ActiveMetrics.phase3.noSignal},${p3ActiveMetrics.phase1.noSignal},${p3ActiveMetrics.phase2.noSignal},${p3ActiveMetrics.baseline50.noSignal}\n`;
csvMatched += `Coverage %,${p3ActiveMetrics.phase3.coverage},${p3ActiveMetrics.phase1.coverage},${p3ActiveMetrics.phase2.coverage},${p3ActiveMetrics.baseline50.coverage}\n`;
csvMatched += `Hits,${p3ActiveMetrics.phase3.hits},${p3ActiveMetrics.phase1.hits},${p3ActiveMetrics.phase2.hits},${p3ActiveMetrics.baseline50.hits}\n`;
csvMatched += `Misses,${p3ActiveMetrics.phase3.misses},${p3ActiveMetrics.phase1.misses},${p3ActiveMetrics.phase2.misses},${p3ActiveMetrics.baseline50.misses}\n`;
csvMatched += `Overall Accuracy %,${p3ActiveMetrics.phase3.accuracy},${p3ActiveMetrics.phase1.accuracy},${p3ActiveMetrics.phase2.accuracy},${p3ActiveMetrics.baseline50.accuracy}\n`;
csvMatched += `95% Wilson CI,${p3ActiveMetrics.phase3.ci95},${p3ActiveMetrics.phase1.ci95},${p3ActiveMetrics.phase2.ci95},${p3ActiveMetrics.baseline50.ci95}\n`;
csvMatched += `p-value vs Roulette (48.65%),${p3ActiveMetrics.phase3.pValRoulette},${p3ActiveMetrics.phase1.pValRoulette},${p3ActiveMetrics.phase2.pValRoulette},${p3ActiveMetrics.baseline50.pValRoulette}\n`;
csvMatched += `p-value vs Coin (50.0%),${p3ActiveMetrics.phase3.pValCoin},${p3ActiveMetrics.phase1.pValCoin},${p3ActiveMetrics.phase2.pValCoin},${p3ActiveMetrics.baseline50.pValCoin}\n`;
csvMatched += `RED Accuracy,${p3ActiveMetrics.phase3.red.accuracy} (${p3ActiveMetrics.phase3.red.hits}/${p3ActiveMetrics.phase3.red.count}),${p3ActiveMetrics.phase1.red.accuracy} (${p3ActiveMetrics.phase1.red.hits}/${p3ActiveMetrics.phase1.red.count}),${p3ActiveMetrics.phase2.red.accuracy} (${p3ActiveMetrics.phase2.red.hits}/${p3ActiveMetrics.phase2.red.count}),${p3ActiveMetrics.baseline50.red.accuracy} (${p3ActiveMetrics.baseline50.red.hits}/${p3ActiveMetrics.baseline50.red.count})\n`;
csvMatched += `BLACK Accuracy,${p3ActiveMetrics.phase3.black.accuracy} (${p3ActiveMetrics.phase3.black.hits}/${p3ActiveMetrics.phase3.black.count}),${p3ActiveMetrics.phase1.black.accuracy} (${p3ActiveMetrics.phase1.black.hits}/${p3ActiveMetrics.phase1.black.count}),${p3ActiveMetrics.phase2.black.accuracy} (${p3ActiveMetrics.phase2.black.hits}/${p3ActiveMetrics.phase2.black.count}),${p3ActiveMetrics.baseline50.black.accuracy} (${p3ActiveMetrics.baseline50.black.hits}/${p3ActiveMetrics.baseline50.black.count})\n`;
csvMatched += `Longest Win Streak,${p3ActiveMetrics.phase3.streaks.longestWin},${p3ActiveMetrics.phase1.streaks.longestWin},${p3ActiveMetrics.phase2.streaks.longestWin},${p3ActiveMetrics.baseline50.streaks.longestWin}\n`;
csvMatched += `Longest Loss Streak,${p3ActiveMetrics.phase3.streaks.longestLoss},${p3ActiveMetrics.phase1.streaks.longestLoss},${p3ActiveMetrics.phase2.streaks.longestLoss},${p3ActiveMetrics.baseline50.streaks.longestLoss}\n`;
fs.writeFileSync('roulette_audit_matched_comparison.csv', csvMatched);
console.log('Saved roulette_audit_matched_comparison.csv successfully.');

console.log('\n================ COMPLETE AUDIT SUMMARY TABLE ================');
console.table({
  'Phase 3 (Active N=61)': {
    Opps: p3ActiveMetrics.phase3.opps,
    Issued: p3ActiveMetrics.phase3.issued,
    Coverage: p3ActiveMetrics.phase3.coverage,
    Hits: p3ActiveMetrics.phase3.hits,
    Misses: p3ActiveMetrics.phase3.misses,
    Accuracy: p3ActiveMetrics.phase3.accuracy,
    '95% CI': p3ActiveMetrics.phase3.ci95,
    'p-val (48.65%)': p3ActiveMetrics.phase3.pValRoulette,
    'RED Acc': p3ActiveMetrics.phase3.red.accuracy,
    'BLACK Acc': p3ActiveMetrics.phase3.black.accuracy
  },
  'Phase 1 (Active N=61)': {
    Opps: p3ActiveMetrics.phase1.opps,
    Issued: p3ActiveMetrics.phase1.issued,
    Coverage: p3ActiveMetrics.phase1.coverage,
    Hits: p3ActiveMetrics.phase1.hits,
    Misses: p3ActiveMetrics.phase1.misses,
    Accuracy: p3ActiveMetrics.phase1.accuracy,
    '95% CI': p3ActiveMetrics.phase1.ci95,
    'p-val (48.65%)': p3ActiveMetrics.phase1.pValRoulette,
    'RED Acc': p3ActiveMetrics.phase1.red.accuracy,
    'BLACK Acc': p3ActiveMetrics.phase1.black.accuracy
  },
  'Phase 2 (Active N=61 parallel)': {
    Opps: p3ActiveMetrics.phase2.opps,
    Issued: p3ActiveMetrics.phase2.issued,
    Coverage: p3ActiveMetrics.phase2.coverage,
    Hits: p3ActiveMetrics.phase2.hits,
    Misses: p3ActiveMetrics.phase2.misses,
    Accuracy: p3ActiveMetrics.phase2.accuracy,
    '95% CI': p3ActiveMetrics.phase2.ci95,
    'p-val (48.65%)': p3ActiveMetrics.phase2.pValRoulette,
    'RED Acc': p3ActiveMetrics.phase2.red.accuracy,
    'BLACK Acc': p3ActiveMetrics.phase2.black.accuracy
  },
  'Baseline 50 (Active N=61)': {
    Opps: p3ActiveMetrics.baseline50.opps,
    Issued: p3ActiveMetrics.baseline50.issued,
    Coverage: p3ActiveMetrics.baseline50.coverage,
    Hits: p3ActiveMetrics.baseline50.hits,
    Misses: p3ActiveMetrics.baseline50.misses,
    Accuracy: p3ActiveMetrics.baseline50.accuracy,
    '95% CI': p3ActiveMetrics.baseline50.ci95,
    'p-val (48.65%)': p3ActiveMetrics.baseline50.pValRoulette,
    'RED Acc': p3ActiveMetrics.baseline50.red.accuracy,
    'BLACK Acc': p3ActiveMetrics.baseline50.black.accuracy
  },
  'Phase 2 Archived Final 200': {
    Opps: p2ArchivedMetrics.phase2.opps,
    Issued: p2ArchivedMetrics.phase2.issued,
    Coverage: p2ArchivedMetrics.phase2.coverage,
    Hits: p2ArchivedMetrics.phase2.hits,
    Misses: p2ArchivedMetrics.phase2.misses,
    Accuracy: p2ArchivedMetrics.phase2.accuracy,
    '95% CI': p2ArchivedMetrics.phase2.ci95,
    'p-val (48.65%)': p2ArchivedMetrics.phase2.pValRoulette,
    'RED Acc': p2ArchivedMetrics.phase2.red.accuracy,
    'BLACK Acc': p2ArchivedMetrics.phase2.black.accuracy
  }
});

console.log('\nConcordance Analysis:');
console.log(JSON.stringify(concordance, null, 2));

console.log('\nChronological Trajectory (Phase 3 Active):');
console.log('Spins 1-25:  issued=' + seg25_1.issued + ', hits=' + seg25_1.hits + ', acc=' + seg25_1.accuracy);
console.log('Spins 26-50: issued=' + seg25_2.issued + ', hits=' + seg25_2.hits + ', acc=' + seg25_2.accuracy);
console.log('Spins 51-61: issued=' + seg25_3.issued + ', hits=' + seg25_3.hits + ', acc=' + seg25_3.accuracy);
console.log('Quarters:');
console.log('Q1 (1-15):  issued=' + q1.issued + ', hits=' + q1.hits + ', acc=' + q1.accuracy);
console.log('Q2 (16-30): issued=' + q2.issued + ', hits=' + q2.hits + ', acc=' + q2.accuracy);
console.log('Q3 (31-45): issued=' + q3.issued + ', hits=' + q3.hits + ', acc=' + q3.accuracy);
console.log('Q4 (46-61): issued=' + q4.issued + ', hits=' + q4.hits + ', acc=' + q4.accuracy);
