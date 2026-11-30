const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];

console.log('=== AUDITING INTEGRITY OF ALL EVALUATIONS & CYCLES ===\n');

let totalEvalsAudited = 0;
let totalDiscrepancies = 0;

p3Runs.forEach((r, idx) => {
  const evals = p3EvalsAll.filter(e => e.validationRunId === r.id);
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);

  let discrepancies = [];

  evals.forEach(e => {
    totalEvalsAudited++;
    // 1. Check if matching cycle exists
    const matchingCycle = cycles.find(c => c.id === e.predictionCycleId || c.spinNumber === e.spinNumber);
    if (!matchingCycle) {
      discrepancies.push(`Spin #${e.spinNumber}: Missing matching cycle`);
    } else {
      if (matchingCycle.phase3Prediction !== e.phase3Prediction) {
        discrepancies.push(`Spin #${e.spinNumber}: Prediction mismatch cycle=${matchingCycle.phase3Prediction} vs eval=${e.phase3Prediction}`);
      }
    }

    // 2. Check HIT / MISS / NOT_EVALUATED math
    let expectedResult = 'NOT_EVALUATED';
    if (e.phase3Prediction === 'NO_SIGNAL') {
      expectedResult = 'NOT_EVALUATED';
    } else if (e.actualColor === 'ZERO') {
      expectedResult = 'MISS';
    } else if (e.phase3Prediction === e.actualColor) {
      expectedResult = 'HIT';
    } else {
      expectedResult = 'MISS';
    }

    if (e.phase3Result !== expectedResult) {
      discrepancies.push(`Spin #${e.spinNumber}: Result mismatch stored=${e.phase3Result} vs expected=${expectedResult} (pred=${e.phase3Prediction}, actual=${e.actualColor})`);
    }
  });

  console.log(`Run #${idx + 1} (${r.id}): ${evals.length} evals, ${cycles.length} cycles, ${discrepancies.length} discrepancies`);
  if (discrepancies.length > 0) {
    console.log('  Samples:', discrepancies.slice(0, 5));
    totalDiscrepancies += discrepancies.length;
  }
});

console.log(`\nTotal evals audited: ${totalEvalsAudited}`);
console.log(`Total evaluation math discrepancies: ${totalDiscrepancies}`);
