const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];

[9, 10].forEach(runNum => {
  const r = p3Runs[runNum - 1];
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);
  cycles.sort((a, b) => a.spinNumber - b.spinNumber);

  console.log(`\n=== RUN #${runNum} HISTORY INCREMENTS CHECK ===`);
  let nonPlusOneIncrements = 0;
  for (let i = 1; i < cycles.length; i++) {
    const prev = cycles[i - 1];
    const curr = cycles[i];
    if (curr.spinNumber === prev.spinNumber) {
      console.log(`Duplicate spinNumber at index ${i}: spin #${curr.spinNumber}`);
      continue;
    }
    const deltaHist = curr.historyLength - prev.historyLength;
    const deltaSpin = curr.spinNumber - prev.spinNumber;
    if (deltaHist !== deltaSpin) {
      console.log(`Irregular increment at spin #${curr.spinNumber}: prevHist=${prev.historyLength}, currHist=${curr.historyLength}, deltaHist=${deltaHist}, deltaSpin=${deltaSpin}`);
      nonPlusOneIncrements++;
    }
  }
  console.log(`Total non-+1 increments in Run #${runNum}: ${nonPlusOneIncrements}`);
});
