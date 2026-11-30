const fs = require('fs');

const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Evals = d.tables.colorP3Evaluations || [];
const p3Runs = d.tables.colorP3ValidationRuns || [];

console.log('--- COMPREHENSIVE DATASET INTEGRITY CHECK ---');
console.log(`Total P3 evaluations: ${p3Evals.length}`);

// 1. Check duplicate IDs
const evalIds = p3Evals.map(e => e.id);
const uniqueIds = new Set(evalIds);
console.log(`Unique eval IDs: ${uniqueIds.size} / ${evalIds.length} (duplicates: ${evalIds.length - uniqueIds.size})`);

// 2. Check for each run: duplicate spinNumbers, missing spinNumbers
let totalRunsWithGaps = 0;
let totalRunsWithDupes = 0;

p3Runs.forEach(r => {
  const evs = p3Evals.filter(e => e.validationRunId === r.id);
  if (evs.length === 0) return;
  evs.sort((a,b) => a.spinNumber - b.spinNumber);

  const spinNums = evs.map(e => e.spinNumber);
  const dupes = spinNums.filter((n, idx) => spinNums.indexOf(n) !== idx);
  if (dupes.length > 0) {
    totalRunsWithDupes++;
    console.log(`Run ${r.id} has duplicate spinNumbers:`, dupes);
  }

  const minSpin = spinNums[0];
  const maxSpin = spinNums[spinNums.length - 1];
  if (minSpin !== 1 || maxSpin !== evs.length) {
    totalRunsWithGaps++;
    console.log(`Run ${r.id} has spinNumber gap: min=${minSpin}, max=${maxSpin}, count=${evs.length}`);
  }
});

console.log(`Runs with duplicate spins: ${totalRunsWithDupes}`);
console.log(`Runs with gaps / out-of-order: ${totalRunsWithGaps}`);

// 3. Check pockets range and green classification
const pocketCounts = {};
let invalidPockets = 0;
let greenCount = 0;
let redCount = 0;
let blackCount = 0;

p3Evals.forEach(e => {
  const p = String(e.actualPocket);
  pocketCounts[p] = (pocketCounts[p] || 0) + 1;
  const num = parseInt(p, 10);
  if (p !== '0' && p !== '00' && (isNaN(num) || num < 0 || num > 36)) {
    invalidPockets++;
  }
  if (e.actualColor === 'ZERO' || e.actualColor === 'GREEN') greenCount++;
  else if (e.actualColor === 'RED') redCount++;
  else if (e.actualColor === 'BLACK') blackCount++;
});

console.log(`Pocket distribution summary across 1,555 evals:`);
console.log(`  RED: ${redCount} (${((redCount / p3Evals.length) * 100).toFixed(2)}%)`);
console.log(`  BLACK: ${blackCount} (${((blackCount / p3Evals.length) * 100).toFixed(2)}%)`);
console.log(`  GREEN/ZERO: ${greenCount} (${((greenCount / p3Evals.length) * 100).toFixed(2)}%)`);
console.log(`  Invalid pockets: ${invalidPockets}`);
