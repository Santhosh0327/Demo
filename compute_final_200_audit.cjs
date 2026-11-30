const fs = require('fs');
const path = require('path');

const rawData = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw-color-p2-final-200.json'), 'utf8'));
const { tables } = rawData;
const run = tables.colorP2ValidationRuns[0];
const cycles = tables.colorP2PredictionCycles.sort((a, b) => a.spinNumber - b.spinNumber);
const evals = tables.colorP2Evaluations.sort((a, b) => a.spinNumber - b.spinNumber);
const spins = tables.spins.slice().sort((a, b) => {
  const idxA = parseInt(a.id.split('_idx')[1] || 0);
  const idxB = parseInt(b.id.split('_idx')[1] || 0);
  return idxA - idxB;
});

console.log(`Loaded run: ${run.id}, cycles: ${cycles.length}, evals: ${evals.length}, spins: ${spins.length}`);

// Color sets
const RED_POCKETS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const BLACK_POCKETS = [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35];
function getPocketColor(pocket) {
  const p = parseInt(pocket, 10);
  if (p === 0) return 'ZERO';
  if (RED_POCKETS.includes(p)) return 'RED';
  if (BLACK_POCKETS.includes(p)) return 'BLACK';
  return 'ZERO';
}

function computeHistoryHash(spinArray) {
  if (!spinArray || spinArray.length === 0) return 'h_empty';
  let hash = 5381;
  for (let i = 0; i < spinArray.length; i++) {
    const s = String(spinArray[i].number);
    for (let j = 0; j < s.length; j++) {
      hash = ((hash << 5) + hash) + s.charCodeAt(j);
      hash = hash & hash;
    }
  }
  return `h_${spinArray.length}_${Math.abs(hash).toString(36)}`;
}

// 1. INTEGRITY AUDIT FOR #177–#200
let trustedC = 0, unverifiableC = 0, corruptedC = 0;
const holdoutIntegrity = [];
const cycleMap = new Map(cycles.map(c => [c.id, c]));

const evalsC = evals.filter(e => e.spinNumber >= 177 && e.spinNumber <= 200);

evalsC.forEach(ev => {
  const cy = cycleMap.get(ev.predictionCycleId);
  const nextEv = evals.find(e => e.spinNumber === ev.spinNumber + 1);
  const nextCy = nextEv ? cycleMap.get(nextEv.predictionCycleId) : cycles.find(c => c.spinNumber === 201);

  let trusted = true;
  const issues = [];

  if (!cy) { trusted = false; issues.push('Missing referenced cycle'); }
  else {
    if (cy.createdAt > ev.settledAt) { trusted = false; issues.push('Cycle createdAt > eval settledAt'); }
    if (nextCy && ev.settledAt > nextCy.createdAt) { trusted = false; issues.push('Eval settledAt > next cycle createdAt'); }
    const hist = spins.slice(0, cy.historyLength);
    const expHash = computeHistoryHash(hist);
    if (cy.historyHash !== expHash) { trusted = false; issues.push('History hash mismatch'); }
  }

  const expColor = getPocketColor(ev.actualPocket);
  if (ev.actualColor !== expColor) { trusted = false; issues.push('Color mapping error'); }

  ['phase1', 'baseline50', 'phase2'].forEach(comp => {
    const pred = ev[`${comp}Prediction`];
    const res = ev[`${comp}Result`];
    let expRes = 'NOT_EVALUATED';
    if (pred === 'RED' || pred === 'BLACK') {
      if (expColor === 'ZERO') expRes = 'MISS';
      else if (pred === expColor) expRes = 'HIT';
      else expRes = 'MISS';
    }
    if (res !== expRes) { trusted = false; issues.push(`${comp} result mismatch`); }
  });

  if (trusted) trustedC++;
  else corruptedC++;

  holdoutIntegrity.push({
    spinNumber: ev.spinNumber,
    actualPocket: ev.actualPocket,
    actualColor: ev.actualColor,
    classification: trusted ? 'TRUSTED' : 'CORRUPTED',
    issues
  });
});

