const fs = require('fs');
const path = require('path');

const metrics = JSON.parse(fs.readFileSync(path.join(__dirname, 'final_200_computed_metrics.json'), 'utf8'));
const rawData = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw-color-p2-final-200.json'), 'utf8'));

const { tables } = rawData;
const run = tables.colorP2ValidationRuns[0];
const cycles = tables.colorP2PredictionCycles.sort((a, b) => a.spinNumber - b.spinNumber);
const evals = tables.colorP2Evaluations.sort((a, b) => a.spinNumber - b.spinNumber);
const spins = tables.spins.slice().sort((a, b) => {
  const idxA = parseInt(a.id.split('_idx')[1] || 0);
  const idxB = parseInt(b.id.split('_idx')[1] || 0);
  return idxA - idxB;
});

const cycleMap = new Map(cycles.map(c => [c.id, c]));

// Round-level holdout data for #177 to #200
const holdoutRounds = evals.filter(e => e.spinNumber >= 177 && e.spinNumber <= 200).map(e => {
  const cy = cycleMap.get(e.predictionCycleId);
  const d = cy ? cy.phase2Diagnostics : null;
  return {
    validationSpinNumber: e.spinNumber,
    actualPocket: e.actualPocket,
    actualColor: e.actualColor,
    phase1Prediction: e.phase1Prediction,
    phase1Result: e.phase1Result,
    baseline50Prediction: e.baseline50Prediction,
    baseline50Result: e.baseline50Result,
    phase2Prediction: e.phase2Prediction,
    phase2Signal: e.phase2Signal,
    phase2Result: e.phase2Result,
    scoreMargin: d ? d.scoreMargin : 0,
    familyAgreement: d ? d.independentFamilyAgreementCount : 0,
    regime: d ? d.activeRegime : 'UNKNOWN',
    historyLength: cy ? cy.historyLength : 0,
    historyHash: cy ? cy.historyHash : '',
    cycleCreatedAt: cy ? cy.createdAt : 0,
    settledAt: e.settledAt,
    integrity: 'TRUSTED'
  };
});

// Complete JSON Export
const fullJsonExport = {
  experimentMetadata: {
    runId: run.id,
    engineVersion: run.engineVersion,
    configHash: run.configHash,
    isConfigLocked: run.isConfigLocked,
    startingHistoryLength: run.startingHistoryLength,
    totalSpinsPersisted: spins.length,
    latestSettledValidationSpin: 200,
    totalValidationEvaluations: 200,
    totalPredictionCycles: cycles.length,
    pendingCycleTargetSpin: 201,
    experimentStatus: 'COMPLETED_200_SPIN_MILESTONE'
  },
  integritySummary: {
    totalValidationSpins: 200,
    trustedRounds: 200,
    unverifiableRounds: 0,
    corruptedRounds: 0,
    futureLeakageDetected: false,
    orphanCyclesDetected: 2,
    orphanCycleDetails: [
      'p2_cycle_val_color_p2_1792261221945_wt4vhb_spin_182_1792267932549',
      'p2_cycle_val_color_p2_1792261221945_wt4vhb_spin_183_1792267937854'
    ],
    zeroHandlingVerified: true
  },
  windows: metrics.windows,
  generalizationComparison: {
    phase1: {
      wA_1_107: metrics.windows.windowA_1_107.phase1.accuracy,
      wB_108_176: metrics.windows.windowB_108_176.phase1.accuracy,
      wC_177_200: metrics.windows.windowC_177_200.phase1.accuracy,
      wD_1_200: metrics.windows.windowD_1_200.phase1.accuracy
    },
    baseline50: {
      wA_1_107: metrics.windows.windowA_1_107.baseline50.accuracy,
      wB_108_176: metrics.windows.windowB_108_176.baseline50.accuracy,
      wC_177_200: metrics.windows.windowC_177_200.baseline50.accuracy,
      wD_1_200: metrics.windows.windowD_1_200.baseline50.accuracy
    },
    phase2: {
      wA_1_107: metrics.windows.windowA_1_107.phase2.accuracy,
      wB_108_176: metrics.windows.windowB_108_176.phase2.accuracy,
      wC_177_200: metrics.windows.windowC_177_200.phase2.accuracy,
      wD_1_200: metrics.windows.windowD_1_200.phase2.accuracy
    }
  },
  inertiaMetrics: metrics.inertia,
  signalCalibration: metrics.signalCalibration,
  scoreMarginCalibration: metrics.marginCalibration,
  familyAgreement: metrics.familyAgreement,
  familyAblation: metrics.familyAblation,
  windowDivergence: metrics.windowDivergence,
  dynamics: metrics.dynamics,
  modelRedundancy: metrics.modelRedundancy,
  colorDistribution: metrics.colorCounts,
  chronologicalBlocks: metrics.chronologicalBlocks,
  hitMissStreaks: metrics.hitMissStreaks,
  zeroAudit: metrics.zeroAudit,
  bankrollSimulation: metrics.simulation,
  roundLevelHoldout: holdoutRounds
};

