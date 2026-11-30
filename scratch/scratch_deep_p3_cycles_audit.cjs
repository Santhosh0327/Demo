const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];

console.log('=== DEEP MATHEMATICAL AUDIT OF P3 PREDICTION CYCLES ===\n');

let totalCycles = p3CyclesAll.length;
let favoredRedCount = 0;
let favoredBlackCount = 0;
let predictedRedCount = 0;
let predictedBlackCount = 0;
let predictedNoSignalCount = 0;

let redGatedReasons = {
  historyBelow50: 0,
  marginBelow04: 0,
  agreementBelow2: 0,
  uncertaintyAbove40: 0,
};

let blackGatedReasons = {
  historyBelow50: 0,
  marginBelow04: 0,
  agreementBelow2: 0,
  uncertaintyAbove40: 0,
};

p3CyclesAll.forEach(c => {
  const p3 = c.phase3Output;
  if (!p3) return;

  const favored = p3.pRed >= 0.5 ? 'RED' : 'BLACK';
  if (favored === 'RED') favoredRedCount++;
  else favoredBlackCount++;

  if (p3.predictedColor === 'RED') predictedRedCount++;
  else if (p3.predictedColor === 'BLACK') predictedBlackCount++;
  else predictedNoSignalCount++;

  const margin = Math.abs(p3.pRed - 0.5);
  const hist = c.historyLength;
  const agreement = p3.effectiveIndependentEvidenceCount;
  const uncert = p3.uncertainty;

  if (p3.predictedColor === 'NO_SIGNAL') {
    if (favored === 'RED') {
      if (hist < 50) redGatedReasons.historyBelow50++;
      if (margin < 0.04) redGatedReasons.marginBelow04++;
      if (agreement < 2) redGatedReasons.agreementBelow2++;
      if (uncert > 0.40) redGatedReasons.uncertaintyAbove40++;
    } else {
      if (hist < 50) blackGatedReasons.historyBelow50++;
      if (margin < 0.04) blackGatedReasons.marginBelow04++;
      if (agreement < 2) blackGatedReasons.agreementBelow2++;
      if (uncert > 0.40) blackGatedReasons.uncertaintyAbove40++;
    }
  }
});

console.log(`Total Cycles Audited: ${totalCycles}`);
console.log(`Favored Direction before gating:`);
console.log(`  RED favored (pRed >= 0.5):   ${favoredRedCount} (${(favoredRedCount / totalCycles * 100).toFixed(1)}%)`);
console.log(`  BLACK favored (pRed < 0.5):  ${favoredBlackCount} (${(favoredBlackCount / totalCycles * 100).toFixed(1)}%)`);
console.log(`Final Predicted Color after gating:`);
console.log(`  RED:       ${predictedRedCount}`);
console.log(`  BLACK:     ${predictedBlackCount}`);
console.log(`  NO_SIGNAL: ${predictedNoSignalCount}`);

console.log('\nWhy RED-favored cycles were gated to NO_SIGNAL (total gated: ' + (favoredRedCount - predictedRedCount) + '):');
console.log(redGatedReasons);

console.log('\nWhy BLACK-favored cycles were gated to NO_SIGNAL (total gated: ' + (favoredBlackCount - predictedBlackCount) + '):');
console.log(blackGatedReasons);

console.log('\n=== BREAKDOWN BY RUN FOR RUNS #4, #5, #9, #10 ===');
[4, 5, 9, 10].forEach(runNum => {
  const r = p3Runs[runNum - 1];
  if (!r) return;
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);
  let redFav = 0, blackFav = 0, pRed = 0, pBlack = 0, pNoSig = 0;
  let pRedArr = [];
  cycles.forEach(c => {
    const o = c.phase3Output;
    if (o.pRed >= 0.5) redFav++; else blackFav++;
    if (o.predictedColor === 'RED') pRed++;
    else if (o.predictedColor === 'BLACK') pBlack++;
    else pNoSig++;
    pRedArr.push(o.pRed);
  });
  const avgPRed = pRedArr.length ? (pRedArr.reduce((a, b) => a + b, 0) / pRedArr.length).toFixed(4) : 'N/A';
  const minPRed = pRedArr.length ? Math.min(...pRedArr).toFixed(4) : 'N/A';
  const maxPRed = pRedArr.length ? Math.max(...pRedArr).toFixed(4) : 'N/A';
  console.log(`Run #${runNum} (${r.id}):`);
  console.log(`  Cycles: ${cycles.length} | Avg pRed: ${avgPRed} [min: ${minPRed}, max: ${maxPRed}]`);
  console.log(`  Favored -> RED: ${redFav}, BLACK: ${blackFav}`);
  console.log(`  Predicted -> RED: ${pRed}, BLACK: ${pBlack}, NO_SIGNAL: ${pNoSig}`);
});