console.log(`Holdout #177-200 Integrity: ${trustedC} TRUSTED, ${unverifiableC} UNVERIFIABLE, ${corruptedC} CORRUPTED`);

// Stats helpers
function wilsonCI(k, n, z = 1.95996) {
  if (n === 0) return [0, 0];
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [
    Math.max(0, Math.round((center - margin) * 10000) / 100),
    Math.min(100, Math.round((center + margin) * 10000) / 100)
  ];
}

function nCr(n, r) {
  if (r < 0 || r > n) return 0;
  if (r === 0 || r === n) return 1;
  if (r > n / 2) r = n - r;
  let res = 1;
  for (let i = 1; i <= r; i++) res = (res * (n - i + 1)) / i;
  return res;
}
function binomialPValue(k, n, p0) {
  if (n === 0) return 1.0;
  const pmf = (x) => nCr(n, x) * Math.pow(p0, x) * Math.pow(1 - p0, n - x);
  const targetP = pmf(k);
  let pVal = 0;
  for (let x = 0; x <= n; x++) {
    const px = pmf(x);
    if (px <= targetP + 1e-12) pVal += px;
  }
  return Math.min(1.0, pVal);
}

function getWindowStats(evalSubset, comp) {
  let hits = 0, misses = 0, noSignal = 0;
  let redPred = 0, blackPred = 0;
  let redHits = 0, redMisses = 0;
  let blackHits = 0, blackMisses = 0;

  evalSubset.forEach(ev => {
    const pred = ev[`${comp}Prediction`];
    const res = ev[`${comp}Result`];
    if (pred === 'RED') {
      redPred++;
      if (res === 'HIT') { hits++; redHits++; }
      else if (res === 'MISS') { misses++; redMisses++; }
    } else if (pred === 'BLACK') {
      blackPred++;
      if (res === 'HIT') { hits++; blackHits++; }
      else if (res === 'MISS') { misses++; blackMisses++; }
    } else {
      noSignal++;
    }
  });

  const totalOpp = evalSubset.length;
  const issued = hits + misses;
  const coverage = totalOpp > 0 ? (issued / totalOpp) * 100 : 0;
  const accuracy = issued > 0 ? (hits / issued) * 100 : 0;
  const overallHitRate = totalOpp > 0 ? (hits / totalOpp) * 100 : 0;
  const refP = (18 / 37) * 100;
  const diffVsRef = accuracy - refP;
  const diffVs50 = accuracy - 50.0;
  const ci = wilsonCI(hits, issued);
  const pValRef = issued > 0 ? binomialPValue(hits, issued, 18 / 37) : 1.0;
  const pVal50 = issued > 0 ? binomialPValue(hits, issued, 0.5) : 1.0;

  return {
    competitor: comp,
    totalOpportunities: totalOpp,
    issued,
    hits,
    misses,
    noSignal,
    coverage: Math.round(coverage * 100) / 100,
    accuracy: Math.round(accuracy * 100) / 100,
    overallHitRate: Math.round(overallHitRate * 100) / 100,
    diffVsRef: Math.round(diffVsRef * 100) / 100,
    diffVs50: Math.round(diffVs50 * 100) / 100,
    wilsonCi95: ci,
    pValRef: Math.round(pValRef * 10000) / 10000,
    pVal50: Math.round(pVal50 * 10000) / 10000,
    redPred, redHits, redMisses,
    redAcc: redPred > 0 ? Math.round((redHits / redPred) * 10000) / 100 : 0,
    blackPred, blackHits, blackMisses,
    blackAcc: blackPred > 0 ? Math.round((blackHits / blackPred) * 10000) / 100 : 0,
    redShareIssued: issued > 0 ? Math.round((redPred / issued) * 10000) / 100 : 0,
    blackShareIssued: issued > 0 ? Math.round((blackPred / issued) * 10000) / 100 : 0,
    noSignalPct: totalOpp > 0 ? Math.round((noSignal / totalOpp) * 10000) / 100 : 0
  };
}

const evalsA = evals.filter(e => e.spinNumber >= 1 && e.spinNumber <= 107);
const evalsB = evals.filter(e => e.spinNumber >= 108 && e.spinNumber <= 176);
// evalsC is #177 to #200
const evalsD = evals.filter(e => e.spinNumber >= 1 && e.spinNumber <= 200);