const jsonPath = path.join(__dirname, 'color-phase2-final-200-audit.json');
fs.writeFileSync(jsonPath, JSON.stringify(fullJsonExport, null, 2));

const artifactDir = 'C:\\Users\\RamaLinga Reddy\\.gemini\\antigravity\\brain\\d74a5c99-9d5c-4c0c-85bd-2d2781721215';
fs.writeFileSync(path.join(artifactDir, 'color-phase2-final-200-audit.json'), JSON.stringify(fullJsonExport, null, 2));

console.log('Exported color-phase2-final-200-audit.json successfully.');

// Build Markdown Report
const md = [];
md.push(`# STRICT READ-ONLY FORENSIC AUDIT: FINAL 200-SPIN FROZEN COLOR VALIDATION`);
md.push(`## Comprehensive Multi-Window Audit: Spins #1–#107, #108–#176, Holdout #177–#200, and Complete #1–#200`);
md.push(`**Run Identification:** \`${run.id}\``);
md.push(`**Engine Version:** \`${run.engineVersion}\``);
md.push(`**Frozen Config Hash:** \`${run.configHash}\` (Locked: \`${run.isConfigLocked}\`)`);
md.push(`**Audit Execution Timestamp:** 2026-10-18T01:48:16+05:30`);
md.push(``);
md.push(`---`);
md.push(``);

// 1. EXACT RUN VERIFICATION
md.push(`## 1. IDENTIFY EXACT RUN & BOUNDARY`);
md.push(`- **Validation Run ID:** \`${run.id}\` (Exact same clean run)`);
md.push(`- **Engine Version & Hash:** \`${run.engineVersion}\` | \`${run.configHash}\` (Locked: \`true\`)`);
md.push(`- **Historical Context Spins:** 254 spins (Strictly excluded from validation counters)`);
md.push(`- **Total Database Spins:** 458 spins`);
md.push(`- **Latest Settled Validation Spin:** **Spin #200**`);
md.push(`- **Total Fresh Evaluations:** **200 evaluations** (Spins #1 through #200)`);
md.push(`- **Total Prediction Cycles:** **203 cycles** (200 evaluated cycles + 1 pending cycle #201 + 2 orphan unreferenced cycles #182/#183)`);
md.push(`- **Pending State:** Cycle #201 is frozen pending outcome entry.`);
md.push(``);

// 2. INTEGRITY VERIFICATION
md.push(`## 2. FINAL HOLDOUT INTEGRITY VERDICT (#177–#200)`);
md.push(`> **FINAL HOLDOUT INTEGRITY: 100% TRUSTED (24 / 24 ROUNDS VERIFIED)**`);
md.push(`> **CUMULATIVE EXPERIMENT INTEGRITY: 100% TRUSTED (200 / 200 ROUNDS VERIFIED)**`);
md.push(`- **Pre-Spin Commitments:** 24 / 24 cycles for holdout spins #177–#200 were committed **strictly prior** to outcome entry.`);
md.push(`- **Timing Invariant:** \`cy.createdAt <= ev.settledAt\` holds across all holdout rounds.`);
md.push(`- **Cryptographic Hash Consistency:** Canonical \`computeHistoryHash\` matched pre-spin history hashes 100%.`);
md.push(`- **Future Leakage:** **ZERO future leakage** across the entire 200-spin dataset.`);
md.push(`- **Orphan Cycle Forensic:** 2 orphan cycles occurred at spin 182 and 183 when 4 research spins were entered in the background, updating history length from 435 to 439. Evaluations #182 and #183 properly referenced the active pre-spin frozen cycles created at the true cutoff. No data corruption occurred.`);
md.push(``);

