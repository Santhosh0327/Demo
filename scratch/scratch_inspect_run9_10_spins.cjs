const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];

[9, 10].forEach(runNum => {
  const r = p3Runs[runNum - 1];
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);
  const evals = p3EvalsAll.filter(e => e.validationRunId === r.id);
  cycles.sort((a, b) => a.spinNumber - b.spinNumber);
  evals.sort((a, b) => a.spinNumber - b.spinNumber);

  console.log(`\n=== RUN #${runNum} (${r.id}) ===`);
  console.log(`Cycles spinNumbers:`, cycles.map(c => c.spinNumber));
  console.log(`Evals spinNumbers:`, evals.map(e => e.spinNumber));
});
