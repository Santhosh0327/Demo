const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];

[9, 10].forEach(runNum => {
  const r = p3Runs[runNum - 1];
  const evals = p3EvalsAll.filter(e => e.validationRunId === r.id);

  console.log(`\n=== RUN #${runNum} COMPETITOR COMPARISON (${r.id}) ===`);
  console.log(`Evals: ${evals.length}`);

  ['phase1', 'baseline50', 'phase2', 'phase3'].forEach(engine => {
    let hits = 0, misses = 0, noSig = 0, redPreds = 0, blackPreds = 0;
    evals.forEach(e => {
      const pred = e[`${engine}Prediction`];
      const res = e[`${engine}Result`];
      if (pred === 'RED') redPreds++;
      else if (pred === 'BLACK') blackPreds++;
      else noSig++;

      if (res === 'HIT') hits++;
      else if (res === 'MISS') misses++;
    });
    const acc = (hits + misses) > 0 ? ((hits / (hits + misses)) * 100).toFixed(2) + '%' : 'N/A';
    console.log(`  ${engine.padEnd(12)}: Hits=${String(hits).padStart(2)}, Misses=${String(misses).padStart(2)}, Acc=${acc.padStart(7)} | RED=${String(redPreds).padStart(2)}, BLACK=${String(blackPreds).padStart(2)}, NO_SIG=${String(noSig).padStart(2)}`);
  });
});