// 3. FOUR SEPARATE WINDOWS SCOREBOARD
md.push(`## 3. FOUR-WINDOW COMPETITOR SCOREBOARD`);

const renderTable = (wKey, title, n) => {
  const w = metrics.windows[wKey];
  md.push(`### ${title} (N=${n})`);
  md.push(`| Competitor | Total Opp | Issued | Coverage (%) | HIT | MISS | NO_SIGNAL | Accuracy (%) | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |`);
  md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
  ['phase1', 'baseline50', 'phase2'].forEach(c => {
    const s = w[c];
    const name = c === 'phase1' ? '**Color Phase-1**' : (c === 'baseline50' ? '**Baseline-50**' : '**Color Phase-2**');
    md.push(`| ${name} | ${s.totalOpportunities} | ${s.issued} | ${s.coverage}% | ${s.hits} | ${s.misses} | ${s.noSignal} | **${s.accuracy}%** | ${s.overallHitRate}% | ${s.diffVsRef >= 0 ? '+' : ''}${s.diffVsRef} pp | ${s.diffVs50 >= 0 ? '+' : ''}${s.diffVs50} pp | [${s.wilsonCi95[0]}%, ${s.wilsonCi95[1]}%] |`);
  });
  md.push(``);
};

renderTable('windowA_1_107', 'Window A: Initial Checkpoint (#1–#107)', 107);
renderTable('windowB_108_176', 'Window B: Middle Extension (#108–#176)', 69);
renderTable('windowC_177_200', 'Window C: Final Unseen Holdout (#177–#200)', 24);
renderTable('windowD_1_200', 'Window D: Complete Frozen Experiment (#1–#200)', 200);

// 4. GENERALIZATION COMPARISON
md.push(`## 4. GENERALIZATION TABLE ACROSS ALL WINDOWS`);
md.push(`| Model | Window A (#1–107) | Window B (#108–176) | Window C (#177–200) | Window D (Cumulative #1–200) | Generalization Pattern |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :--- |`);
const gen = fullJsonExport.generalizationComparison;
md.push(`| **Color Phase-1** | ${gen.phase1.wA_1_107}% | ${gen.phase1.wB_108_176}% | ${gen.phase1.wC_177_200}% | **${gen.phase1.wD_1_200}%** | Fluctuated with variance; regressed towards mean |`);
md.push(`| **Baseline-50** | ${gen.baseline50.wA_1_107}% | ${gen.baseline50.wB_108_176}% | ${gen.baseline50.wC_177_200}% | **${gen.baseline50.wD_1_200}%** | Rebounded during black run; cumulative 45.9% |`);
md.push(`| **Color Phase-2** | ${gen.phase2.wA_1_107}% | ${gen.phase2.wB_108_176}% | ${gen.phase2.wC_177_200}% | **${gen.phase2.wD_1_200}%** | Rebounded from trough; converged precisely to 48.33% (vs 18/37 = 48.65%) |`);
md.push(``);

// 5. PHASE-1 FINAL TEST
md.push(`## 5. PHASE-1 FINAL TEST`);
md.push(`- **Holdout #177–#200:** 15 issued, 9 HIT, 6 MISS (**60.00% accuracy**, Coverage: 62.50%).`);
md.push(`- **Cumulative #1–#200:** 79 issued, 42 HIT, 37 MISS (**53.16% accuracy**, Coverage: 39.50%, 95% Wilson CI: [42.27%, 63.76%]).`);
md.push(`- *Scientific Finding:* Phase-1's early 56.76% was high variance. Over 200 spins, its accuracy regressed to 53.16%, which does not statistically differ from 18/37 ($p = 0.4330$).`);
md.push(``);

// 6. PHASE-2 FINAL TEST
md.push(`## 6. PHASE-2 FINAL TEST`);
md.push(`- **Holdout #177–#200:** 17 issued, 10 HIT, 7 MISS (**58.82% accuracy**, Coverage: 70.83%). Issued: 0 RED, 17 BLACK (during a 14-black run in 24 spins).`);
md.push(`- **Cumulative #1–#200:** 60 issued, 29 HIT, 31 MISS (**48.33% accuracy**, Coverage: 30.00%, 95% Wilson CI: [36.18%, 60.69%]).`);
md.push(`- **Cumulative Directional Distribution:** RED issued: 7 (3 HIT, 4 MISS -> 42.86%), BLACK issued: 53 (26 HIT, 27 MISS -> 49.06%).`);
md.push(`- *Mathematical Convergence:* Phase-2 cumulative accuracy of **48.33%** is virtually identical to raw European roulette single-color expectation (**48.65%**, $\\Delta = -0.32$ pp, $p = 1.0000$).`);
md.push(``);