const windows = {
  windowA_1_107: {
    phase1: getWindowStats(evalsA, 'phase1'),
    baseline50: getWindowStats(evalsA, 'baseline50'),
    phase2: getWindowStats(evalsA, 'phase2')
  },
  windowB_108_176: {
    phase1: getWindowStats(evalsB, 'phase1'),
    baseline50: getWindowStats(evalsB, 'baseline50'),
    phase2: getWindowStats(evalsB, 'phase2')
  },
  windowC_177_200: {
    phase1: getWindowStats(evalsC, 'phase1'),
    baseline50: getWindowStats(evalsC, 'baseline50'),
    phase2: getWindowStats(evalsC, 'phase2')
  },
  windowD_1_200: {
    phase1: getWindowStats(evalsD, 'phase1'),
    baseline50: getWindowStats(evalsD, 'baseline50'),
    phase2: getWindowStats(evalsD, 'phase2')
  }
};

console.log('=== SCOREBOARDS ===');
console.log('Window C (177-200):', windows.windowC_177_200);
console.log('Window D (1-200 Cumulative):', windows.windowD_1_200);

// Inertia
function getInertia(evalSubset, comp) {
  let switches = 0, repeats = 0;
  let currentStreak = 0, currentPred = null;
  let maxRedStreak = 0, maxBlackStreak = 0;
  let prevPred = null;

  evalSubset.forEach(ev => {
    const pred = ev[`${comp}Prediction`];
    if (pred === 'RED' || pred === 'BLACK') {
      if (prevPred === null) {
        currentPred = pred;
        currentStreak = 1;
      } else if (prevPred === pred) {
        repeats++;
        currentStreak++;
      } else {
        switches++;
        currentStreak = 1;
        currentPred = pred;
      }
      if (pred === 'RED' && currentStreak > maxRedStreak) maxRedStreak = currentStreak;
      if (pred === 'BLACK' && currentStreak > maxBlackStreak) maxBlackStreak = currentStreak;
      prevPred = pred;
    }
  });

  const tot = switches + repeats;
  return {
    switches, repeats,
    switchRate: tot > 0 ? Math.round((switches / tot) * 10000) / 100 : 0,
    repeatRate: tot > 0 ? Math.round((repeats / tot) * 10000) / 100 : 0,
    maxRedStreak, maxBlackStreak
  };
}

// Signal calibration
function getSignalStats(evalSubset) {
  const signals = ['STRONG', 'MEDIUM', 'WEAK', 'NO_SIGNAL'];
  const res = {};
  signals.forEach(sig => {
    let opp = 0, hits = 0, misses = 0;
    evalSubset.forEach(ev => {
      if (ev.phase2Signal === sig) {
        opp++;
        if (ev.phase2Result === 'HIT') hits++;
        else if (ev.phase2Result === 'MISS') misses++;
      }
    });
    const issued = hits + misses;
    res[sig] = {
      opportunities: opp, issued, hits, misses,
      accuracy: issued > 0 ? Math.round((hits / issued) * 10000) / 100 : 0,
      coverage: Math.round((opp / evalSubset.length) * 10000) / 100
    };
  });
  return res;
}

// Margin calibration
function getMarginStats(evalSubset) {
  const buckets = [
    { name: '0.0 - 3.9', min: 0.0, max: 3.9 },
    { name: '4.0 - 7.9', min: 4.0, max: 7.9 },
    { name: '8.0 - 11.9', min: 8.0, max: 11.9 },
    { name: '12.0 - 17.9', min: 12.0, max: 17.9 },
    { name: '18.0+', min: 18.0, max: 999.0 }
  ];

  return buckets.map(b => {
    let count = 0, hits = 0, misses = 0, noSignal = 0;
    evalSubset.forEach(ev => {
      const cy = cycleMap.get(ev.predictionCycleId);
      const m = cy && cy.phase2Diagnostics ? cy.phase2Diagnostics.scoreMargin : 0;
      if (m >= b.min && m <= b.max) {
        count++;
        if (ev.phase2Result === 'HIT') hits++;
        else if (ev.phase2Result === 'MISS') misses++;
        else noSignal++;
      }
    });
    const issued = hits + misses;
    return {
      bucket: b.name, count, issued, hits, misses, noSignal,
      accuracy: issued > 0 ? Math.round((hits / issued) * 10000) / 100 : null
    };
  });
}

