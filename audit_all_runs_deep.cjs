const fs = require('fs');

const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Evals = d.tables.colorP3Evaluations || [];
const p3Runs = d.tables.colorP3ValidationRuns || [];
const p2Evals = d.tables.colorP2Evaluations || [];
const p2Runs = d.tables.colorP2ValidationRuns || [];
const sessionSpins = d.tables.spins || [];

console.log('=== DATASET INVENTORY ===');
console.log('Total Session Spins in DB:', sessionSpins.length);
console.log('Total Phase-3 Evaluations in DB:', p3Evals.length);
console.log('Total Phase-3 Runs in DB:', p3Runs.length);
console.log('Total Phase-2 Evaluations in DB:', p2Evals.length);
console.log('Total Phase-2 Runs in DB:', p2Runs.length);

// Analyze unique runs and their evaluation timelines
console.log('\n--- PHASE 3 RUNS SUMMARY ---');
let totalP3Predictions = 0;
let totalP3Hits = 0;
let totalP3Misses = 0;
let totalP3NoSig = 0;
let totalP3Greens = 0;

p3Runs.forEach((r, idx) => {
  const evs = p3Evals.filter(e => e.validationRunId === r.id || e.runId === r.id);
  evs.sort((a,b) => a.spinNumber - b.spinNumber);

  let issued = 0, hits = 0, misses = 0, noSig = 0, greens = 0;
  evs.forEach(e => {
    if (e.actualColor === 'ZERO' || e.actualColor === 'GREEN' || e.actualPocket === 0 || e.actualPocket === '0' || e.actualPocket === '00') {
      greens++;
    }
    if (e.phase3Prediction === 'RED' || e.phase3Prediction === 'BLACK') {
      issued++;
      if (e.phase3Result === 'HIT') hits++;
      else if (e.phase3Result === 'MISS') misses++;
    } else {
      noSig++;
    }
  });

  totalP3Predictions += issued;
  totalP3Hits += hits;
  totalP3Misses += misses;
  totalP3NoSig += noSig;
  totalP3Greens += greens;

  const firstTime = evs[0]?.settledAt ? new Date(evs[0].settledAt).toISOString() : 'N/A';
  const lastTime = evs[evs.length - 1]?.settledAt ? new Date(evs[evs.length - 1].settledAt).toISOString() : 'N/A';
  const acc = issued > 0 ? ((hits / issued) * 100).toFixed(2) + '%' : 'N/A';

  console.log(`Run ${idx+1} [${r.id}]: evals=${evs.length}, issued=${issued}, hits=${hits}, misses=${misses}, noSig=${noSig}, greens=${greens}, acc=${acc}, time=[${firstTime} -> ${lastTime}]`);
});

console.log(`\nPhase 3 Grand Totals across all 19 runs:`);
console.log(`Evaluations: ${p3Evals.length}`);
console.log(`Issued: ${totalP3Predictions}, Hits: ${totalP3Hits}, Misses: ${totalP3Misses}`);
console.log(`Overall Lifetime Accuracy: ${((totalP3Hits / totalP3Predictions) * 100).toFixed(2)}%`);
console.log(`Abstained: ${totalP3NoSig}, Greens: ${totalP3Greens}`);
