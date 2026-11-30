const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const localRunRaw = d.localStorage['color_phase3_blind_validation_run'];
const localRun = localRunRaw ? JSON.parse(localRunRaw) : null;

console.log('=== COLOR PHASE-3 RUNS IN DEXIE DB (Total: ' + p3Runs.length + ') ===\n');

p3Runs.forEach((r, idx) => {
  const evals = p3EvalsAll.filter(e => e.validationRunId === r.id || e.runId === r.id);
  evals.sort((a, b) => a.spinNumber - b.spinNumber);
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id || c.runId === r.id);

  let p3Red = 0, p3Black = 0, p3NoSig = 0;
  let p3Hits = 0, p3Misses = 0, p3NotEval = 0;
  let actualRed = 0, actualBlack = 0, actualZero = 0;

  evals.forEach(e => {
    if (e.phase3Prediction === 'RED') p3Red++;
    else if (e.phase3Prediction === 'BLACK') p3Black++;
    else p3NoSig++;

    if (e.phase3Result === 'HIT') p3Hits++;
    else if (e.phase3Result === 'MISS') p3Misses++;
    else p3NotEval++;

    if (e.actualColor === 'RED') actualRed++;
    else if (e.actualColor === 'BLACK') actualBlack++;
    else if (e.actualColor === 'ZERO') actualZero++;
  });

  const firstDate = evals[0]?.settledAt ? new Date(evals[0].settledAt).toISOString() : 'N/A';
  const lastDate = evals[evals.length - 1]?.settledAt ? new Date(evals[evals.length - 1].settledAt).toISOString() : 'N/A';
  const startDate = r.startedAt ? new Date(r.startedAt).toISOString() : 'N/A';

  console.log(`Run #${idx + 1}: ${r.id}`);
  console.log(`  Status: ${r.status} | Started: ${startDate}`);
  console.log(`  Evals: ${evals.length} | Cycles: ${cycles.length} | StartingHist: ${r.startingHistoryLength}`);
  console.log(`  Settled Window: ${firstDate} -> ${lastDate}`);
  console.log(`  P3 Predictions -> RED: ${p3Red}, BLACK: ${p3Black}, NO_SIGNAL: ${p3NoSig}`);
  console.log(`  P3 Results     -> HIT: ${p3Hits}, MISS: ${p3Misses}, NOT_EVAL: ${p3NotEval}`);
  console.log(`  Actual Colors  -> RED: ${actualRed}, BLACK: ${actualBlack}, ZERO: ${actualZero}`);
  if (r.phase3Stats) {
    console.log(`  Stored phase3Stats in Run Object:`);
    console.log(`    predictions: ${r.phase3Stats.predictions}, hits: ${r.phase3Stats.hits}, misses: ${r.phase3Stats.misses}, noSig: ${r.phase3Stats.noSignalCount}`);
    console.log(`    redPreds: ${r.phase3Stats.redPredictions}, redHits: ${r.phase3Stats.redHits}, redMisses: ${r.phase3Stats.redMisses}`);
    console.log(`    blackPreds: ${r.phase3Stats.blackPredictions}, blackHits: ${r.phase3Stats.blackHits}, blackMisses: ${r.phase3Stats.blackMisses}`);
  }
  if (r.antiInertiaDiagnostics) {
    console.log(`  Stored antiInertiaDiagnostics: redCount=${r.antiInertiaDiagnostics.redCount}, blackCount=${r.antiInertiaDiagnostics.blackCount}, noSig=${r.antiInertiaDiagnostics.noSignalCount}`);
  }
  console.log('------------------------------------------------------------');
});

console.log('\n=== LOCAL STORAGE ACTIVE RUN ===');
if (localRun) {
  console.log(`Run ID: ${localRun.id} | Status: ${localRun.status} | Started: ${new Date(localRun.startedAt).toISOString()}`);
  console.log(`Evals in localRun: ${localRun.evaluations?.length || 0}`);
  let p3Red = 0, p3Black = 0, p3NoSig = 0;
  let p3Hits = 0, p3Misses = 0;
  localRun.evaluations?.forEach(e => {
    if (e.phase3Prediction === 'RED') p3Red++;
    else if (e.phase3Prediction === 'BLACK') p3Black++;
    else p3NoSig++;
    if (e.phase3Result === 'HIT') p3Hits++;
    else if (e.phase3Result === 'MISS') p3Misses++;
  });
  console.log(`LocalRun Evals -> RED: ${p3Red}, BLACK: ${p3Black}, NO_SIGNAL: ${p3NoSig}`);
  console.log(`LocalRun Results -> HIT: ${p3Hits}, MISS: ${p3Misses}`);
  console.log(`LocalRun phase3Stats:`, localRun.phase3Stats);
  console.log(`LocalRun antiInertiaDiagnostics:`, localRun.antiInertiaDiagnostics);
} else {
  console.log('No localRun found in localStorage');
}