// Family agreement
function getAgreementStats(evalSubset) {
  const agrs = { 0: { count: 0, issued: 0, hits: 0, misses: 0 }, 1: { count: 0, issued: 0, hits: 0, misses: 0 }, 2: { count: 0, issued: 0, hits: 0, misses: 0 }, 3: { count: 0, issued: 0, hits: 0, misses: 0 }, 4: { count: 0, issued: 0, hits: 0, misses: 0 }, 5: { count: 0, issued: 0, hits: 0, misses: 0 } };
  evalSubset.forEach(ev => {
    const cy = cycleMap.get(ev.predictionCycleId);
    if (!cy || !cy.phase2Diagnostics) return;
    const a = Math.min(5, cy.phase2Diagnostics.independentFamilyAgreementCount || 0);
    agrs[a].count++;
    if (ev.phase2Result === 'HIT') { agrs[a].issued++; agrs[a].hits++; }
    else if (ev.phase2Result === 'MISS') { agrs[a].issued++; agrs[a].misses++; }
  });
  return agrs;
}

// Family Ablation Diagnostic
function getFamilyAblation(evalSubset) {
  const fams = {
    motif: { name: 'Motifs', preds: 0, hits: 0, misses: 0, agreementsWithP2: 0, p2Total: 0 },
    multiWindow: { name: 'Multi-Window', preds: 0, hits: 0, misses: 0, agreementsWithP2: 0, p2Total: 0 },
    transition: { name: 'Transition', preds: 0, hits: 0, misses: 0, agreementsWithP2: 0, p2Total: 0 },
    streak: { name: 'Streak', preds: 0, hits: 0, misses: 0, agreementsWithP2: 0, p2Total: 0 },
    regime: { name: 'Regime', preds: 0, hits: 0, misses: 0, agreementsWithP2: 0, p2Total: 0 }
  };

  evalSubset.forEach(ev => {
    const cy = cycleMap.get(ev.predictionCycleId);
    if (!cy || !cy.phase2Diagnostics) return;
    const d = cy.phase2Diagnostics;
    const act = ev.actualColor;
    const p2Pred = ev.phase2Prediction;

    // Motif direction
    let mDir = 'NEUTRAL';
    if (d.motifEvidence.evidenceContribution > 0.005) mDir = 'RED';
    else if (d.motifEvidence.evidenceContribution < -0.005) mDir = 'BLACK';
    if (mDir !== 'NEUTRAL') {
      fams.motif.preds++;
      if (act === mDir) fams.motif.hits++; else fams.motif.misses++;
      if (p2Pred === mDir) fams.motif.agreementsWithP2++;
    }

    // MW direction
    let mwDir = d.multiWindowEvidence.favoredColor;
    if (mwDir === 'RED' || mwDir === 'BLACK') {
      fams.multiWindow.preds++;
      if (act === mwDir) fams.multiWindow.hits++; else fams.multiWindow.misses++;
      if (p2Pred === mwDir) fams.multiWindow.agreementsWithP2++;
    }

    // Transition direction
    let trDir = 'NEUTRAL';
    if (d.transitionEvidence.transitionBias > 0.005) trDir = 'RED';
    else if (d.transitionEvidence.transitionBias < -0.005) trDir = 'BLACK';
    if (trDir !== 'NEUTRAL') {
      fams.transition.preds++;
      if (act === trDir) fams.transition.hits++; else fams.transition.misses++;
      if (p2Pred === trDir) fams.transition.agreementsWithP2++;
    }

    // Streak direction
    let stDir = 'NEUTRAL';
    const st = d.streakEvidence;
    if (st.currentStreakColor && st.currentRunLength > 0) {
      if (st.repeatTendency > 0.505) stDir = st.currentStreakColor;
      else if (st.switchTendency > 0.505) stDir = st.currentStreakColor === 'RED' ? 'BLACK' : 'RED';
    }
    if (stDir !== 'NEUTRAL') {
      fams.streak.preds++;
      if (act === stDir) fams.streak.hits++; else fams.streak.misses++;
      if (p2Pred === stDir) fams.streak.agreementsWithP2++;
    }

    // Regime direction
    let rgDir = 'NEUTRAL';
    if (d.regimeEvidence.detectedRegime === 'RED_DOMINANT') rgDir = 'RED';
    else if (d.regimeEvidence.detectedRegime === 'BLACK_DOMINANT') rgDir = 'BLACK';
    if (rgDir !== 'NEUTRAL') {
      fams.regime.preds++;
      if (act === rgDir) fams.regime.hits++; else fams.regime.misses++;
      if (p2Pred === rgDir) fams.regime.agreementsWithP2++;
    }

    if (p2Pred === 'RED' || p2Pred === 'BLACK') {
      Object.keys(fams).forEach(k => fams[k].p2Total++);
    }
  });

  const res = {};
  Object.keys(fams).forEach(k => {
    const f = fams[k];
    const acc = f.preds > 0 ? Math.round((f.hits / f.preds) * 10000) / 100 : 0;
    const p2AgreementRate = f.p2Total > 0 ? Math.round((f.agreementsWithP2 / f.p2Total) * 10000) / 100 : 0;
    res[k] = { ...f, accuracy: acc, p2AgreementRate };
  });
  return res;
}

