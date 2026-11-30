const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;

const activeP3RunId = 'val_color_p3_1793097648187_o194z4';
const evals = (d.tables.colorP3Evaluations || []).filter(e => e.validationRunId === activeP3RunId || e.runId === activeP3RunId);
const cycles = (d.tables.colorP3PredictionCycles || []).filter(c => c.validationRunId === activeP3RunId || c.runId === activeP3RunId);

console.log(`Active P3 evals: ${evals.length}`);
console.log(`Active P3 cycles: ${cycles.length}`);

console.log('\n--- KEYS IN FIRST EVAL ---');
console.log(Object.keys(evals[0] || {}));
console.log('\n--- FIRST EVAL SAMPLE ---');
console.log(JSON.stringify(evals[0], null, 2));

console.log('\n--- KEYS IN FIRST CYCLE ---');
console.log(Object.keys(cycles[0] || {}));
console.log('\n--- FIRST CYCLE SAMPLE ---');
console.log(JSON.stringify(cycles[0], null, 2));

console.log('\n--- LAST CYCLE SAMPLE (Cycle 62 - pending?) ---');
if (cycles.length > 61) {
  console.log(JSON.stringify(cycles[61], null, 2));
}
