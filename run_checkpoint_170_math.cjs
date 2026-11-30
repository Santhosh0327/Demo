const fs = require('fs');
const path = require('path');

const rawData = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw-color-p2-checkpoint-170.json'), 'utf8'));
const { tables, localStorage: ls } = rawData;
const run = tables.colorP2ValidationRuns[0];
const cycles = tables.colorP2PredictionCycles.sort((a, b) => a.spinNumber - b.spinNumber);
const evals = tables.colorP2Evaluations.sort((a, b) => a.spinNumber - b.spinNumber);
const spins = tables.spins.sort((a, b) => a.index - b.index);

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
      hash = hash & hash; // Convert to 32bit integer
    }
  }
  return `h_${spinArray.length}_${Math.abs(hash).toString(36)}`;
}

// 1. INTEGRITY AUDIT FOR #108 ONWARD (and overall)
let trustedCountExt = 0;
let unverifiableCountExt = 0;
let corruptedCountExt = 0;
const extIntegrityDetails = [];

const evalsExt = evals.filter(e => e.spinNumber >= 108);

for (let i = 0; i < evalsExt.length; i++) {
  const ev = evalsExt[i];
  const spinNum = ev.spinNumber;
  const cy = cycles.find(c => c.spinNumber === spinNum);
  const nextCy = cycles.find(c => c.spinNumber === spinNum + 1);
  const spinItem = spins[run.startingHistoryLength + spinNum - 1];

  let trusted = true;
  const issues = [];

  if (!cy) { trusted = false; issues.push('Missing prediction cycle'); }
  if (!spinItem) { trusted = false; issues.push('Missing underlying spin'); }
  else if (parseInt(spinItem.number, 10) !== ev.actualPocket) {
    trusted = false;
    issues.push(`Pocket mismatch: spinItem=${spinItem.number}, ev=${ev.actualPocket}`);
  }

  if (cy) {
    if (cy.createdAt > ev.settledAt) { trusted = false; issues.push('Cycle createdAt > eval settledAt'); }
    if (nextCy && ev.settledAt > nextCy.createdAt) { trusted = false; issues.push('Eval settledAt > nextCycle createdAt'); }
    const expHistLen = run.startingHistoryLength + spinNum - 1;
    if (cy.historyLength !== expHistLen) { trusted = false; issues.push(`Hist len mismatch: cy=${cy.historyLength}, exp=${expHistLen}`); }
    const expHash = computeHistoryHash(spins.slice(0, expHistLen));
    if (cy.historyHash !== expHash) { trusted = false; issues.push(`Hist hash mismatch: cy=${cy.historyHash}, exp=${expHash}`); }
    if (ev.predictionCycleId !== cy.id) { trusted = false; issues.push('Cycle ID mismatch'); }
  }

  const expectedColor = getPocketColor(ev.actualPocket);
  if (ev.actualColor !== expectedColor) { trusted = false; issues.push('Color mapping mismatch'); }

  ['phase1', 'baseline50', 'phase2'].forEach(comp => {
    const pred = ev[`${comp}Prediction`];
    const res = ev[`${comp}Result`];
    let expRes = 'NOT_EVALUATED';
    if (pred === 'RED' || pred === 'BLACK') {
      if (expectedColor === 'ZERO') expRes = 'MISS';
      else if (pred === expectedColor) expRes = 'HIT';
      else expRes = 'MISS';
    }
    if (res !== expRes) { trusted = false; issues.push(`${comp} result mismatch`); }
  });

  if (trusted) trustedCountExt++;
  else corruptedCountExt++;

  extIntegrityDetails.push({
    spinNumber: spinNum,
    actualPocket: ev.actualPocket,
    actualColor: ev.actualColor,
    classification: trusted ? 'TRUSTED' : 'CORRUPTED',
    issues
  });
}

console.log(`Integrity #108+: ${trustedCountExt} TRUSTED, ${unverifiableCountExt} UNVERIFIABLE, ${corruptedCountExt} CORRUPTED`);

// Helper math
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

// 2. WINDOW STATS CALCULATOR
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
    redPred,
    redHits,
    redMisses,
    redAcc: redPred > 0 ? Math.round((redHits / redPred) * 10000) / 100 : 0,
    blackPred,
    blackHits,
    blackMisses,
    blackAcc: blackPred > 0 ? Math.round((blackHits / blackPred) * 10000) / 100 : 0,
    redShareIssued: issued > 0 ? Math.round((redPred / issued) * 10000) / 100 : 0,
    blackShareIssued: issued > 0 ? Math.round((blackPred / issued) * 10000) / 100 : 0,
    noSignalPct: totalOpp > 0 ? Math.round((noSignal / totalOpp) * 10000) / 100 : 0
  };
}