// Window divergence
function getWindowDivergence(evalSubset) {
  const winSizes = ['w5', 'w10', 'w20', 'w30', 'w50', 'w100', 'full'];
  const winStats = {};
  winSizes.forEach(w => winStats[w] = { redLeans: 0, blackLeans: 0, neutral: 0, hits: 0, misses: 0 });
  let div10_50 = { count: 0, shortWon: 0, longWon: 0, zeroCount: 0 };
  let div20_100 = { count: 0, shortWon: 0, longWon: 0, zeroCount: 0 };

  evalSubset.forEach(ev => {
    const cy = cycleMap.get(ev.predictionCycleId);
    if (!cy || !cy.phase2Diagnostics) return;
    const mw = cy.phase2Diagnostics.multiWindowEvidence.windows;
    const actual = ev.actualColor;

    winSizes.forEach(w => {
      if (mw[w]) {
        const { redShare, blackShare } = mw[w];
        let lean = 'NEUTRAL';
        if (redShare > blackShare) lean = 'RED';
        else if (blackShare > redShare) lean = 'BLACK';
        if (lean === 'RED') winStats[w].redLeans++;
        else if (lean === 'BLACK') winStats[w].blackLeans++;
        else winStats[w].neutral++;
        if (lean !== 'NEUTRAL') {
          if (actual === lean) winStats[w].hits++;
          else winStats[w].misses++;
        }
      }
    });

    if (mw.w10 && mw.w50) {
      const l10 = mw.w10.redShare > mw.w10.blackShare ? 'RED' : mw.w10.blackShare > mw.w10.redShare ? 'BLACK' : 'NEUTRAL';
      const l50 = mw.w50.redShare > mw.w50.blackShare ? 'RED' : mw.w50.blackShare > mw.w50.redShare ? 'BLACK' : 'NEUTRAL';
      if (l10 !== 'NEUTRAL' && l50 !== 'NEUTRAL' && l10 !== l50) {
        div10_50.count++;
        if (actual === 'ZERO') div10_50.zeroCount++;
        else if (actual === l10) div10_50.shortWon++;
        else if (actual === l50) div10_50.longWon++;
      }
    }

    if (mw.w20 && mw.w100) {
      const l20 = mw.w20.redShare > mw.w20.blackShare ? 'RED' : mw.w20.blackShare > mw.w20.redShare ? 'BLACK' : 'NEUTRAL';
      const l100 = mw.w100.redShare > mw.w100.blackShare ? 'RED' : mw.w100.blackShare > mw.w100.redShare ? 'BLACK' : 'NEUTRAL';
      if (l20 !== 'NEUTRAL' && l100 !== 'NEUTRAL' && l20 !== l100) {
        div20_100.count++;
        if (actual === 'ZERO') div20_100.zeroCount++;
        else if (actual === l20) div20_100.shortWon++;
        else if (actual === l100) div20_100.longWon++;
      }
    }
  });

  return { windows: winStats, div10_50, div20_100 };
}

