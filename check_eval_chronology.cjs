const fs = require('fs');

const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Evals = d.tables.colorP3Evaluations || [];
const p2Evals = d.tables.colorP2Evaluations || [];
const arch200 = JSON.parse(fs.readFileSync('raw-color-p2-final-200.json', 'utf8')).tables.colorP2Evaluations || [];

console.log('Auditing unique spins and outcomes across all tables...');

// Let's inspect the actual pockets and settledAt across p3Evals
const allEvals = [...p3Evals];
allEvals.sort((a,b) => a.settledAt - b.settledAt);

console.log(`Total P3 evaluations: ${allEvals.length}`);

// Deduplicate consecutive identical evaluations or overlapping runs
// Let's see if there are overlapping runs (e.g. concurrent runs)
const runTimeRanges = {};
allEvals.forEach(e => {
  const r = e.validationRunId;
  if (!runTimeRanges[r]) {
    runTimeRanges[r] = { runId: r, minTime: e.settledAt, maxTime: e.settledAt, count: 0 };
  }
  runTimeRanges[r].count++;
  if (e.settledAt < runTimeRanges[r].minTime) runTimeRanges[r].minTime = e.settledAt;
  if (e.settledAt > runTimeRanges[r].maxTime) runTimeRanges[r].maxTime = e.settledAt;
});

console.log('Run time ranges:');
for (const r in runTimeRanges) {
  const item = runTimeRanges[r];
  console.log(`  ${r}: ${item.count} evals, from ${new Date(item.minTime).toISOString()} to ${new Date(item.maxTime).toISOString()}`);
}