const evalsA = evals.filter(e => e.spinNumber >= 1 && e.spinNumber <= 107);
const evalsB_63 = evals.filter(e => e.spinNumber >= 108 && e.spinNumber <= 170);
const evalsB_latest = evals.filter(e => e.spinNumber >= 108);
const evalsC_170 = evals.filter(e => e.spinNumber >= 1 && e.spinNumber <= 170);
const evalsC_latest = evals;

console.log(`Window sizes: A (1-107)=${evalsA.length}, B (108-170)=${evalsB_63.length}, B (108-${evals[evals.length-1].spinNumber})=${evalsB_latest.length}, C (1-170)=${evalsC_170.length}, C (1-${evals[evals.length-1].spinNumber})=${evalsC_latest.length}`);

const scoreboards = {
  windowA_1_107: {
    phase1: getWindowStats(evalsA, 'phase1'),
    baseline50: getWindowStats(evalsA, 'baseline50'),
    phase2: getWindowStats(evalsA, 'phase2')
  },
  windowB_108_170: {
    phase1: getWindowStats(evalsB_63, 'phase1'),
    baseline50: getWindowStats(evalsB_63, 'baseline50'),
    phase2: getWindowStats(evalsB_63, 'phase2')
  },
  windowB_108_latest: {
    phase1: getWindowStats(evalsB_latest, 'phase1'),
    baseline50: getWindowStats(evalsB_latest, 'baseline50'),
    phase2: getWindowStats(evalsB_latest, 'phase2')
  },
  windowC_1_170: {
    phase1: getWindowStats(evalsC_170, 'phase1'),
    baseline50: getWindowStats(evalsC_170, 'baseline50'),
    phase2: getWindowStats(evalsC_170, 'phase2')
  },
  windowC_1_latest: {
    phase1: getWindowStats(evalsC_latest, 'phase1'),
    baseline50: getWindowStats(evalsC_latest, 'baseline50'),
    phase2: getWindowStats(evalsC_latest, 'phase2')
  }
};

console.log('--- SCOREBOARDS (Phase-2) ---');
console.log('A (1-107):', scoreboards.windowA_1_107.phase2);
console.log('B (108-170):', scoreboards.windowB_108_170.phase2);
console.log('B (108-latest):', scoreboards.windowB_108_latest.phase2);
console.log('C (1-latest):', scoreboards.windowC_1_latest.phase2);

// 3. INERTIA CALCULATOR FOR A SUBSET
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
    switches,
    repeats,
    switchRate: tot > 0 ? Math.round((switches / tot) * 10000) / 100 : 0,
    repeatRate: tot > 0 ? Math.round((repeats / tot) * 10000) / 100 : 0,
    maxRedStreak,
    maxBlackStreak
  };
}

// 4. SIGNAL CALIBRATION FOR B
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
      opportunities: opp,
      issued,
      hits,
      misses,
      accuracy: issued > 0 ? Math.round((hits / issued) * 10000) / 100 : 0,
      coverage: Math.round((opp / evalSubset.length) * 10000) / 100
    };
  });
  return res;
}

// 5. MARGIN CALIBRATION FOR B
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
      const cy = cycles.find(c => c.spinNumber === ev.spinNumber);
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
      bucket: b.name,
      count,
      issued,
      hits,
      misses,
      noSignal,
      accuracy: issued > 0 ? Math.round((hits / issued) * 10000) / 100 : null
    };
  });
}

// 6. FAMILY AGREEMENT FOR B
function getAgreementStats(evalSubset) {
  const agrs = { 0: { count: 0, issued: 0, hits: 0, misses: 0 }, 1: { count: 0, issued: 0, hits: 0, misses: 0 }, 2: { count: 0, issued: 0, hits: 0, misses: 0 }, 3: { count: 0, issued: 0, hits: 0, misses: 0 }, 4: { count: 0, issued: 0, hits: 0, misses: 0 }, 5: { count: 0, issued: 0, hits: 0, misses: 0 } };
  evalSubset.forEach(ev => {
    const cy = cycles.find(c => c.spinNumber === ev.spinNumber);
    if (!cy || !cy.phase2Diagnostics) return;
    const a = Math.min(5, cy.phase2Diagnostics.independentFamilyAgreementCount || 0);
    agrs[a].count++;
    if (ev.phase2Result === 'HIT') { agrs[a].issued++; agrs[a].hits++; }
    else if (ev.phase2Result === 'MISS') { agrs[a].issued++; agrs[a].misses++; }
  });
  return agrs;
}