// Motifs, transitions, streaks, regimes
function getDynamics(evalSubset) {
  const motifs = {};
  const trans = { 'R->R': 0, 'R->B': 0, 'B->R': 0, 'B->B': 0, 'R->0': 0, 'B->0': 0, '0->R': 0, '0->B': 0, '0->0': 0 };
  const streaks = { 1: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, 2: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, 3: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, 4: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, '5+': { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 } };
  const regimes = {};

  evalSubset.forEach(ev => {
    const cy = cycleMap.get(ev.predictionCycleId);
    if (!cy || !cy.phase2Diagnostics) return;
    const d = cy.phase2Diagnostics;

    const m = d.motifEvidence.matchedMotif;
    if (m) motifs[m] = (motifs[m] || 0) + 1;

    const prevEv = evals.find(e => e.spinNumber === ev.spinNumber - 1);
    const prevColor = prevEv ? prevEv.actualColor : 'ZERO';
    const curColor = ev.actualColor;
    const transKey = `${prevColor === 'RED' ? 'R' : prevColor === 'BLACK' ? 'B' : '0'}->${curColor === 'RED' ? 'R' : curColor === 'BLACK' ? 'B' : '0'}`;
    trans[transKey] = (trans[transKey] || 0) + 1;

    const st = d.streakEvidence;
    const len = st.currentRunLength >= 5 ? '5+' : (st.currentRunLength >= 1 ? st.currentRunLength : 1);
    streaks[len].occurrences++;
    if (curColor === st.currentStreakColor) streaks[len].continued++;
    else streaks[len].reversed++;
    if (ev.phase2Result === 'HIT') { streaks[len].p2Issued++; streaks[len].p2Hits++; }
    else if (ev.phase2Result === 'MISS') { streaks[len].p2Issued++; streaks[len].p2Miss++; }

    const reg = d.activeRegime || 'UNKNOWN';
    if (!regimes[reg]) regimes[reg] = { opportunities: 0, p1Issued: 0, p1Hits: 0, p1Miss: 0, b50Issued: 0, b50Hits: 0, b50Miss: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0, p2NoSig: 0 };
    regimes[reg].opportunities++;
    if (ev.phase1Result === 'HIT') { regimes[reg].p1Issued++; regimes[reg].p1Hits++; }
    else if (ev.phase1Result === 'MISS') { regimes[reg].p1Issued++; regimes[reg].p1Miss++; }
    if (ev.baseline50Result === 'HIT') { regimes[reg].b50Issued++; regimes[reg].b50Hits++; }
    else if (ev.baseline50Result === 'MISS') { regimes[reg].b50Issued++; regimes[reg].b50Miss++; }
    if (ev.phase2Result === 'HIT') { regimes[reg].p2Issued++; regimes[reg].p2Hits++; }
    else if (ev.phase2Result === 'MISS') { regimes[reg].p2Issued++; regimes[reg].p2Miss++; }
    else regimes[reg].p2NoSig++;
  });

  return { motifs, trans, streaks, regimes };
}

// Model Redundancy (Head to Head)
function getH2H(evalSubset, compA, compB) {
  let bothIssued = 0, bothHit = 0, onlyAHit = 0, onlyBHit = 0, bothMiss = 0, samePred = 0, oppPred = 0;
  evalSubset.forEach(ev => {
    const pA = ev[`${compA}Prediction`], rA = ev[`${compA}Result`];
    const pB = ev[`${compB}Prediction`], rB = ev[`${compB}Result`];
    if ((pA === 'RED' || pA === 'BLACK') && (pB === 'RED' || pB === 'BLACK')) {
      bothIssued++;
      if (pA === pB) samePred++; else oppPred++;
      if (rA === 'HIT' && rB === 'HIT') bothHit++;
      else if (rA === 'HIT' && rB === 'MISS') onlyAHit++;
      else if (rA === 'MISS' && rB === 'HIT') onlyBHit++;
      else if (rA === 'MISS' && rB === 'MISS') bothMiss++;
    }
  });
  return {
    bothIssued, bothHit, onlyAHit, onlyBHit, bothMiss, samePred, oppPred,
    samePredPct: bothIssued > 0 ? Math.round((samePred / bothIssued) * 10000) / 100 : 0,
    oppPredPct: bothIssued > 0 ? Math.round((oppPred / bothIssued) * 10000) / 100 : 0
  };
}

