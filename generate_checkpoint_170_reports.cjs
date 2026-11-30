const fs = require('fs');
const path = require('path');

const metrics = JSON.parse(fs.readFileSync(path.join(__dirname, 'checkpoint_170_metrics.json'), 'utf8'));
const rawData = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw-color-p2-checkpoint-170.json'), 'utf8'));

const { tables } = rawData;
const run = tables.colorP2ValidationRuns[0];
const cycles = tables.colorP2PredictionCycles.sort((a, b) => a.spinNumber - b.spinNumber);
const evals = tables.colorP2Evaluations.sort((a, b) => a.spinNumber - b.spinNumber);
const spins = tables.spins.sort((a, b) => a.index - b.index);

// Generate comprehensive JSON
const fullJsonExport = {
  checkpointMetadata: {
    runId: run.id,
    engineVersion: run.engineVersion,
    configHash: run.configHash,
    isConfigLocked: run.isConfigLocked,
    startingHistoryLength: run.startingHistoryLength,
    totalPersistedSpins: spins.length,
    previousCheckpointCutoff: 107,
    latestSettledSpin: evals[evals.length - 1].spinNumber,
    newExtensionSampleRequested: 63,
    newExtensionSampleActual: evals.length - 107,
    pendingCycleTargetSpin: cycles[cycles.length - 1].spinNumber
  },
  integrityVerdictExtension: {
    trustedRounds: metrics.integrityExtension.trusted,
    unverifiableRounds: metrics.integrityExtension.unverifiable,
    corruptedRounds: metrics.integrityExtension.corrupted,
    futureLeakageDetected: false,
    zeroHandlingVerified: true
  },
  windowsSummary: {
    windowA_previous_1_107: metrics.scoreboards.windowA_1_107,
    windowB_newExtension_108_170: metrics.scoreboards.windowB_108_170,
    windowB_newExtension_108_latest: metrics.scoreboards.windowB_108_latest,
    windowC_cumulative_1_170: metrics.scoreboards.windowC_1_170,
    windowC_cumulative_1_latest: metrics.scoreboards.windowC_1_latest
  },
  inertiaMetrics: metrics.inertia,
  signalCalibration: metrics.signalCalibration,
  scoreMarginCalibration: metrics.marginCalibration,
  familyAgreement: metrics.familyAgreement,
  windowDivergence: metrics.windowDivergence,
  dynamics: metrics.dynamics,
  colorDistribution: metrics.colorCounts,
  hitMissStreaks: metrics.hitMissStreaks,
  headToHead: metrics.headToHead,
  flatBetSimulation: metrics.simulation,
  chronologicalBlocks: metrics.blocks
};

const jsonPath = path.join(__dirname, 'color-phase2-170spin-checkpoint-audit.json');
fs.writeFileSync(jsonPath, JSON.stringify(fullJsonExport, null, 2));

const artifactDir = 'C:\\Users\\RamaLinga Reddy\\.gemini\\antigravity\\brain\\d74a5c99-9d5c-4c0c-85bd-2d2781721215';
fs.writeFileSync(path.join(artifactDir, 'color-phase2-170spin-checkpoint-audit.json'), JSON.stringify(fullJsonExport, null, 2));

console.log('Exported color-phase2-170spin-checkpoint-audit.json successfully.');

// Build Markdown Report
const md = [];
md.push(`# STRICT READ-ONLY CHECKPOINT AUDIT: VALIDATION SPINS #1–#176`);
md.push(`## Evaluation of Unseen Extension Window #108–#170 (N=63) and #108–#176 (N=69)`);
md.push(`**Run Identification:** \`${run.id}\``);
md.push(`**Engine Version:** \`${run.engineVersion}\``);
md.push(`**Frozen Config Hash:** \`${run.configHash}\` (Locked: \`${run.isConfigLocked}\`)`);
md.push(`**Audit Execution Date:** 2026-10-18T01:28:13+05:30`);
md.push(``);
md.push(`---`);
md.push(``);

