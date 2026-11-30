const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];
const run9Id = 'val_color_p3_1795800583273_6wtfai';

const cycles45 = p3CyclesAll.filter(c => c.validationRunId === run9Id && c.spinNumber === 45);
const evals45 = p3EvalsAll.filter(e => e.validationRunId === run9Id && e.spinNumber === 45);
const evals44 = p3EvalsAll.filter(e => e.validationRunId === run9Id && e.spinNumber === 44);

console.log('=== INVESTIGATING CYCLE #45 IN RUN #9 ===\n');

console.log(`Cycles for Spin 45 in Run 9: ${cycles45.length}`);
cycles45.forEach((c, idx) => {
  console.log(`\nCycle #${idx + 1}:`);
  console.log(`  id: ${c.id}`);
  console.log(`  createdAt: ${c.createdAt} (${new Date(c.createdAt).toISOString()})`);
  console.log(`  historyLength: ${c.historyLength}`);
  console.log(`  phase3Prediction: ${c.phase3Prediction}`);
  console.log(`  phase3Signal: ${c.phase3Signal}`);
  console.log(`  phase3Probability: ${c.phase3Probability}`);
  console.log(`  isFrozen: ${c.isFrozen}`);
});

console.log(`\nEvaluations for Spin 45 in Run 9: ${evals45.length}`);
console.log(`Evaluations for Spin 44 in Run 9: ${evals44.length}`);
if (evals44.length > 0) {
  console.log('Eval 44 sample:', {
    id: evals44[0].id,
    spinNumber: evals44[0].spinNumber,
    predictionCycleId: evals44[0].predictionCycleId,
    actualPocket: evals44[0].actualPocket,
    settledAt: new Date(evals44[0].settledAt).toISOString()
  });
}