// Color counts
function getColorCounts(evalSubset) {
  let red = 0, black = 0, zero = 0;
  evalSubset.forEach(ev => {
    if (ev.actualColor === 'RED') red++;
    else if (ev.actualColor === 'BLACK') black++;
    else zero++;
  });
  return { red, black, zero, total: evalSubset.length };
}

// Hit/miss streaks
function getHitMissStreaks(evalSubset, comp) {
  let curType = null, curLen = 0, maxHit = 0, maxMiss = 0;
  evalSubset.forEach(ev => {
    const res = ev[`${comp}Result`];
    if (res === 'HIT' || res === 'MISS') {
      if (curType === null) { curType = res; curLen = 1; }
      else if (curType === res) { curLen++; }
      else { curType = res; curLen = 1; }
      if (curType === 'HIT' && curLen > maxHit) maxHit = curLen;
      if (curType === 'MISS' && curLen > maxMiss) maxMiss = curLen;
    }
  });
  return { maxHit, maxMiss, currentStreak: `${curLen} ${curType}` };
}

// Flat bet simulation
function getSim(evalSubset, comp) {
  const start = 4000;
  let cur = start, peak = start, trough = start, maxDD = 0, bets = 0, wins = 0, losses = 0;
  let curLosingStreak = 0, maxLosingStreak = 0;

  evalSubset.forEach(ev => {
    const res = ev[`${comp}Result`];
    if (res === 'HIT') {
      bets++; wins++; cur += 100; curLosingStreak = 0;
    } else if (res === 'MISS') {
      bets++; losses++; cur -= 100; curLosingStreak++;
      if (curLosingStreak > maxLosingStreak) maxLosingStreak = curLosingStreak;
    }
    if (cur > peak) peak = cur;
    if (cur < trough) trough = cur;
    const dd = peak - cur;
    if (dd > maxDD) maxDD = dd;
  });

  return {
    bets, wins, losses,
    endingBankroll: cur,
    netPL: cur - start,
    peakBankroll: peak,
    troughBankroll: trough,
    maxDrawdown: maxDD,
    maxLosingStreak
  };
}

// Chronological Blocks (1-25, 26-50, 51-75, 76-100, 101-125, 126-150, 151-175, 176-200)
const blockRanges = [
  { name: 'Spins 1-25', start: 1, end: 25 },
  { name: 'Spins 26-50', start: 26, end: 50 },
  { name: 'Spins 51-75', start: 51, end: 75 },
  { name: 'Spins 76-100', start: 76, end: 100 },
  { name: 'Spins 101-125', start: 101, end: 125 },
  { name: 'Spins 126-150', start: 126, end: 150 },
  { name: 'Spins 151-175', start: 151, end: 175 },
  { name: 'Spins 176-200', start: 176, end: 200 }
];

const blocks = blockRanges.map(b => {
  const sub = evals.filter(e => e.spinNumber >= b.start && e.spinNumber <= b.end);
  const getS = (c) => {
    let hits = 0, misses = 0;
    sub.forEach(e => {
      const r = e[`${c}Result`];
      if (r === 'HIT') hits++;
      else if (r === 'MISS') misses++;
    });
    const issued = hits + misses;
    return {
      issued, hits, misses,
      accuracy: issued > 0 ? Math.round((hits / issued) * 10000) / 100 : 0,
      coverage: Math.round((issued / sub.length) * 10000) / 100
    };
  };
  return {
    block: b.name,
    totalSpins: sub.length,
    phase1: getS('phase1'),
    baseline50: getS('baseline50'),
    phase2: getS('phase2')
  };
});

