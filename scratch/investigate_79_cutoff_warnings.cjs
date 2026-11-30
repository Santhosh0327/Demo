const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];

console.log('=== INVESTIGATING HISTORY CUTOFF MISMATCHES ===\n');

let totalMismatches = 0;
p3Runs.forEach((r, idx) => {
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);
  const mismatches = [];

  cycles.forEach(c => {
    const expectedCutoff = r.startingHistoryLength + c.spinNumber - 1;
    if (c.historyLength !== expectedCutoff) {
      mismatches.push({
        spinNumber: c.spinNumber,
        expected: expectedCutoff,
        actual: c.historyLength,
        delta: c.historyLength - expectedCutoff,
        createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : 'N/A'
      });
    }
  });

  console.log(`Run #${idx + 1} (${r.id}):`);
  console.log(`  startingHistoryLength in run: ${r.startingHistoryLength}`);
  console.log(`  cycles count: ${cycles.length}`);
  console.log(`  mismatches count: ${mismatches.length}`);
  if (mismatches.length > 0) {
    totalMismatches += mismatches.length;
    console.log(`  Delta values:`, [...new Set(mismatches.map(m => m.delta))]);
    console.log(`  First 3 mismatches:`, mismatches.slice(0, 3));
    console.log(`  Last 3 mismatches:`, mismatches.slice(-3));
  }
  console.log('------------------------------------------------------------');
});

console.log(`\nTotal History Cutoff Mismatches: ${totalMismatches}`);