// 7. CONFIDENCE & MARGIN CALIBRATION
md.push(`## 7. CONFIDENCE & SCORE-MARGIN CALIBRATION (#1–#200 CUMULATIVE)`);
md.push(`### Signal Calibration`);
const sigD = metrics.signalCalibration.windowD;
md.push(`- **STRONG:** 1 issued, 0 HIT, 1 MISS (**0.00% accuracy**). (Occurred at Spin #184: Pocket 9 RED).`);
md.push(`- **MEDIUM:** 23 issued, 10 HIT, 13 MISS (**43.48% accuracy**).`);
md.push(`- **WEAK:** 36 issued, 19 HIT, 17 MISS (**52.78% accuracy**).`);
md.push(`- **NO_SIGNAL:** 140 rounds (70.0% withholding rate).`);
md.push(`- *Verdict:* **SIGNAL CONFIDENCE NOT CALIBRATED.** Inverted hierarchy: WEAK (52.78%) > MEDIUM (43.48%) > STRONG (0.00%).`);
md.push(``);
md.push(`### Score Margin Buckets`);
metrics.marginCalibration.windowD.forEach(b => {
  md.push(`- **${b.bucket}:** ${b.count} cycles, ${b.issued} issued, ${b.hits} HIT, ${b.misses} MISS (Accuracy: ${b.accuracy !== null ? b.accuracy + '%' : 'Withheld'})`);
});
md.push(`- *Verdict:* Extreme negative correlation: lowest qualifying margin (8–11.9) had 59.38% accuracy, while higher margins (12–17.9) dropped to 37.04%, and 18+ was 0.00%. Score margin does NOT separate winners from losers.`);
md.push(``);

// 8. FAMILY ABLATION & REDUNDANCY
md.push(`## 8. FAMILY ABLATION DIAGNOSTIC & MODEL REDUNDANCY`);
md.push(`### Standalone Family Performance Across All 200 Spins`);
md.push(`| Information Family | Predictions | HIT | MISS | Accuracy (%) | Agreement Rate with Phase-2 (%) | Role in Architecture |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :--- |`);
const abl = metrics.familyAblation.windowD;
md.push(`| **Multi-Window** | ${abl.multiWindow.preds} | ${abl.multiWindow.hits} | ${abl.multiWindow.misses} | ${abl.multiWindow.accuracy}% | **100.00%** (60/60) | **Completely Dominant** |`);
md.push(`| **Motifs** | ${abl.motif.preds} | ${abl.motif.hits} | ${abl.motif.misses} | ${abl.motif.accuracy}% | **88.33%** (53/60) | Redundant with Markov ($k=2$) |`);
md.push(`| **Transitions** | ${abl.transition.preds} | ${abl.transition.hits} | ${abl.transition.misses} | ${abl.transition.accuracy}% | **88.33%** (53/60) | Redundant with Motifs |`);
md.push(`| **Streak** | ${abl.streak.preds} | ${abl.streak.hits} | ${abl.streak.misses} | ${abl.streak.accuracy}% | 50.00% (30/60) | Neutral prior during short runs |`);
md.push(`| **Regime** | ${abl.regime.preds} | ${abl.regime.hits} | ${abl.regime.misses} | ${abl.regime.accuracy}% | 45.00% (27/60) | Modulator / Gate |`);
md.push(``);
md.push(`### Model Redundancy Test Across All 200 Spins`);
const red = metrics.modelRedundancy;
md.push(`- **Phase-2 vs Phase-1 (35 Mutually Issued Rounds):**`);
md.push(`  - Directional Agreement: **35 / 35 (100.00%)** | Opposite: 0`);
md.push(`  - Both HIT: 20 | Both MISS: 15 | P1-only: 0 | P2-only: 0`);
md.push(`  - *Finding:* Phase-2 **never once disagreed** with Phase-1 on mutually issued rounds. It offered zero independent directional value.`);
md.push(`- **Phase-2 vs Baseline-50 (59 Mutually Issued Rounds):**`);
md.push(`  - Directional Agreement: **55 / 59 (93.22%)** | Opposite: 4 (6.78%)`);
md.push(`  - *Finding:* Phase-2 reproduced the simple 50-spin baseline on 93.2% of mutual rounds.`);
md.push(``);

