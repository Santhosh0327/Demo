const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const run10Id = 'val_color_p3_1795837663575_barkim';
const cycles10 = p3CyclesAll.filter(c => c.validationRunId === run10Id);
cycles10.sort((a, b) => a.spinNumber - b.spinNumber);

console.log('=== RUN 10 CYCLES HISTORY LENGTH & PREDICTIONS ===\n');

cycles10.forEach(c => {
  console.log(`Spin #${c.spinNumber}: histLength=${c.historyLength}, p3Pred=${c.phase3Prediction}, pRed=${c.phase3Output?.pRed}, pBlack=${c.phase3Output?.pBlack}, signal=${c.phase3Signal}`);
});
