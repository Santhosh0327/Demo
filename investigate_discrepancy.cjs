const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;

const runId = 'val_color_p3_1792738252944_t5unhi';
const run = (d.tables.colorP3ValidationRuns || []).find(r => r.id === runId);
const evals = (d.tables.colorP3Evaluations || []).filter(e => e.validationRunId === runId || e.runId === runId);
const cycles = (d.tables.colorP3PredictionCycles || []).filter(c => c.validationRunId === runId || c.runId === runId);

console.log('Run details:', {
  id: run?.id,
  status: run?.status,
  startingHistoryLength: run?.startingHistoryLength,
  totalOpportunities: run?.totalOpportunities,
  evalsCount: evals.length,
  cyclesCount: cycles.length
});

evals.sort((a,b) => a.spinNumber - b.spinNumber);

let issued = 0, hits = 0, misses = 0, noSignal = 0;
evals.forEach(e => {
  if (e.phase3Prediction === 'RED' || e.phase3Prediction === 'BLACK') {
    issued++;
    if (e.phase3Result === 'HIT') hits++;
    else if (e.phase3Result === 'MISS') misses++;
  } else {
    noSignal++;
  }
});

console.log('Evals summary:', {
  totalEvals: evals.length,
  issued,
  hits,
  misses,
  noSignal,
  firstSpin: evals[0]?.spinNumber,
  lastSpin: evals[evals.length - 1]?.spinNumber
});

// Check if any spin number is duplicated or missing
const spinNums = evals.map(e => e.spinNumber);
const duplicates = spinNums.filter((n, idx) => spinNums.indexOf(n) !== idx);
console.log('Duplicates in evals:', duplicates);

// Check cycles
cycles.sort((a,b) => a.spinNumber - b.spinNumber);
const cycleNums = cycles.map(c => c.spinNumber);
const cycleDuplicates = cycleNums.filter((n, idx) => cycleNums.indexOf(n) !== idx);
console.log('Cycles summary:', {
  totalCycles: cycles.length,
  cycleDuplicates,
  firstCycle: cycles[0]?.spinNumber,
  lastCycle: cycles[cycles.length - 1]?.spinNumber
});

// Check if there is a pending cycle or an un-evaluated cycle
const unEvaluatedCycles = cycles.filter(c => !evals.some(e => e.spinNumber === c.spinNumber));
console.log('Un-evaluated cycles:', unEvaluatedCycles.map(c => ({ spinNumber: c.spinNumber, pred: c.phase3Prediction, sig: c.phase3Signal })));

// Also check roulette_deep_analysis.json or other files mentioning 224 or 225
['roulette_deep_analysis.json', 'roulette_deep_analysis.md', 'roulette_verified_spin_data.csv'].forEach(f => {
  if (fs.existsSync(f)) {
    console.log(`Checking ${f}...`);
    const content = fs.readFileSync(f, 'utf8');
    const has225 = content.includes('225');
    const has224 = content.includes('224');
    const has87 = content.includes('87');
    const has86 = content.includes('86');
    console.log(`  ${f}: has225=${has225}, has224=${has224}, has87=${has87}, has86=${has86}`);
  }
});
