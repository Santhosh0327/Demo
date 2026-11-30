const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;

console.log('--- SAMPLE colorP3Evaluations ---');
const p3Evals = d.tables.colorP3Evaluations || [];
const activeP3RunId = 'val_color_p3_1793097648187_o194z4';
const activeP3Evals = p3Evals.filter(e => e.runId === activeP3RunId || e.validationRunId === activeP3RunId);
console.log(`Active P3 run (${activeP3RunId}) evals count: ${activeP3Evals.length}`);
if (activeP3Evals.length > 0) {
  console.log('Sample Active P3 Eval #1:', JSON.stringify(activeP3Evals[0], null, 2));
  console.log('Sample Active P3 Eval last:', JSON.stringify(activeP3Evals[activeP3Evals.length - 1], null, 2));
}

console.log('\n--- SAMPLE colorP3PredictionCycles ---');
const p3Cycles = d.tables.colorP3PredictionCycles || [];
const activeP3Cycles = p3Cycles.filter(c => c.runId === activeP3RunId || c.validationRunId === activeP3RunId);
console.log(`Active P3 run cycles count: ${activeP3Cycles.length}`);
if (activeP3Cycles.length > 0) {
  console.log('Sample Active P3 Cycle #1:', JSON.stringify(activeP3Cycles[0], null, 2));
  console.log('Sample Active P3 Cycle last:', JSON.stringify(activeP3Cycles[activeP3Cycles.length - 1], null, 2));
}

console.log('\n--- SAMPLE colorP2Evaluations ---');
const p2Evals = d.tables.colorP2Evaluations || [];
const activeP2RunId = 'val_color_p2_1793098501511_iikhzn';
const activeP2Evals = p2Evals.filter(e => e.runId === activeP2RunId || e.validationRunId === activeP2RunId);
console.log(`Active P2 run (${activeP2RunId}) evals count: ${activeP2Evals.length}`);
if (activeP2Evals.length > 0) {
  console.log('Sample Active P2 Eval #1:', JSON.stringify(activeP2Evals[0], null, 2));
  console.log('Sample Active P2 Eval last:', JSON.stringify(activeP2Evals[activeP2Evals.length - 1], null, 2));
}

console.log('\n--- SAMPLE color_phase1_blind_validation_run ---');
const p1Run = JSON.parse(d.localStorage.color_phase1_blind_validation_run || '{}');
console.log('P1 Run metadata:', {
  validationRunId: p1Run.validationRunId,
  startedAtSpinIndex: p1Run.startedAtSpinIndex,
  historyCountBeforeStart: p1Run.historyCountBeforeStart,
  recordsCount: p1Run.records?.length
});
if (p1Run.records?.length > 0) {
  console.log('Sample P1 Record #1:', JSON.stringify(p1Run.records[0], null, 2));
  console.log('Sample P1 Record last:', JSON.stringify(p1Run.records[p1Run.records.length - 1], null, 2));
}

console.log('\n--- CHECK ARCHIVED 200 RUN in raw-color-p2-final-200.json ---');
if (fs.existsSync('raw-color-p2-final-200.json')) {
  const p2Archived = JSON.parse(fs.readFileSync('raw-color-p2-final-200.json', 'utf8'));
  console.log('Archived P2 keys:', Object.keys(p2Archived));
  const archEvals = p2Archived.tables?.colorP2Evaluations || p2Archived.evaluations || [];
  console.log('Archived P2 evals count:', archEvals.length);
}
