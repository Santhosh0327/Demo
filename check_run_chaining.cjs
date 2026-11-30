const fs = require('fs');

const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3Evals = d.tables.colorP3Evaluations || [];

console.log('Index | Run ID | StartHist | Evals | Sum (Start+Evals) | Next Run StartHist');
for (let i = 0; i < p3Runs.length; i++) {
  const r = p3Runs[i];
  const evs = p3Evals.filter(e => e.validationRunId === r.id);
  const nextR = p3Runs[i+1];
  console.log(`${i+1} | ${r.id.slice(12, 35)} | ${r.startingHistoryLength} | ${evs.length} | ${r.startingHistoryLength + evs.length} | ${nextR ? nextR.startingHistoryLength : 'N/A'}`);
}