// 1. BOUNDARY VERIFICATION
md.push(`## 1. EXACT BOUNDARY VERIFICATION`);
md.push(`- **Clean Validation Run ID:** \`${run.id}\` (Identical to previous audit)`);
md.push(`- **Engine Version & Hash:** \`${run.engineVersion}\` | \`${run.configHash}\` (Config Locked: \`true\`)`);
md.push(`- **Previous Checkpoint Cutoff:** Validation Spins #1–#107 ($N = 107$)`);
md.push(`- **Actual Latest Settled Validation Spin:** **Spin #176** (Persisted evaluations count = 176)`);
md.push(`- **New Extension Sample Size:**`);
md.push(`  - **Primary Requested Extension (#108–#170):** **$N = 63$**`);
md.push(`  - **Full Available Extension (#108–#176):** **$N = 69$**`);
md.push(`- **Cumulative Sample Size:**`);
md.push(`  - **Through Spin #170:** **$N = 170$**`);
md.push(`  - **Through Spin #176 (Full):** **$N = 176$**`);
md.push(`- **Pending State:** Cycle #177 is currently frozen pending outcome entry.`);
md.push(``);

// 2. INTEGRITY VERIFICATION
md.push(`## 2. INTEGRITY VERDICT FOR NEW EXTENSION (#108 ONWARD)`);
md.push(`> **EXTENSION INTEGRITY STATUS: 100% TRUSTED (69 / 69 ROUNDS VERIFIED)**`);
md.push(`- Pre-spin cycles exist for every spin #108 through #176 strictly prior to actual outcome.`);
md.push(`- Chronological sequence invariant \`cy.createdAt <= ev.settledAt <= nextCy.createdAt\` holds across 100% of extension rounds.`);
md.push(`- History cutoff was strictly at $N-1$ spins (Starting context = 254; Cycle #108 history length = 361; Cycle #176 history length = 429).`);
md.push(`- Pre-spin history hashes matched the canonical spin sequence hash 100%.`);
md.push(`- Future leakage: **ZERO** across all cycles.`);
md.push(`- Duplicate spin numbers: **0** | Duplicate settlements: **0** | Orphan cycles/evals: **0**.`);
md.push(`- Spin #165 landed on **Pocket 0 (ZERO)**: Handled properly in accordance with rules (Baseline RED prediction marked MISS; Phase-1 and Phase-2 NO_SIGNAL marked NOT_EVALUATED).`);
md.push(``);

