const fs = require('fs');

const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Evals = d.tables.colorP3Evaluations || [];
const p2Evals = d.tables.colorP2Evaluations || [];
const sessionSpins = d.tables.spins || [];

console.log('Inspecting spin sequences in database...');

// Let's inspect sessionSpins
console.log(`sessionSpins: ${sessionSpins.length} items.`);
if (sessionSpins.length > 0) {
  console.log('First 5 sessionSpins:', sessionSpins.slice(0, 5).map(s => ({ id: s.id, num: s.number, time: s.timestamp })));
  console.log('Last 5 sessionSpins:', sessionSpins.slice(-5).map(s => ({ id: s.id, num: s.number, time: s.timestamp })));
}

// In p3Evals, every eval has actualPocket, actualColor, settledAt, spinNumber, and validationRunId.
// Let's see how many total eval records exist and examine their timestamps.
const sortedP3Evals = [...p3Evals].sort((a,b) => a.settledAt - b.settledAt);
console.log('\nEarliest P3 Eval:', { runId: sortedP3Evals[0]?.validationRunId, spin: sortedP3Evals[0]?.spinNumber, pocket: sortedP3Evals[0]?.actualPocket, time: new Date(sortedP3Evals[0]?.settledAt).toISOString() });
console.log('Latest P3 Eval:', { runId: sortedP3Evals[sortedP3Evals.length - 1]?.validationRunId, spin: sortedP3Evals[sortedP3Evals.length - 1]?.spinNumber, pocket: sortedP3Evals[sortedP3Evals.length - 1]?.actualPocket, time: new Date(sortedP3Evals[sortedP3Evals.length - 1]?.settledAt).toISOString() });

// Check archived final 200
const arch200 = JSON.parse(fs.readFileSync('raw-color-p2-final-200.json', 'utf8'));
const archEvals = arch200.tables?.colorP2Evaluations || [];
console.log('\nArchived P2 Final 200 evals:', archEvals.length);
if (archEvals.length > 0) {
  console.log('Archived earliest:', { spin: archEvals[0].spinNumber, pocket: archEvals[0].actualPocket, time: new Date(archEvals[0].settledAt).toISOString() });
  console.log('Archived latest:', { spin: archEvals[archEvals.length - 1].spinNumber, pocket: archEvals[archEvals.length - 1].actualPocket, time: new Date(archEvals[archEvals.length - 1].settledAt).toISOString() });
}

// Check all_352_spins.json
const all352 = JSON.parse(fs.readFileSync('all_352_spins.json', 'utf8'));
console.log('\nall_352_spins.json count:', Array.isArray(all352) ? all352.length : Object.keys(all352));