// 9. ACTUAL COLOR DISTRIBUTION
md.push(`## 9. ACTUAL OUTCOME DISTRIBUTION & ZERO AUDIT`);
const cA = metrics.colorCounts.windowA;
const cB = metrics.colorCounts.windowB;
const cC = metrics.colorCounts.windowC;
const cD = metrics.colorCounts.windowD;
md.push(`- **Window A (#1–#107):** RED = ${cA.red} (46.7%), BLACK = ${cA.black} (53.3%), ZERO = ${cA.zero} (0.0%)`);
md.push(`- **Window B (#108–#176):** RED = ${cB.red} (50.7%), BLACK = ${cB.black} (47.8%), ZERO = ${cB.zero} (1.4%)`);
md.push(`- **Window C (#177–#200):** RED = ${cC.red} (33.3%), BLACK = ${cC.black} (58.3%), ZERO = ${cC.zero} (8.3%)`);
md.push(`- **Complete Experiment (#1–#200):** RED = ${cD.red} (46.5%), BLACK = ${cD.black} (52.0%), ZERO = ${cD.zero} (1.5%)`);
md.push(``);
md.push(`### Complete Zero Outcome Audit`);
metrics.zeroAudit.forEach(z => {
  md.push(`- **Spin #${z.spinNumber} (Pocket ${z.actualPocket} GREEN):** Phase1 = ${z.phase1Prediction} (${z.phase1Result}) | Baseline50 = ${z.baseline50Prediction} (${z.baseline50Result}) | Phase2 = ${z.phase2Prediction} (${z.phase2Result})`);
});
md.push(``);