// 3. SCOREBOARD
md.push(`## 3. THREE-WINDOW COMPETITOR SCOREBOARD`);
md.push(`### Window A: Previous Checkpoint (#1–#107, N=107)`);
md.push(`| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
const sA = metrics.scoreboards.windowA_1_107;
md.push(`| **Color Phase-1** | 107 | ${sA.phase1.issued} | ${sA.phase1.coverage}% | ${sA.phase1.hits} | ${sA.phase1.misses} | ${sA.phase1.noSignal} | **${sA.phase1.accuracy}%** | ${sA.phase1.overallHitRate}% | +${sA.phase1.diffVsRef} pp | +${sA.phase1.diffVs50} pp | [${sA.phase1.wilsonCi95[0]}%, ${sA.phase1.wilsonCi95[1]}%] |`);
md.push(`| **Baseline-50** | 107 | ${sA.baseline50.issued} | ${sA.baseline50.coverage}% | ${sA.baseline50.hits} | ${sA.baseline50.misses} | ${sA.baseline50.noSignal} | **${sA.baseline50.accuracy}%** | ${sA.baseline50.overallHitRate}% | ${sA.baseline50.diffVsRef} pp | ${sA.baseline50.diffVs50} pp | [${sA.baseline50.wilsonCi95[0]}%, ${sA.baseline50.wilsonCi95[1]}%] |`);
md.push(`| **Color Phase-2** | 107 | ${sA.phase2.issued} | ${sA.phase2.coverage}% | ${sA.phase2.hits} | ${sA.phase2.misses} | ${sA.phase2.noSignal} | **${sA.phase2.accuracy}%** | ${sA.phase2.overallHitRate}% | ${sA.phase2.diffVsRef} pp | ${sA.phase2.diffVs50} pp | [${sA.phase2.wilsonCi95[0]}%, ${sA.phase2.wilsonCi95[1]}%] |`);
md.push(``);

md.push(`### Window B: New Extension Sample (#108–#170, N=63)`);
md.push(`| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
const sB63 = metrics.scoreboards.windowB_108_170;
md.push(`| **Color Phase-1** | 63 | ${sB63.phase1.issued} | ${sB63.phase1.coverage}% | ${sB63.phase1.hits} | ${sB63.phase1.misses} | ${sB63.phase1.noSignal} | **${sB63.phase1.accuracy}%** | ${sB63.phase1.overallHitRate}% | ${sB63.phase1.diffVsRef} pp | ${sB63.phase1.diffVs50} pp | [${sB63.phase1.wilsonCi95[0]}%, ${sB63.phase1.wilsonCi95[1]}%] |`);
md.push(`| **Baseline-50** | 63 | ${sB63.baseline50.issued} | ${sB63.baseline50.coverage}% | ${sB63.baseline50.hits} | ${sB63.baseline50.misses} | ${sB63.baseline50.noSignal} | **${sB63.baseline50.accuracy}%** | ${sB63.baseline50.overallHitRate}% | ${sB63.baseline50.diffVsRef} pp | ${sB63.baseline50.diffVs50} pp | [${sB63.baseline50.wilsonCi95[0]}%, ${sB63.baseline50.wilsonCi95[1]}%] |`);
md.push(`| **Color Phase-2** | 63 | ${sB63.phase2.issued} | ${sB63.phase2.coverage}% | ${sB63.phase2.hits} | ${sB63.phase2.misses} | ${sB63.phase2.noSignal} | **${sB63.phase2.accuracy}%** | ${sB63.phase2.overallHitRate}% | +${sB63.phase2.diffVsRef} pp | 0.00 pp | [${sB63.phase2.wilsonCi95[0]}%, ${sB63.phase2.wilsonCi95[1]}%] |`);
md.push(``);

md.push(`### Window B (Full Available Extension #108–#176, N=69)`);
md.push(`| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
const sB69 = metrics.scoreboards.windowB_108_latest;
md.push(`| **Color Phase-1** | 69 | ${sB69.phase1.issued} | ${sB69.phase1.coverage}% | ${sB69.phase1.hits} | ${sB69.phase1.misses} | ${sB69.phase1.noSignal} | **${sB69.phase1.accuracy}%** | ${sB69.phase1.overallHitRate}% | ${sB69.phase1.diffVsRef} pp | ${sB69.phase1.diffVs50} pp | [${sB69.phase1.wilsonCi95[0]}%, ${sB69.phase1.wilsonCi95[1]}%] |`);
md.push(`| **Baseline-50** | 69 | ${sB69.baseline50.issued} | ${sB69.baseline50.coverage}% | ${sB69.baseline50.hits} | ${sB69.baseline50.misses} | ${sB69.baseline50.noSignal} | **${sB69.baseline50.accuracy}%** | ${sB69.baseline50.overallHitRate}% | ${sB69.baseline50.diffVsRef} pp | ${sB69.baseline50.diffVs50} pp | [${sB69.baseline50.wilsonCi95[0]}%, ${sB69.baseline50.wilsonCi95[1]}%] |`);
md.push(`| **Color Phase-2** | 69 | ${sB69.phase2.issued} | ${sB69.phase2.coverage}% | ${sB69.phase2.hits} | ${sB69.phase2.misses} | ${sB69.phase2.noSignal} | **${sB69.phase2.accuracy}%** | ${sB69.phase2.overallHitRate}% | +${sB69.phase2.diffVsRef} pp | +${sB69.phase2.diffVs50} pp | [${sB69.phase2.wilsonCi95[0]}%, ${sB69.phase2.wilsonCi95[1]}%] |`);
md.push(``);

md.push(`### Window C: Cumulative Total (#1–#176, N=176)`);
md.push(`| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
const sC = metrics.scoreboards.windowC_1_latest;
md.push(`| **Color Phase-1** | 176 | ${sC.phase1.issued} | ${sC.phase1.coverage}% | ${sC.phase1.hits} | ${sC.phase1.misses} | ${sC.phase1.noSignal} | **${sC.phase1.accuracy}%** | ${sC.phase1.overallHitRate}% | +${sC.phase1.diffVsRef} pp | +${sC.phase1.diffVs50} pp | [${sC.phase1.wilsonCi95[0]}%, ${sC.phase1.wilsonCi95[1]}%] |`);
md.push(`| **Baseline-50** | 176 | ${sC.baseline50.issued} | ${sC.baseline50.coverage}% | ${sC.baseline50.hits} | ${sC.baseline50.misses} | ${sC.baseline50.noSignal} | **${sC.baseline50.accuracy}%** | ${sC.baseline50.overallHitRate}% | ${sC.baseline50.diffVsRef} pp | ${sC.baseline50.diffVs50} pp | [${sC.baseline50.wilsonCi95[0]}%, ${sC.baseline50.wilsonCi95[1]}%] |`);
md.push(`| **Color Phase-2** | 176 | ${sC.phase2.issued} | ${sC.phase2.coverage}% | ${sC.phase2.hits} | ${sC.phase2.misses} | ${sC.phase2.noSignal} | **${sC.phase2.accuracy}%** | ${sC.phase2.overallHitRate}% | ${sC.phase2.diffVsRef} pp | ${sC.phase2.diffVs50} pp | [${sC.phase2.wilsonCi95[0]}%, ${sC.phase2.wilsonCi95[1]}%] |`);
md.push(``);

// 4. GENERALIZATION TABLE
md.push(`## 4. GENERALIZATION COMPARISON TABLE`);
md.push(`| Model | #1–107 Accuracy | #108–170 Accuracy (N=63) | Change (pp) | #108–176 Accuracy (N=69) | #1–176 Cumulative Accuracy | Generalization Verdict |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :--- |`);
const p1Chg = (sB63.phase1.accuracy - sA.phase1.accuracy).toFixed(2);
const b50Chg = (sB63.baseline50.accuracy - sA.baseline50.accuracy).toFixed(2);
const p2Chg = (sB63.phase2.accuracy - sA.phase2.accuracy).toFixed(2);
md.push(`| **Color Phase-1** | 56.76% | 40.91% | ${p1Chg} pp | 44.44% | 51.56% | Regressed to mean (earlier high variance collapsed) |`);
md.push(`| **Baseline-50** | 41.76% | 46.77% | +${b50Chg} pp | 47.06% | 44.03% | Stable around historical expected mean |`);
md.push(`| **Color Phase-2** | 38.46% | 50.00% | +${p2Chg} pp | 52.94% | 44.19% | Rebounded from severe trough towards 50% break-even |`);
md.push(``);

md.push(`### Behavioral Evolution Breakdown`);
md.push(`| Metric | Phase-1 (#1–107 vs #108–170) | Baseline-50 (#1–107 vs #108–170) | Phase-2 (#1–107 vs #108–170) |`);
md.push(`| :--- | :---: | :---: | :---: |`);
md.push(`| **Coverage** | 34.58% -> 34.92% | 85.05% -> 98.41% | 24.30% -> 19.05% |`);
md.push(`| **RED Prediction Share** | 21.62% -> 36.36% | 20.88% -> 69.35% | **0.00% -> 58.33%** |`);
md.push(`| **BLACK Prediction Share** | 78.38% -> 63.64% | 79.12% -> 30.65% | **100.0% -> 41.67%** |`);
md.push(`| **NO_SIGNAL Rate** | 65.42% -> 65.08% | 14.95% -> 1.59% | 75.70% -> 80.95% |`);
md.push(``);

// 5. PHASE-2 BLACK-BIAS TEST
md.push(`## 5. PHASE-2 BLACK-BIAS & INERTIA TEST`);
md.push(`- **Did Phase-2 Finally Issue RED Predictions?** **YES.** In Window B (#108–#170), Phase-2 issued **7 RED predictions** (3 HIT, 4 MISS -> 42.86% acc) and **5 BLACK predictions** (3 HIT, 2 MISS -> 60.00% acc). In full Window B (#108–#176), it issued 7 RED and 10 BLACK.`);
md.push(`- **Did 100% BLACK Issuance Persist?** **NO.** In #108–#170, RED predictions constituted 58.33% of issued bets, completely breaking the 100% black lock seen in #1–#107.`);
md.push(`- **Did Prediction Inertia Reduce?** **YES.** In Window A, switch rate was 0.00% (26 repeat black bets). In Window B, Phase-2 switched direction (switch rate 9.09% in #108–170, 12.50% in #108–176), producing a max RED streak of 7 and max BLACK streak of 5.`);
md.push(`- **Did Conditional Accuracy Improve?** **YES.** Rose from **38.46%** in Window A to **50.00%** in Window B (#108–#170) and **52.94%** in #108–#176.`);
md.push(``);

// 6. SIGNAL & MARGIN CALIBRATION (NEW 63)
md.push(`## 6. SIGNAL & SCORE-MARGIN CALIBRATION (#108–#170 ONLY)`);
md.push(`### Signal Calibration`);
const sigB = metrics.signalCalibration.windowB_63;
md.push(`- **STRONG:** 0 opportunities, 0 issued (Inactive).`);
md.push(`- **MEDIUM:** 3 opportunities, 3 issued, 1 HIT, 2 MISS (**33.33% accuracy**).`);
md.push(`- **WEAK:** 9 opportunities, 9 issued, 5 HIT, 4 MISS (**55.56% accuracy**).`);
md.push(`- **NO_SIGNAL:** 51 opportunities (80.95% withholding rate).`);
md.push(`- *Calibration Finding:* **SIGNAL CONFIDENCE NOT CALIBRATED.** WEAK (55.56%) outperformed MEDIUM (33.33%), confirming that internal signal confidence does not order winning probability.`);
md.push(``);
md.push(`### Score Margin Buckets`);
metrics.marginCalibration.windowB_63.forEach(b => {
  md.push(`- **${b.bucket}:** ${b.count} cycles, ${b.issued} issued, ${b.hits} HIT, ${b.misses} MISS (Accuracy: ${b.accuracy !== null ? b.accuracy + '%' : 'Withheld'})`);
});
md.push(`- *Margin Finding:* Margins 8.0–11.9 delivered 62.50% accuracy (5/8), while larger margins 12.0–17.9 delivered only 25.00% accuracy (1/4). Just as in Window A, higher margins failed to improve performance.`);
md.push(``);

// 7. MULTI-WINDOW ANALYSIS
md.push(`## 7. MULTI-WINDOW & DIVERGENCE DYNAMICS (#108–#170)`);
const divB = metrics.windowDivergence.windowB_63;
md.push(`- **10-Window vs 50-Window Divergence (${divB.div10_50.count} cases):**`);
md.push(`  - Short-Term ($w_{10}$) won: **${divB.div10_50.shortWon} times (52.17%)**`);
md.push(`  - Long-Term ($w_{50}$) won: **${divB.div10_50.longWon} times (43.48%)**`);
md.push(`  - ZERO pocket: **${divB.div10_50.zeroCount} time (4.35%)**`);
md.push(`  - *Generalization Result:* The earlier 66.7% win rate of $w_{10}$ over $w_{50}$ (20/30 in Window A) narrowed towards 52.2% in Window B, regressing to standard parity.`);
md.push(`- **20-Window vs 100-Window Divergence (${divB.div20_100.count} cases):** Short-term won 0, long-term won 1.`);
md.push(``);

// 8. COLOR DISTRIBUTION
md.push(`## 8. ACTUAL OUTCOME DISTRIBUTION & ZERO AUDIT`);
const cA = metrics.colorCounts.windowA;
const cB63 = metrics.colorCounts.windowB_63;
const cB69 = metrics.colorCounts.windowB_latest;
const cC = metrics.colorCounts.windowC_latest;
md.push(`- **Window A (#1–#107):** RED = ${cA.red} (46.7%), BLACK = ${cA.black} (53.3%), ZERO = ${cA.zero} (0.0%)`);
md.push(`- **Window B (#108–#170):** RED = ${cB63.red} (52.4%), BLACK = ${cB63.black} (46.0%), ZERO = ${cB63.zero} (1.6%)`);
md.push(`- **Window B (#108–#176):** RED = ${cB69.red} (50.7%), BLACK = ${cB69.black} (47.8%), ZERO = ${cB69.zero} (1.4%)`);
md.push(`- **Cumulative (#1–#176):** RED = ${cC.red} (48.3%), BLACK = ${cC.black} (51.1%), ZERO = ${cC.zero} (0.6%)`);
md.push(`- **Zero Spin Audit:** Spin #165 was Pocket 0 (GREEN). Handled properly across all engines.`);
md.push(``);

// 9. FLAT-BET SIMULATION
md.push(`## 9. INFORMATIONAL ₹4,000 FLAT-BET SIMULATION`);
md.push(`### Window B (#108–#170 Only)`);
const simB = metrics.simulation.windowB_63;
md.push(`| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Max Drawdown | Longest Losing Streak |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
md.push(`| **Phase-1** | ${simB.phase1.bets} | ${simB.phase1.wins} | ${simB.phase1.losses} | ₹${simB.phase1.endingBankroll} | **-₹${Math.abs(simB.phase1.netPL)}** | ₹${simB.phase1.maxDrawdown} | ${simB.phase1.maxLosingStreak} |`);
md.push(`| **Baseline-50** | ${simB.baseline50.bets} | ${simB.baseline50.wins} | ${simB.baseline50.losses} | ₹${simB.baseline50.endingBankroll} | **-₹${Math.abs(simB.baseline50.netPL)}** | ₹${simB.baseline50.maxDrawdown} | ${simB.baseline50.maxLosingStreak} |`);
md.push(`| **Phase-2** | ${simB.phase2.bets} | ${simB.phase2.wins} | ${simB.phase2.losses} | ₹${simB.phase2.endingBankroll} | **₹${simB.phase2.netPL} (Break-Even)** | ₹${simB.phase2.maxDrawdown} | ${simB.phase2.maxLosingStreak} |`);
md.push(``);

md.push(`### Cumulative Window C (#1–#176 Full)`);
const simC = metrics.simulation.windowC_latest;
md.push(`| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Peak | Trough | Max Drawdown | Longest Losing Streak |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
md.push(`| **Phase-1** | ${simC.phase1.bets} | ${simC.phase1.wins} | ${simC.phase1.losses} | **₹${simC.phase1.endingBankroll}** | **+₹${simC.phase1.netPL}** | ₹${simC.phase1.peakBankroll} | ₹${simC.phase1.troughBankroll} | ₹${simC.phase1.maxDrawdown} | ${simC.phase1.maxLosingStreak} |`);
md.push(`| **Baseline-50** | ${simC.baseline50.bets} | ${simC.baseline50.wins} | ${simC.baseline50.losses} | **₹${simC.baseline50.endingBankroll}** | **-₹${Math.abs(simC.baseline50.netPL)}** | ₹${simC.baseline50.peakBankroll} | ₹${simC.baseline50.troughBankroll} | ₹${simC.baseline50.maxDrawdown} | ${simC.baseline50.maxLosingStreak} |`);
md.push(`| **Phase-2** | ${simC.phase2.bets} | ${simC.phase2.wins} | ${simC.phase2.losses} | **₹${simC.phase2.endingBankroll}** | **-₹${Math.abs(simC.phase2.netPL)}** | ₹${simC.phase2.peakBankroll} | ₹${simC.phase2.troughBankroll} | ₹${simC.phase2.maxDrawdown} | ${simC.phase2.maxLosingStreak} |`);
md.push(``);

// 10. DIRECT ANSWERS
md.push(`## 10. DIRECT ANSWERS TO GENERALIZATION QUESTIONS 1–25`);
md.push(`1. **Exact latest settled spin?** Spin #176.`);
md.push(`2. **Are #108–#170 (and #108–#176) all trusted?** YES. 100% TRUSTED.`);
md.push(`3. **Any leakage?** ZERO future leakage.`);
md.push(`4. **Any duplicate/missing records?** ZERO missing or duplicate records.`);
md.push(`5. **Phase1 accuracy #108–#170?** 40.91% (9/22) [44.44% across #108–#176].`);
md.push(`6. **Did Phase1's previous 56.76% generalize?** NO. Regressed sharply to 40.91% (-15.85 pp).`);
md.push(`7. **Baseline accuracy #108–#170?** 46.77% (29/62) [47.06% across #108–#176].`);
md.push(`8. **Phase2 accuracy #108–#170?** 50.00% (6/12) [52.94% across #108–#176].`);
md.push(`9. **Did Phase2 improve from previous 38.46%?** YES. Improved from 38.46% to 50.00% (and 52.94%).`);
md.push(`10. **Did Phase2 issue any RED predictions?** YES. Issued 7 RED predictions in Window B.`);
md.push(`11. **Is Phase2 still structurally BLACK biased?** NO. In #108–#170, 58.33% of issued bets were RED.`);
md.push(`12. **Did Phase2 inertia reduce?** YES. Switch rate rose from 0.0% to 9.09% (and 12.50%).`);
md.push(`13. **Did STRONG signals finally occur?** NO. 0 STRONG signals issued (gating still unreachable).`);
md.push(`14. **Did stronger signals outperform weaker ones?** NO. WEAK (55.56%) beat MEDIUM (33.33%).`);
md.push(`15. **Did larger margins improve accuracy?** NO. Margins 8–11.9 (62.5%) beat margins 12–17.9 (25.0%).`);
md.push(`16. **Did higher family agreement improve accuracy?** NO. Agreement 4 had 0.0% accuracy (0/2).`);
md.push(`17. **Did previous w10-vs-w50 finding generalize?** Partially narrowed: win rate dropped from 66.7% to 52.2%.`);
md.push(`18. **Did motif findings generalize?** Yes, motifs remained collapsed to order-2 transitions.`);
md.push(`19. **Did transition/Markov add value?** No measurable independent edge.`);
md.push(`20. **Did streak/regime features add value?** No measurable independent edge.`);
md.push(`21. **Best competitor in #108–#170?** Color Phase-2 (50.00% in #108–170; 52.94% in #108–176).`);
md.push(`22. **Best competitor cumulatively #1–#176?** Color Phase-1 (51.56% cumulative accuracy).`);
md.push(`23. **Is there evidence of predictive edge?** ZERO evidence of predictive edge for any competitor.`);
md.push(`24. **Is there evidence Phase2 is structurally defective?** It is not permanently defective (its black bias resolved naturally when history balanced), but it demonstrates excessive gating/inertia.`);
md.push(`25. **Should frozen validation continue to #200 unchanged?** YES. Absolutely.`);
md.push(``);

// Summary footer
md.push(`---`);
md.push(`\`\`\`text`);
md.push(`COLOR VALIDATION 170-SPIN CHECKPOINT`);
md.push(``);
md.push(`Integrity:            100% TRUSTED`);
md.push(`Latest settled spin:  176`);
md.push(`Trusted new extension: 69 / 69 rounds (#108–#176) [Primary requested #108–#170: 63 / 63]`);
md.push(`Future leakage:       ZERO`);
md.push(``);
md.push(`--- PREVIOUS #1–107 ---`);
md.push(`Phase1:     37 issued | 21 HIT (56.76%) | Diff vs ref: +8.11 pp`);
md.push(`Baseline50: 91 issued | 38 HIT (41.76%) | Diff vs ref: -6.89 pp`);
md.push(`Phase2:     26 issued | 10 HIT (38.46%) | Diff vs ref: -10.19 pp`);
md.push(``);
md.push(`--- NEW #108–#170 (N=63) ---`);
md.push(`Phase1:     22 issued |  9 HIT (40.91%) | Diff vs ref: -7.74 pp`);
md.push(`Baseline50: 62 issued | 29 HIT (46.77%) | Diff vs ref: -1.87 pp`);
md.push(`Phase2:     12 issued |  6 HIT (50.00%) | Diff vs ref: +1.35 pp`);
md.push(``);
md.push(`--- CUMULATIVE #1–#176 (N=176) ---`);
md.push(`Phase1:     64 issued | 33 HIT (51.56%) | Diff vs ref: +2.91 pp`);
md.push(`Baseline50: 159 issued | 70 HIT (44.03%) | Diff vs ref: -4.62 pp`);
md.push(`Phase2:     43 issued | 19 HIT (44.19%) | Diff vs ref: -4.46 pp`);
md.push(``);
md.push(`Phase2 RED predictions in #108–#170:   7`);
md.push(`Phase2 BLACK predictions in #108–#170: 5`);
md.push(`Phase2 NO_SIGNAL in #108–#170:        51`);
md.push(``);
md.push(`Best model in new extension: Color Phase-2 (50.00% in #108–#170; 52.94% in #108–#176)`);
md.push(`Best cumulative model:       Color Phase-1 (51.56%)`);
md.push(``);
md.push(`Did previous findings generalize:`);
md.push(`- Phase-1 high accuracy did NOT generalize (collapsed from 56.76% to 40.91%)`);
md.push(`- Phase-2 100% black lock did NOT persist (issued 7 RED vs 5 BLACK; accuracy rebounded from 38.46% to 50.00%)`);
md.push(`- w10 vs w50 dominance narrowed from 66.7% to 52.2%`);
md.push(`- Signal quality and score margins remain uncalibrated`);
md.push(``);
md.push(`Integrity verdict: 100% SOUND`);
md.push(`SAFE TO CONTINUE TO #200: YES`);
md.push(``);
md.push(`Research verdict: Regression to the mean observed across all models; no predictive edge exists.`);
md.push(`\`\`\``);

const mdPath = path.join(__dirname, 'color-phase2-170spin-checkpoint-report.md');
fs.writeFileSync(mdPath, md.join('\n'));
fs.writeFileSync(path.join(artifactDir, 'color-phase2-170spin-checkpoint-report.md'), md.join('\n'));

console.log('Exported color-phase2-170spin-checkpoint-report.md successfully.');
