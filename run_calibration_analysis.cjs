const fs = require('fs');

const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const p3Evals = d.tables.colorP3Evaluations || [];
const sortedEvals = [...p3Evals].sort((a,b) => a.settledAt - b.settledAt);

console.log('--- PHASE 3 PROBABILITY CALIBRATION ANALYSIS ---');

// Gather all evaluations where a probability was estimated
const evalRows = sortedEvals.filter(e => e.phase3Probability !== undefined && e.phase3Probability !== null);

console.log(`Evaluated records with probability: ${evalRows.length}`);

// Bin probabilities into deciles or bins: [0.50-0.54], [0.54-0.58], [0.58-0.62], [0.62-0.66], [0.66-0.70], [0.70+]
const bins = [
  { min: 0.50, max: 0.54, name: '50% - 54%' },
  { min: 0.54, max: 0.58, name: '54% - 58%' },
  { min: 0.58, max: 0.62, name: '58% - 62%' },
  { min: 0.62, max: 0.66, name: '62% - 66%' },
  { min: 0.66, max: 0.70, name: '66% - 70%' },
  { min: 0.70, max: 1.00, name: '70%+' }
];

bins.forEach(b => {
  b.count = 0;
  b.hits = 0;
  b.misses = 0;
  b.probSum = 0;
});

let totalBrier = 0;
let totalLogLoss = 0;
let brierCount = 0;

evalRows.forEach(e => {
  const p = e.phase3Probability;
  const pred = e.phase3Prediction;
  const res = e.phase3Result;
  const act = e.actualColor;

  if (pred === 'RED' || pred === 'BLACK') {
    const isHit = res === 'HIT';
    const b = bins.find(bin => p >= bin.min && (bin.max === 1.0 ? p <= bin.max : p < bin.max));
    if (b) {
      b.count++;
      if (isHit) b.hits++;
      else b.misses++;
      b.probSum += p;
    }

    // Brier score: (p - y)^2 where y=1 if hit, y=0 if miss
    const y = isHit ? 1 : 0;
    totalBrier += Math.pow(p - y, 2);
    const safeP = Math.max(0.01, Math.min(0.99, p));
    totalLogLoss += -(y * Math.log(safeP) + (1 - y) * Math.log(1 - safeP));
    brierCount++;
  }
});

const calibrationTable = bins.map(b => {
  const expectedAcc = b.count > 0 ? (b.probSum / b.count) : 0;
  const observedAcc = b.count > 0 ? (b.hits / b.count) : 0;
  const overconfidence = b.count > 0 ? (expectedAcc - observedAcc) : 0;
  return {
    bin: b.name,
    count: b.count,
    hits: b.hits,
    misses: b.misses,
    expectedAccuracy: (expectedAcc * 100).toFixed(2) + '%',
    observedAccuracy: (observedAcc * 100).toFixed(2) + '%',
    overconfidence: (overconfidence * 100).toFixed(2) + ' pp'
  };
});

console.table(calibrationTable);

const avgBrier = brierCount > 0 ? (totalBrier / brierCount) : 0;
const avgLogLoss = brierCount > 0 ? (totalLogLoss / brierCount) : 0;

console.log(`Phase 3 Calibration Summary (N = ${brierCount} actionable predictions):`);
console.log(`  Brier Score: ${avgBrier.toFixed(4)} (Reference uninformative guessing at 0.50 = 0.2500)`);
console.log(`  Log Loss: ${avgLogLoss.toFixed(4)} (Reference log(2) = 0.6931)`);

const calResults = {
  totalActionableEvaluated: brierCount,
  brierScore: Number(avgBrier.toFixed(4)),
  logLoss: Number(avgLogLoss.toFixed(4)),
  calibrationTable
};

fs.writeFileSync('probability_calibration_results.json', JSON.stringify(calResults, null, 2));
console.log('Saved probability_calibration_results.json');
