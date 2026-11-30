const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];

console.log('=== CHECKING ALL RUNS FOR DUPLICATES, SESSION ATTRIBUTION & IDENTIFIERS ===\n');

p3Runs.forEach((r, idx) => {
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);
  const evals = p3EvalsAll.filter(e => e.validationRunId === r.id);

  const cycleSpinMap = new Map();
  const duplicateCycles = [];
  cycles.forEach(c => {
    if (cycleSpinMap.has(c.spinNumber)) {
      duplicateCycles.push({
        spinNumber: c.spinNumber,
        originalId: cycleSpinMap.get(c.spinNumber).id,
        duplicateId: c.id,
        origCreatedAt: new Date(cycleSpinMap.get(c.spinNumber).createdAt).toISOString(),
        dupCreatedAt: new Date(c.createdAt).toISOString()
      });
    } else {
      cycleSpinMap.set(c.spinNumber, c);
    }
  });

  const evalSpinMap = new Map();
  const duplicateEvals = [];
  evals.forEach(e => {
    if (evalSpinMap.has(e.spinNumber)) {
      duplicateEvals.push({
        spinNumber: e.spinNumber,
        originalId: evalSpinMap.get(e.spinNumber).id,
        duplicateId: e.id
      });
    } else {
      evalSpinMap.set(e.spinNumber, e);
    }
  });

  console.log(`Run #${idx + 1} (${r.id}):`);
  console.log(`  Cycles count: ${cycles.length} | Unique cycle spinNumbers: ${cycleSpinMap.size} | Duplicate cycle spins: ${duplicateCycles.length}`);
  if (duplicateCycles.length > 0) {
    console.log(`    Duplicate cycles:`, duplicateCycles);
  }
  console.log(`  Evals count: ${evals.length} | Unique eval spinNumbers: ${evalSpinMap.size} | Duplicate eval spins: ${duplicateEvals.length}`);
  if (duplicateEvals.length > 0) {
    console.log(`    Duplicate evals:`, duplicateEvals);
  }
  console.log('------------------------------------------------------------');
});
