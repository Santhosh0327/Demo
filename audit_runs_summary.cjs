const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;

console.log('=== SUMMARY OF LIVE AUDIT DATA (ORIGIN 5174) ===\n');

// 1. All P3 Runs and their eval counts
console.log('--- ALL COLOR P3 RUNS ---');
const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3Evals = d.tables.colorP3Evaluations || [];
const p3Cycles = d.tables.colorP3PredictionCycles || [];

p3Runs.forEach(r => {
  const evals = p3Evals.filter(e => e.runId === r.id || e.validationRunId === r.id);
  const cycles = p3Cycles.filter(c => c.runId === r.id || c.validationRunId === r.id);
  console.log(`Run ${r.id}: status=${r.status}, startHist=${r.startingHistoryLength}, opps=${r.totalOpportunities}, evalsInDB=${evals.length}, cyclesInDB=${cycles.length}`);
});

// 2. All P2 Runs and their eval counts
console.log('\n--- ALL COLOR P2 RUNS ---');
const p2Runs = d.tables.colorP2ValidationRuns || [];
const p2Evals = d.tables.colorP2Evaluations || [];
const p2Cycles = d.tables.colorP2PredictionCycles || [];

p2Runs.forEach(r => {
  const evals = p2Evals.filter(e => e.runId === r.id || e.validationRunId === r.id);
  const cycles = p2Cycles.filter(c => c.runId === r.id || c.validationRunId === r.id);
  console.log(`Run ${r.id}: status=${r.status}, startHist=${r.startingHistoryLength}, opps=${r.totalOpportunities}, evalsInDB=${evals.length}, cyclesInDB=${cycles.length}`);
});

// 3. Active runs detail
console.log('\n--- ACTIVE RUNS DETAIL ---');
const activeP3 = p3Runs.find(r => r.status === 'ACTIVE') || p3Runs[p3Runs.length - 1];
const activeP2 = p2Runs.find(r => r.status === 'ACTIVE') || p2Runs[p2Runs.length - 1];
const p1Data = JSON.parse(d.localStorage.color_phase1_blind_validation_run || '{}');

console.log('Active P3 Run:', {
  id: activeP3?.id,
  engineVersion: activeP3?.engineVersion,
  configHash: activeP3?.configHash,
  startingHistoryLength: activeP3?.startingHistoryLength,
  totalOpportunities: activeP3?.totalOpportunities,
  evalsCount: p3Evals.filter(e => e.runId === activeP3?.id).length
});

console.log('Active P2 Run:', {
  id: activeP2?.id,
  engineVersion: activeP2?.engineVersion,
  configHash: activeP2?.configHash,
  startingHistoryLength: activeP2?.startingHistoryLength,
  totalOpportunities: activeP2?.totalOpportunities,
  evalsCount: p2Evals.filter(e => e.runId === activeP2?.id).length
});

console.log('Active P1 Run:', {
  id: p1Data.validationRunId,
  engineVersion: p1Data.engineVersion,
  configHash: p1Data.configHash,
  startedAtSpinIndex: p1Data.startedAtSpinIndex,
  recordsCount: p1Data.records?.length
});

console.log('\nTotal session spins in DB:', (d.tables.spins || []).length);