// 7. WINDOW DIVERGENCE FOR B
function getWindowDivergence(evalSubset) {
  const winSizes = ['w5', 'w10', 'w20', 'w30', 'w50', 'w100', 'full'];
  const winStats = {};
  winSizes.forEach(w => winStats[w] = { redLeans: 0, blackLeans: 0, neutral: 0, hits: 0, misses: 0 });
  let div10_50 = { count: 0, shortWon: 0, longWon: 0, zeroCount: 0 };
  let div20_100 = { count: 0, shortWon: 0, longWon: 0, zeroCount: 0 };

  evalSubset.forEach(ev => {
    const cy = cycles.find(c => c.spinNumber === ev.spinNumber);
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

// 8. MOTIF / TRANSITION / STREAK / REGIME FOR B
function getDynamics(evalSubset) {
  const motifs = {};
  const trans = { 'R->R': 0, 'R->B': 0, 'B->R': 0, 'B->B': 0, 'R->0': 0, 'B->0': 0, '0->R': 0, '0->B': 0, '0->0': 0 };
  const streaks = { 1: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, 2: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, 3: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, 4: { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 }, '5+': { occurrences: 0, continued: 0, reversed: 0, p2Issued: 0, p2Hits: 0, p2Miss: 0 } };
  const regimes = {};

  for (let i = 0; i < evalSubset.length; i++) {
    const ev = evalSubset[i];
    const cy = cycles.find(c => c.spinNumber === ev.spinNumber);
    if (!cy || !cy.phase2Diagnostics) continue;
    const d = cy.phase2Diagnostics;

    // Motif
    const m = d.motifEvidence.matchedMotif;
    if (m) {
      motifs[m] = (motifs[m] || 0) + 1;
    }

    // Transition
    const prevSpin = spins[run.startingHistoryLength + ev.spinNumber - 2];
    const prevColor = prevSpin ? getPocketColor(prevSpin.number) : 'ZERO';
    const curColor = ev.actualColor;
    const transKey = `${prevColor === 'RED' ? 'R' : prevColor === 'BLACK' ? 'B' : '0'}->${curColor === 'RED' ? 'R' : curColor === 'BLACK' ? 'B' : '0'}`;
    trans[transKey] = (trans[transKey] || 0) + 1;

    // Streak
    const st = d.streakEvidence;
    const len = st.currentRunLength >= 5 ? '5+' : (st.currentRunLength >= 1 ? st.currentRunLength : 1);
    streaks[len].occurrences++;
    if (curColor === st.currentStreakColor) streaks[len].continued++;
    else streaks[len].reversed++;
    if (ev.phase2Result === 'HIT') { streaks[len].p2Issued++; streaks[len].p2Hits++; }
    else if (ev.phase2Result === 'MISS') { streaks[len].p2Issued++; streaks[len].p2Miss++; }

    // Regime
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
  }

  return { motifs, trans, streaks, regimes };
}

// 9. COLOR COUNTS
function getColorCounts(evalSubset) {
  let red = 0, black = 0, zero = 0;
  evalSubset.forEach(ev => {
    if (ev.actualColor === 'RED') red++;
    else if (ev.actualColor === 'BLACK') black++;
    else zero++;
  });
  return { red, black, zero, total: evalSubset.length };
}

// 10. HIT/MISS STREAKS
function getHitMissStreaks(evalSubset, comp) {
  let curType = null, curLen = 0;
  let maxHit = 0, maxMiss = 0;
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

// 11. HEAD TO HEAD FOR B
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
  return { bothIssued, bothHit, onlyAHit, onlyBHit, bothMiss, samePred, oppPred, samePredPct: bothIssued > 0 ? Math.round((samePred / bothIssued) * 10000) / 100 : 0 };
}

// 12. FLAT BET SIMULATION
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

// 13. BLOCK ANALYSIS (1-25, 26-50, 51-75, 76-100, 101-125, 126-150, 151-170, 151-176)
const blockRanges = [
  { name: 'Spins 1-25', start: 1, end: 25 },
  { name: 'Spins 26-50', start: 26, end: 50 },
  { name: 'Spins 51-75', start: 51, end: 75 },
  { name: 'Spins 76-100', start: 76, end: 100 },
  { name: 'Spins 101-125', start: 101, end: 125 },
  { name: 'Spins 126-150', start: 126, end: 150 },
  { name: 'Spins 151-170', start: 151, end: 170 },
  { name: 'Spins 151-176 (Full)', start: 151, end: 176 }
];

const blockResults = blockRanges.map(b => {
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

console.log('--- BLOCKS ---', JSON.stringify(blockResults, null, 2));

const fullCheckpointData = {
  boundary: {
    runId: run.id,
    engineVersion: run.engineVersion,
    configHash: run.configHash,
    isConfigLocked: run.isConfigLocked,
    startingHistoryLength: run.startingHistoryLength,
    totalPersistedSpins: spins.length,
    latestSettledSpin: evals[evals.length - 1].spinNumber,
    windowA_range: '1-107',
    windowB_range_63: '108-170',
    windowB_range_full: `108-${evals[evals.length - 1].spinNumber}`,
    pendingCycleTarget: cycles[cycles.length - 1].spinNumber
  },
  integrityExtension: {
    trusted: trustedCountExt,
    unverifiable: unverifiableCountExt,
    corrupted: corruptedCountExt,
    details: extIntegrityDetails
  },
  scoreboards,
  inertia: {
    windowA: { phase1: getInertia(evalsA, 'phase1'), baseline50: getInertia(evalsA, 'baseline50'), phase2: getInertia(evalsA, 'phase2') },
    windowB_63: { phase1: getInertia(evalsB_63, 'phase1'), baseline50: getInertia(evalsB_63, 'baseline50'), phase2: getInertia(evalsB_63, 'phase2') },
    windowB_latest: { phase1: getInertia(evalsB_latest, 'phase1'), baseline50: getInertia(evalsB_latest, 'baseline50'), phase2: getInertia(evalsB_latest, 'phase2') },
    windowC_latest: { phase1: getInertia(evalsC_latest, 'phase1'), baseline50: getInertia(evalsC_latest, 'baseline50'), phase2: getInertia(evalsC_latest, 'phase2') }
  },
  signalCalibration: {
    windowA: getSignalStats(evalsA),
    windowB_63: getSignalStats(evalsB_63),
    windowB_latest: getSignalStats(evalsB_latest),
    windowC_latest: getSignalStats(evalsC_latest)
  },
  marginCalibration: {
    windowA: getMarginStats(evalsA),
    windowB_63: getMarginStats(evalsB_63),
    windowB_latest: getMarginStats(evalsB_latest),
    windowC_latest: getMarginStats(evalsC_latest)
  },
  familyAgreement: {
    windowA: getAgreementStats(evalsA),
    windowB_63: getAgreementStats(evalsB_63),
    windowB_latest: getAgreementStats(evalsB_latest),
    windowC_latest: getAgreementStats(evalsC_latest)
  },
  windowDivergence: {
    windowA: getWindowDivergence(evalsA),
    windowB_63: getWindowDivergence(evalsB_63),
    windowB_latest: getWindowDivergence(evalsB_latest),
    windowC_latest: getWindowDivergence(evalsC_latest)
  },
  dynamics: {
    windowB_63: getDynamics(evalsB_63),
    windowB_latest: getDynamics(evalsB_latest)
  },
  colorCounts: {
    windowA: getColorCounts(evalsA),
    windowB_63: getColorCounts(evalsB_63),
    windowB_latest: getColorCounts(evalsB_latest),
    windowC_170: getColorCounts(evalsC_170),
    windowC_latest: getColorCounts(evalsC_latest)
  },
  hitMissStreaks: {
    windowB_latest: {
      phase1: getHitMissStreaks(evalsB_latest, 'phase1'),
      baseline50: getHitMissStreaks(evalsB_latest, 'baseline50'),
      phase2: getHitMissStreaks(evalsB_latest, 'phase2')
    },
    windowC_latest: {
      phase1: getHitMissStreaks(evalsC_latest, 'phase1'),
      baseline50: getHitMissStreaks(evalsC_latest, 'baseline50'),
      phase2: getHitMissStreaks(evalsC_latest, 'phase2')
    }
  },
  headToHead: {
    windowB_63: {
      p2_vs_p1: getH2H(evalsB_63, 'phase2', 'phase1'),
      p2_vs_b50: getH2H(evalsB_63, 'phase2', 'baseline50'),
      p1_vs_b50: getH2H(evalsB_63, 'phase1', 'baseline50')
    },
    windowB_latest: {
      p2_vs_p1: getH2H(evalsB_latest, 'phase2', 'phase1'),
      p2_vs_b50: getH2H(evalsB_latest, 'phase2', 'baseline50'),
      p1_vs_b50: getH2H(evalsB_latest, 'phase1', 'baseline50')
    }
  },
  simulation: {
    windowB_63: {
      phase1: getSim(evalsB_63, 'phase1'),
      baseline50: getSim(evalsB_63, 'baseline50'),
      phase2: getSim(evalsB_63, 'phase2')
    },
    windowB_latest: {
      phase1: getSim(evalsB_latest, 'phase1'),
      baseline50: getSim(evalsB_latest, 'baseline50'),
      phase2: getSim(evalsB_latest, 'phase2')
    },
    windowC_latest: {
      phase1: getSim(evalsC_latest, 'phase1'),
      baseline50: getSim(evalsC_latest, 'baseline50'),
      phase2: getSim(evalsC_latest, 'phase2')
    }
  },
  blocks: blockResults
};

fs.writeFileSync(path.join(__dirname, 'checkpoint_170_metrics.json'), JSON.stringify(fullCheckpointData, null, 2));
console.log('Saved checkpoint_170_metrics.json successfully.');