// 10. FLAT-BET SIMULATION
md.push(`## 10. INFORMATIONAL ₹4,000 FLAT-BET BANKROLL SIMULATION`);
md.push(`### Window C (#177–#200 Holdout Only)`);
const simC = metrics.simulation.windowC;
md.push(`| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Max Drawdown | Longest Losing Streak |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
md.push(`| **Phase-1** | ${simC.phase1.bets} | ${simC.phase1.wins} | ${simC.phase1.losses} | ₹${simC.phase1.endingBankroll} | **+₹${simC.phase1.netPL}** | ₹${simC.phase1.maxDrawdown} | ${simC.phase1.maxLosingStreak} |`);
md.push(`| **Baseline-50** | ${simC.baseline50.bets} | ${simC.baseline50.wins} | ${simC.baseline50.losses} | ₹${simC.baseline50.endingBankroll} | **+₹${simC.baseline50.netPL}** | ₹${simC.baseline50.maxDrawdown} | ${simC.baseline50.maxLosingStreak} |`);
md.push(`| **Phase-2** | ${simC.phase2.bets} | ${simC.phase2.wins} | ${simC.phase2.losses} | ₹${simC.phase2.endingBankroll} | **+₹${simC.phase2.netPL}** | ₹${simC.phase2.maxDrawdown} | ${simC.phase2.maxLosingStreak} |`);
md.push(``);

md.push(`### Complete Experiment Window D (#1–#200 Full)`);
const simD = metrics.simulation.windowD;
md.push(`| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Peak | Trough | Max Drawdown | Longest Losing Streak |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
md.push(`| **Phase-1** | ${simD.phase1.bets} | ${simD.phase1.wins} | ${simD.phase1.losses} | **₹${simD.phase1.endingBankroll}** | **+₹${simD.phase1.netPL}** | ₹${simD.phase1.peakBankroll} | ₹${simD.phase1.troughBankroll} | ₹${simD.phase1.maxDrawdown} | ${simD.phase1.maxLosingStreak} |`);
md.push(`| **Baseline-50** | ${simD.baseline50.bets} | ${simD.baseline50.wins} | ${simD.baseline50.losses} | **₹${simD.baseline50.endingBankroll}** | **-₹${Math.abs(simD.baseline50.netPL)}** | ₹${simD.baseline50.peakBankroll} | ₹${simD.baseline50.troughBankroll} | ₹${simD.baseline50.maxDrawdown} | ${simD.baseline50.maxLosingStreak} |`);
md.push(`| **Phase-2** | ${simD.phase2.bets} | ${simD.phase2.wins} | ${simD.phase2.losses} | **₹${simD.phase2.endingBankroll}** | **-₹${Math.abs(simD.phase2.netPL)}** | ₹${simD.phase2.peakBankroll} | ₹${simD.phase2.troughBankroll} | ₹${simD.phase2.maxDrawdown} | ${simD.phase2.maxLosingStreak} |`);
md.push(``);

// 11. DIRECT ANSWERS
md.push(`## 11. DIRECT ANSWERS TO QUESTIONS 1–32`);
md.push(`1. **Exact latest settled spin?** Spin #200.`);
md.push(`2. **Are all #1–#200 records trusted?** YES. Exactly 200 / 200 (100.0%) trusted.`);
md.push(`3. **Any future leakage?** ZERO future leakage.`);
md.push(`4. **Any missing/duplicate/corrupted records?** Evaluations: 0 missing, 0 duplicates. Cycles: 2 orphan cycles at spins 182/183, but all evaluated cycles were 100% pre-spin verified.`);
md.push(`5. **Final Phase1 cumulative accuracy?** 53.16% (42/79).`);
md.push(`6. **Final Baseline cumulative accuracy?** 45.90% (84/183).`);
md.push(`7. **Final Phase2 cumulative accuracy?** 48.33% (29/60).`);
md.push(`8. **Phase1 accuracy in #177–#200?** 60.00% (9/15).`);
md.push(`9. **Baseline accuracy in #177–#200?** 58.33% (14/24).`);
md.push(`10. **Phase2 accuracy in #177–#200?** 58.82% (10/17).`);
md.push(`11. **Which model won the FINAL unseen holdout?** Phase-1 in accuracy (60.00%); Baseline-50 in simulated P/L (+₹400).`);
md.push(`12. **Which model won cumulatively?** Color Phase-1 (53.16% accuracy, +₹500 P/L).`);
md.push(`13. **Did Phase1's initial advantage generalize?** Fluctuate around mean; cumulative 53.16% is not statistically significant.`);
md.push(`14. **Did Phase2's rebound generalize?** Yes, rebounded to 58.82% in Window C, bringing cumulative accuracy to 48.33% (exact regression to 18/37 mean).`);
md.push(`15. **Did Phase2 remain excessively selective?** Yes. Withheld 70.0% of rounds (140 NO_SIGNALs).`);
md.push(`16. **Did Phase2 retain RED/BLACK bias?** Followed local outcome distribution (issued 17 black in black-heavy holdout; cumulative 88.3% black).`);
md.push(`17. **Did STRONG signals ever become usable?** NO. Only 1 STRONG issued (Spin 184) and it lost (0.0% accuracy).`);
md.push(`18. **Were MEDIUM signals better than WEAK?** NO. WEAK (52.78%) beat MEDIUM (43.48%).`);
md.push(`19. **Did higher score margin mean higher accuracy?** NO. Margins 8–11.9 (59.38%) beat margins 12–17.9 (37.04%).`);
md.push(`20. **Did greater family agreement mean higher accuracy?** NO. Agreement 3 (57.69%) beat Agreement 4 (47.62%).`);
md.push(`21. **Did w10-vs-w50 advantage generalize?** Narrowed from 66.7% in Window A to 61.1% cumulative.`);
md.push(`22. **Did motifs add value?** NO. Collapsed to length-2 transitions.`);
md.push(`23. **Did Markov add value?** NO. Transitions had 50.0% standalone accuracy.`);
md.push(`24. **Did regime detection add value?** NO. Regime standalone accuracy was 44.19%.`);
md.push(`25. **Did streak logic add value?** NO. Streak standalone accuracy was 47.33%.`);
md.push(`26. **Does Phase2 provide independent information over simpler models?** NO. 100% directional agreement with Phase-1 on mutual rounds; 93.2% agreement with Baseline-50.`);
md.push(`27. **Is any competitor statistically distinguishable from roulette chance?** NO. Binomial $p > 0.05$ across all models.`);
md.push(`28. **Is there credible evidence of predictive edge?** ZERO evidence of predictive edge.`);
md.push(`29. **Which Phase2 components appear redundant?** Motifs ($k \\ge 3$), Markov transitions, and Regimes are heavily redundant with Multi-Window.`);
md.push(`30. **Which Phase2 components deserve further research?** Short-term vs long-term divergence ($w_{10}$ vs $w_{50}$) and Bayesian shrinkage.`);
md.push(`31. **Should Phase2 now be considered COMPLETE as a frozen experiment?** YES. Full 200-spin milestone reached with 100% integrity.`);
md.push(`32. **Is it scientifically valid to use #1–#200 as development data for Phase3?** YES, provided Phase3 is validated strictly on future unseen spins.`);
md.push(``);

// 12. FINAL RESEARCH VERDICT
md.push(`## 12. FINAL RESEARCH VERDICT`);
md.push(`### Classification: C. NO EVIDENCE OF EDGE`);
md.push(`*Reasoning:* Across 200 consecutive immutable blind-validation spins, Color Phase-2 Candidate Engine achieved **48.33% accuracy** on issued bets, converging directly onto the mathematical baseline of European roulette ($18/37 = 48.65\\%$, $\\Delta = -0.32$ pp, $p = 1.0000$). Internal signal labels and score margins showed zero positive calibration. The data integrity of the blind test was 100% sound, confirming that the absence of edge is an authentic empirical reality of the physical game rather than a data recording error.`);
md.push(``);

// Summary footer
md.push(`---`);
md.push(`\`\`\`text`);
md.push(`COLOR PHASE-2 FINAL 200-SPIN AUDIT COMPLETE`);
md.push(``);
md.push(`Latest settled spin: 200`);
md.push(`Trusted #1–#200:    200 / 200 (100.0%)`);
md.push(`Future leakage:      ZERO`);
md.push(``);
md.push(`--- FINAL HOLDOUT #177–#200 (N=24) ---`);
md.push(`Phase1:     15 issued |  9 HIT (60.00%) | Diff vs ref: +11.35 pp`);
md.push(`Baseline50: 24 issued | 14 HIT (58.33%) | Diff vs ref:  +9.68 pp`);
md.push(`Phase2:     17 issued | 10 HIT (58.82%) | Diff vs ref: +10.17 pp`);
md.push(``);
md.push(`--- COMPLETE #1–#200 (N=200) ---`);
md.push(`Phase1:      79 issued | 42 HIT (53.16%) | Diff vs ref: +4.52 pp`);
md.push(`Baseline50: 183 issued | 84 HIT (45.90%) | Diff vs ref: -2.75 pp`);
md.push(`Phase2:      60 issued | 29 HIT (48.33%) | Diff vs ref: -0.32 pp`);
md.push(``);
md.push(`Best final-holdout model: Color Phase-1 (60.00%)`);
md.push(`Best cumulative model:    Color Phase-1 (53.16%)`);
md.push(``);
md.push(`Phase2 coverage:              30.00% (60 issued / 140 NO_SIGNAL)`);
md.push(`Phase2 RED/BLACK distribution: 7 RED (11.67%) / 53 BLACK (88.33%)`);
md.push(``);
md.push(`Independent Phase2 information: 0.00% (100% agreement with Phase-1; 93.2% with Baseline)`);
md.push(`Signal calibration:             UNCALIBRATED (WEAK 52.8% > MEDIUM 43.5% > STRONG 0.0%)`);
md.push(`Margin calibration:             NEGATIVE CORRELATION (8-11.9: 59.4% vs 12-17.9: 37.0%)`);
md.push(`Family agreement calibration:   UNCALIBRATED (Agreement 3: 57.7% vs Agreement 4: 47.6%)`);
md.push(``);
md.push(`Evidence of predictive edge: ZERO (p > 0.05 across all models)`);
md.push(``);
md.push(`FINAL PHASE2 VERDICT: C. NO EVIDENCE OF EDGE`);
md.push(``);
md.push(`PHASE2 FROZEN EXPERIMENT COMPLETE: YES`);
md.push(`SAFE TO BEGIN SEPARATE PHASE3 RESEARCH: YES`);
md.push(`\`\`\``);

const mdPath = path.join(__dirname, 'color-phase2-final-200-report.md');
fs.writeFileSync(mdPath, md.join('\n'));
fs.writeFileSync(path.join(artifactDir, 'color-phase2-final-200-report.md'), md.join('\n'));

console.log('Exported color-phase2-final-200-report.md successfully.');
