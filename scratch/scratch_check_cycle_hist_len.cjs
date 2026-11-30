const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];

console.log('=== CHECKING HISTORY LENGTH IN CYCLES FOR RUNS 6 TO 10 ===\n');

for (let i = 5; i < 10; i++) {
  const r = p3Runs[i];
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);
  const minHist = cycles.length ? Math.min(...cycles.map(c => c.historyLength)) : 0;
  const maxHist = cycles.length ? Math.max(...cycles.map(c => c.historyLength)) : 0;
  console.log(`Run #${i + 1} (${r.id}):`);
  console.log(`  startingHistoryLength in run: ${r.startingHistoryLength}`);
  console.log(`  cycles count: ${cycles.length}`);
  console.log(`  min cycle.historyLength: ${minHist}`);
  console.log(`  max cycle.historyLength: ${maxHist}`);
  if (cycles.length > 0) {
    console.log(`  First cycle: spinNumber=${cycles[0].spinNumber}, histLen=${cycles[0].historyLength}, p3Pred=${cycles[0].phase3Prediction}`);
  }
}