// Zero audit across all 200 spins
const zeroAudit = evals.filter(e => e.actualColor === 'ZERO').map(e => ({
  spinNumber: e.spinNumber,
  actualPocket: e.actualPocket,
  phase1Prediction: e.phase1Prediction,
  phase1Result: e.phase1Result,
  baseline50Prediction: e.baseline50Prediction,
  baseline50Result: e.baseline50Result,
  phase2Prediction: e.phase2Prediction,
  phase2Result: e.phase2Result
}));

const auditData = {
  metadata: {
    runId: run.id,
    engineVersion: run.engineVersion,
    configHash: run.configHash,
    isConfigLocked: run.isConfigLocked,
    startingHistoryLength: run.startingHistoryLength,
    totalPersistedSpins: spins.length,
    latestSettledSpin: evals[evals.length - 1].spinNumber,
    totalEvaluations: evals.length,
    totalCycles: cycles.length,
    pendingCycleTargetSpin: cycles[cycles.length - 1].spinNumber
  },
  holdoutIntegrity: {
    trustedCount: trustedC,
    unverifiableCount: unverifiableC,
    corruptedCount: corruptedC,
    records: holdoutIntegrity
  },
  windows,
  inertia: {
    windowC: { phase1: getInertia(evalsC, 'phase1'), baseline50: getInertia(evalsC, 'baseline50'), phase2: getInertia(evalsC, 'phase2') },
    windowD: { phase1: getInertia(evalsD, 'phase1'), baseline50: getInertia(evalsD, 'baseline50'), phase2: getInertia(evalsD, 'phase2') }
  },
  signalCalibration: {
    windowC: getSignalStats(evalsC),
    windowD: getSignalStats(evalsD)
  },
  marginCalibration: {
    windowC: getMarginStats(evalsC),
    windowD: getMarginStats(evalsD)
  },
  familyAgreement: {
    windowC: getAgreementStats(evalsC),
    windowD: getAgreementStats(evalsD)
  },
  familyAblation: {
    windowC: getFamilyAblation(evalsC),
    windowD: getFamilyAblation(evalsD)
  },
  windowDivergence: {
    windowC: getWindowDivergence(evalsC),
    windowD: getWindowDivergence(evalsD)
  },
  dynamics: {
    windowC: getDynamics(evalsC),
    windowD: getDynamics(evalsD)
  },
  modelRedundancy: {
    p2_vs_p1: getH2H(evalsD, 'phase2', 'phase1'),
    p2_vs_b50: getH2H(evalsD, 'phase2', 'baseline50'),
    p1_vs_b50: getH2H(evalsD, 'phase1', 'baseline50')
  },
  colorCounts: {
    windowA: getColorCounts(evalsA),
    windowB: getColorCounts(evalsB),
    windowC: getColorCounts(evalsC),
    windowD: getColorCounts(evalsD)
  },
  chronologicalBlocks: blocks,
  hitMissStreaks: {
    windowC: { phase1: getHitMissStreaks(evalsC, 'phase1'), baseline50: getHitMissStreaks(evalsC, 'baseline50'), phase2: getHitMissStreaks(evalsC, 'phase2') },
    windowD: { phase1: getHitMissStreaks(evalsD, 'phase1'), baseline50: getHitMissStreaks(evalsD, 'baseline50'), phase2: getHitMissStreaks(evalsD, 'phase2') }
  },
  zeroAudit,
  simulation: {
    windowC: { phase1: getSim(evalsC, 'phase1'), baseline50: getSim(evalsC, 'baseline50'), phase2: getSim(evalsC, 'phase2') },
    windowD: { phase1: getSim(evalsD, 'phase1'), baseline50: getSim(evalsD, 'baseline50'), phase2: getSim(evalsD, 'phase2') }
  }
};

fs.writeFileSync(path.join(__dirname, 'final_200_computed_metrics.json'), JSON.stringify(auditData, null, 2));
console.log('Saved final_200_computed_metrics.json successfully.');
