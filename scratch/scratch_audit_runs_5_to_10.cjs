const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];

console.log('=== AUDITING RUNS 5 TO 10 (YESTERDAY & TODAY) ===\n');

for (let rIdx = 4; rIdx < 10; rIdx++) {
  const r = p3Runs[rIdx];
  const evals = p3EvalsAll.filter(e => e.validationRunId === r.id);
  const cycles = p3CyclesAll.filter(c => c.validationRunId === r.id);

  console.log(`Run #${rIdx + 1} (${r.id}): Status=${r.status}, Started=${new Date(r.startedAt).toISOString()}`);
  console.log(`  Evals: ${evals.length}, Cycles: ${cycles.length}, StartingHist: ${r.startingHistoryLength}`);

  let p3Red = 0, p3Black = 0, p3NoSig = 0;
  let pRedFavored = 0, pBlackFavored = 0;
  let redGatingBreakdown = { hist: 0, margin: 0, agree: 0, uncert: 0 };

  cycles.forEach(c => {
    const o = c.phase3Output;
    if (o.predictedColor === 'RED') p3Red++;
    else if (o.predictedColor === 'BLACK') p3Black++;
    else p3NoSig++;

    if (o.pRed >= 0.5) {
      pRedFavored++;
      if (o.predictedColor === 'NO_SIGNAL') {
        const margin = Math.abs(o.pRed - 0.5);
        if (c.historyLength < 50) redGatingBreakdown.hist++;
        if (margin < 0.04) redGatingBreakdown.margin++;
        if (o.effectiveIndependentEvidenceCount < 2) redGatingBreakdown.agree++;
        if (o.uncertainty > 0.40) redGatingBreakdown.uncert++;
      }
    } else {
      pBlackFavored++;
    }
  });

  console.log(`  Favored: RED=${pRedFavored}, BLACK=${pBlackFavored}`);
  console.log(`  Final:   RED=${p3Red}, BLACK=${p3Black}, NO_SIGNAL=${p3NoSig}`);
  console.log(`  RED Gating reasons:`, redGatingBreakdown);
  console.log('------------------------------------------------------------');
}
