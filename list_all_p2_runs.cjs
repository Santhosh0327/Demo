const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;

const p2Runs = d.tables.colorP2ValidationRuns || [];
const p2Evals = d.tables.colorP2Evaluations || [];

console.log('Index | Run ID | Status | StartHist | Opps | Evals | First Eval Settled | Last Eval Settled');
p2Runs.forEach((r, idx) => {
  const evs = p2Evals.filter(e => e.validationRunId === r.id || e.runId === r.id);
  evs.sort((a,b) => a.spinNumber - b.spinNumber);
  const firstSettled = evs[0]?.settledAt ? new Date(evs[0].settledAt).toISOString() : 'N/A';
  const lastSettled = evs[evs.length - 1]?.settledAt ? new Date(evs[evs.length - 1].settledAt).toISOString() : 'N/A';
  console.log(`${idx+1} | ${r.id} | ${r.status} | ${r.startingHistoryLength} | ${r.totalOpportunities} | ${evs.length} | ${firstSettled} | ${lastSettled}`);
});
