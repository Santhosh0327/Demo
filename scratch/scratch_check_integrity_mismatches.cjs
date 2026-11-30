const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];
const spins = d.tables.spins || [];

console.log('=== RUNNING VERIFY INTEGRITY LOGIC ON RUNS 9 & 10 ===\n');

[9, 10].forEach(runNum => {
  const r = p3Runs[runNum - 1];
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);
  const evals = p3EvalsAll.filter(e => e.validationRunId === r.id);

  const historyCutoffMismatches = [];
  cycles.forEach(c => {
    const expected = r.startingHistoryLength + c.spinNumber - 1;
    if (c.historyLength !== expected) {
      historyCutoffMismatches.push({
        spinNumber: c.spinNumber,
        expected,
        actual: c.historyLength
      });
    }
  });

  console.log(`Run #${runNum} (${r.id}):`);
  console.log(`  startingHistoryLength: ${r.startingHistoryLength}`);
  console.log(`  cycles: ${cycles.length}`);
  console.log(`  historyCutoffMismatches count: ${historyCutoffMismatches.length}`);
  if (historyCutoffMismatches.length > 0) {
    console.log(`  First 3 mismatches:`, historyCutoffMismatches.slice(0, 3));
  }
});
