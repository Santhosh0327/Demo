const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;

const p2Runs = d.tables.colorP2ValidationRuns || [];
const p2EvalsAll = d.tables.colorP2Evaluations || [];

console.log('=== PERFORMANCE OF ALL 4 PHASE-2 RUNS IN DATABASE ===\n');
const results = [];

p2Runs.forEach((r, idx) => {
  const evals = p2EvalsAll.filter(e => e.validationRunId === r.id || e.runId === r.id);
  evals.sort((a,b) => a.spinNumber - b.spinNumber);

  let issued = 0, hits = 0, misses = 0, noSig = 0;
  evals.forEach(e => {
    if (e.phase2Prediction === 'RED' || e.phase2Prediction === 'BLACK') {
      issued++;
      if (e.phase2Result === 'HIT') hits++;
      else if (e.phase2Result === 'MISS') misses++;
    } else {
      noSig++;
    }
  });

  const acc = (hits + misses) > 0 ? ((hits / (hits + misses)) * 100).toFixed(2) + '%' : 'N/A';
  const cov = evals.length > 0 ? ((issued / evals.length) * 100).toFixed(2) + '%' : '0.00%';

  results.push({
    runIndex: idx + 1,
    runId: r.id,
    status: r.status,
    startHist: r.startingHistoryLength,
    evals: evals.length,
    issued,
    noSig,
    coverage: cov,
    hits,
    misses,
    accuracy: acc
  });
});

console.table(results);
