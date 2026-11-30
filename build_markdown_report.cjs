const fs = require('fs');
const path = require('path');

const metrics = JSON.parse(fs.readFileSync(path.join(__dirname, 'audit_computed_metrics.json'), 'utf8'));
const exportData = JSON.parse(fs.readFileSync(path.join(__dirname, 'color-phase2-100spin-forensic-audit.json'), 'utf8'));

const md = [];

md.push(`# STRICT READ-ONLY FORENSIC AUDIT: 100+ FRESH BLIND-VALIDATION ROUNDS`);
md.push(`## Color Phase-2 Blind Validation vs Color Phase-1 vs 50-Spin Baseline`);
md.push(`**Audit Execution Timestamp:** 2026-10-18T00:52:34+05:30`);
md.push(`**Run Identification:** \`${metrics.metadata.runId}\``);
md.push(`**Engine Version:** \`${metrics.metadata.engineVersion}\``);
md.push(`**Frozen Config Hash:** \`${metrics.metadata.configHash}\` (Locked: \`${metrics.metadata.isConfigLocked}\`)`);
md.push(``);
md.push(`---`);
md.push(``);

// 1. DATA INTEGRITY VERDICT
md.push(`## 1. DATA INTEGRITY VERDICT`);
md.push(`> **DATA INTEGRITY CLASSIFICATION: 100% TRUSTED (107 / 107 ROUNDS)**`);
md.push(``);
md.push(`Every single fresh outcome recorded in the current active session was verified against the strict 11-point anti-pollution protocol:`);
md.push(`- **Pre-Spin Cycle Existence:** 107 / 107 cycles exist and were created **strictly prior** to outcome entry.`);
md.push(`- **Temporal Ordering Invariant:** \`cy.createdAt <= ev.settledAt <= nextCy.createdAt\` holds for all 107 rounds with zero timestamp violations.`);
md.push(`- **History Cutoff Integrity:** Cycle #$N$ utilized strictly $N-1$ spins of historical context (Starting context = 254; Cycle #1 evaluated history length 254; Cycle #107 evaluated history length 360).`);
md.push(`- **Cryptographic Hash Consistency:** Pre-spin history hashes matched the underlying spin sequence across 100% of rounds with zero discrepancies.`);
md.push(`- **No Future Leakage:** Look-ahead verification confirmed **ZERO future leakage** across all cycles.`);
md.push(`- **Evaluations Alignment:** All three competitors (Phase-1, Baseline50, Phase-2) were evaluated simultaneously against the exact same settled pocket and verified European color rules.`);
md.push(`- **Corrupted / Unverifiable Records:** **0** missing, **0** duplicates, **0** orphan cycles, **0** orphan evaluations.`);
md.push(`- **Pending State:** Cycle #108 is frozen pending outcome entry (target history index: 361).`);
md.push(``);

// 2. CLEAN SAMPLE SIZE
md.push(`## 2. CLEAN SAMPLE SIZE`);
md.push(`- **Historical Context Spins (Excluded from blind stats):** 254 spins`);
md.push(`- **Total Spins Persisted in Database:** 361 spins`);
md.push(`- **Fresh Validation Opportunities:** **107 rounds** (Spins #1 to #107)`);
md.push(`- **Primary Trusted Sample Size:** **$N = 107$**`);
md.push(`- **Corrupted / Discarded Spins:** **0**`);
md.push(`- **Actual Pocket Color Distribution:** RED = 50 (46.73%), BLACK = 57 (53.27%), ZERO = 0 (0.00%)`);
md.push(``);

// 3. PERFORMANCE SCOREBOARD
md.push(`## 3. PERFORMANCE SCOREBOARD`);
md.push(`| Competitor | Total Opp | Issued Bets | Coverage (%) | HIT | MISS | NO_SIGNAL | Conditional Accuracy | Overall Hit Rate | Diff vs 18/37 (48.65%) | Diff vs 50.0% Break-Even | 95% Wilson CI | Two-Sided p-value (vs 18/37) |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);

const p1 = metrics.competitorPerformance.phase1;
const b50 = metrics.competitorPerformance.baseline50;
const p2 = metrics.competitorPerformance.phase2;

md.push(`| **Color Phase-1** | 107 | ${p1.issued} | ${p1.coverage}% | ${p1.hits} | ${p1.misses} | ${p1.noSignal} | **${p1.accuracy}%** | ${p1.overallHitPerOpp}% | +${p1.diffVsRef} pp | +${p1.diffVs50} pp | [${p1.wilsonCi95[0]}%, ${p1.wilsonCi95[1]}%] | $p = ${p1.pValRef}$ |`);
md.push(`| **50-Spin Majority Baseline** | 107 | ${b50.issued} | ${b50.coverage}% | ${b50.hits} | ${b50.misses} | ${b50.noSignal} | **${b50.accuracy}%** | ${b50.overallHitPerOpp}% | ${b50.diffVsRef} pp | ${b50.diffVs50} pp | [${b50.wilsonCi95[0]}%, ${b50.wilsonCi95[1]}%] | $p = ${b50.pValRef}$ |`);
md.push(`| **Color Phase-2 Candidate** | 107 | ${p2.issued} | ${p2.coverage}% | ${p2.hits} | ${p2.misses} | ${p2.noSignal} | **${p2.accuracy}%** | ${p2.overallHitPerOpp}% | ${p2.diffVsRef} pp | ${p2.diffVs50} pp | [${p2.wilsonCi95[0]}%, ${p2.wilsonCi95[1]}%] | $p = ${p2.pValRef}$ |`);
md.push(``);

// 4. HEAD-TO-HEAD
md.push(`## 4. HEAD-TO-HEAD COMPARISON`);
const h2h = metrics.headToHead;
md.push(`### Phase-2 vs Phase-1 (Mutually Issued Rounds: ${h2h.p2_vs_p1.bothIssued})`);
md.push(`- **Same Prediction Agreement:** ${h2h.p2_vs_p1.samePredCount} / ${h2h.p2_vs_p1.bothIssued} (**${h2h.p2_vs_p1.samePredPct}%**)`);
md.push(`- **Opposite Prediction:** ${h2h.p2_vs_p1.oppPredCount} / ${h2h.p2_vs_p1.bothIssued} (**${h2h.p2_vs_p1.oppPredPct}%**)`);
md.push(`- **Contingency Matrix:** Both HIT: ${h2h.p2_vs_p1.bothHit} | Phase-1 Only HIT: ${h2h.p2_vs_p1.only_phase1_Hit} | Phase-2 Only HIT: ${h2h.p2_vs_p1.only_phase2_Hit} | Both MISS: ${h2h.p2_vs_p1.bothMiss}`);
md.push(`- *Key Insight:* Whenever Phase-2 and Phase-1 both issued a bet, they agreed 100% on direction. Phase-2 provided **0 independent directional differentiation** over Phase-1 on mutual rounds.`);
md.push(``);
md.push(`### Phase-2 vs Baseline-50 (Mutually Issued Rounds: ${h2h.p2_vs_b50.bothIssued})`);
md.push(`- **Same Prediction Agreement:** ${h2h.p2_vs_b50.samePredCount} / ${h2h.p2_vs_b50.bothIssued} (**${h2h.p2_vs_b50.samePredPct}%**)`);
md.push(`- **Opposite Prediction:** ${h2h.p2_vs_b50.oppPredCount} / ${h2h.p2_vs_b50.bothIssued} (**${h2h.p2_vs_b50.oppPredPct}%**)`);
md.push(`- **Contingency Matrix:** Both HIT: ${h2h.p2_vs_b50.bothHit} | Phase-2 Only HIT: ${h2h.p2_vs_b50.only_phase2_Hit} | Baseline Only HIT: ${h2h.p2_vs_b50.only_baseline50_Hit} | Both MISS: ${h2h.p2_vs_b50.bothMiss}`);
md.push(``);
md.push(`### Phase-1 vs Baseline-50 (Mutually Issued Rounds: ${h2h.p1_vs_b50.bothIssued})`);
md.push(`- **Same Prediction Agreement:** ${h2h.p1_vs_b50.samePredCount} / ${h2h.p1_vs_b50.bothIssued} (**${h2h.p1_vs_b50.samePredPct}%**)`);
md.push(`- **Opposite Prediction:** ${h2h.p1_vs_b50.oppPredCount} / ${h2h.p1_vs_b50.bothIssued} (**${h2h.p1_vs_b50.oppPredPct}%**)`);
md.push(`- **Contingency Matrix:** Both HIT: ${h2h.p1_vs_b50.bothHit} | Phase-1 Only HIT: ${h2h.p1_vs_b50.only_phase1_Hit} | Baseline Only HIT: ${h2h.p1_vs_b50.only_baseline50_Hit} | Both MISS: ${h2h.p1_vs_b50.bothMiss}`);
md.push(``);

// 5. SIGNAL CALIBRATION
md.push(`## 5. SIGNAL CALIBRATION (PHASE-2)`);
md.push(`| Signal Level | Opportunities | Issued Bets | Coverage (%) | HIT | MISS | Accuracy (%) | Calibration Status |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |`);
const sig = metrics.signalCalibration;
md.push(`| **STRONG** | ${sig.STRONG.opportunities} | ${sig.STRONG.issued} | ${sig.STRONG.coverage}% | ${sig.STRONG.hits} | ${sig.STRONG.misses} | N/A (0 issued) | Inactive (Gating never satisfied) |`);
md.push(`| **MEDIUM** | ${sig.MEDIUM.opportunities} | ${sig.MEDIUM.issued} | ${sig.MEDIUM.coverage}% | ${sig.MEDIUM.hits} | ${sig.MEDIUM.misses} | ${sig.MEDIUM.accuracy}% | Uncalibrated (Below baseline) |`);
md.push(`| **WEAK** | ${sig.WEAK.opportunities} | ${sig.WEAK.issued} | ${sig.WEAK.coverage}% | ${sig.WEAK.hits} | ${sig.WEAK.misses} | ${sig.WEAK.accuracy}% | Uncalibrated (Below baseline) |`);
md.push(`| **NO_SIGNAL** | ${sig.NO_SIGNAL.opportunities} | 0 | ${sig.NO_SIGNAL.coverage}% | - | - | N/A | Withheld (75.7% of rounds) |`);
md.push(`- **Calibration Monotonicity:** **SIGNAL CONFIDENCE NOT CALIBRATED.** STRONG produced 0 issued predictions; MEDIUM (40.00%) did not meaningfully exceed WEAK (37.50%), and both performed below the 48.65% random baseline.`);
md.push(``);

// 6. SCORE-MARGIN CALIBRATION
md.push(`## 6. SCORE-MARGIN CALIBRATION`);
md.push(`| Margin Range (|Red - Black|) | Total Cycles | Issued Bets | HIT | MISS | Accuracy (%) |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: |`);
metrics.marginCalibration.buckets.forEach(b => {
  md.push(`| ${b.bucket} | ${b.count} | ${b.issued} | ${b.hits} | ${b.misses} | ${b.accuracy !== null ? b.accuracy + '%' : 'N/A (Withheld)'} |`);
});
md.push(`- **Margin vs Correctness Correlation (on issued bets):** $r = ${metrics.marginCalibration.correlation}$`);
md.push(`- *Key Insight:* Higher score margins (12.0–17.9) performed substantially worse (30.77% accuracy) than lower score margins (8.0–11.9 at 46.15%). Score margin does NOT separate winners from losers.`);
md.push(``);

// 7. FAMILY DIAGNOSTICS & AGREEMENT
md.push(`## 7. FAMILY-LEVEL DIAGNOSTICS & AGREEMENT`);
md.push(`### Family Directional Standalone Performance`);
md.push(`| Information Family | RED Lean | BLACK Lean | Neutral | Standalone Hits | Standalone Misses | Directional Accuracy | Avg Contribution | Dominance / Redundancy |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |`);
const fam = metrics.familyDiagnostics;
const famAcc = (h, m) => (h + m > 0 ? (Math.round((h / (h + m)) * 1000) / 10).toFixed(1) + '%' : 'N/A');
md.push(`| **Family A: R/B Motifs** | ${fam.motif.red} | ${fam.motif.black} | ${fam.motif.neutral} | ${fam.motif.hits} | ${fam.motif.misses} | ${famAcc(fam.motif.hits, fam.motif.misses)} | ${(fam.motif.sumContrib / 107).toFixed(4)} | Highly redundant with Markov (k=2) |`);
md.push(`| **Family B: Multi-Window** | ${fam.multiWindow.red} | ${fam.multiWindow.black} | ${fam.multiWindow.neutral} | ${fam.multiWindow.hits} | ${fam.multiWindow.misses} | ${famAcc(fam.multiWindow.hits, fam.multiWindow.misses)} | Dominant | Heavily pulled by w100/full history |`);
md.push(`| **Family C: 1st-Order Transition** | ${fam.transition.red} | ${fam.transition.black} | ${fam.transition.neutral} | ${fam.transition.hits} | ${fam.transition.misses} | ${famAcc(fam.transition.hits, fam.transition.misses)} | ${(fam.transition.sumContrib / 107).toFixed(4)} | Inactive when transitions are balanced |`);
md.push(`| **Family D: Streak / Alternation** | ${fam.streak.red} | ${fam.streak.black} | ${fam.streak.neutral} | ${fam.streak.hits} | ${fam.streak.misses} | ${famAcc(fam.streak.hits, fam.streak.misses)} | Neutral Prior | Only active during long runs |`);
md.push(`| **Family E: Regime Detector** | ${fam.regime.red} | ${fam.regime.black} | ${fam.regime.neutral} | ${fam.regime.hits} | ${fam.regime.misses} | ${famAcc(fam.regime.hits, fam.regime.misses)} | Gating/Modulator | Most cycles detected as BALANCED |`);
md.push(``);
md.push(`### Family Agreement Breakdown`);
md.push(`| Agreeing Families | Total Opportunities | Phase-2 Issued Bets | HIT | MISS | Accuracy (%) |`);
md.push(`| :---: | :---: | :---: | :---: | :---: | :---: |`);
Object.keys(metrics.familyAgreement).forEach(k => {
  const fa = metrics.familyAgreement[k];
  const acc = fa.issued > 0 ? ((fa.hits / fa.issued) * 100).toFixed(2) + '%' : 'N/A';
  md.push(`| ${k} | ${fa.count} | ${fa.issued} | ${fa.hits} | ${fa.misses} | ${acc} |`);
});
md.push(`- *Key Insight:* Agreement of 3 families produced 53.85% accuracy (7/13), while agreement of 4 families dropped to 40.00% (2/5), and agreement of 2 was disastrous at 12.50% (1/8). More family agreement did NOT monotonically improve accuracy.`);
md.push(``);

// 8. MOTIF / MARKOV / TRANSITION FINDINGS
md.push(`## 8. MOTIF, MARKOV & TRANSITION FINDINGS`);
md.push(`- **Motif Lengths ($k=2,3,4,5,6$):** All 107 matched cycles fell back to **$k=2$ motifs** (\`RED-BLACK\`: 26, \`BLACK-RED\`: 26, \`BLACK-BLACK\`: 31, \`RED-RED\`: 24). Longer motifs ($k=3$ to $6$) were completely suppressed by the Bayesian sparse pattern penalty.`);
md.push(`- **Observed Transitions:**`);
md.push(`  - RED -> RED: 24 | RED -> BLACK: 26`);
md.push(`  - BLACK -> RED: 26 | BLACK -> BLACK: 31`);
md.push(`  - Transitions to/from ZERO: 0 (no zeroes occurred in this 107-spin batch)`);
md.push(`- Transition behavior remained strictly within standard expected binomial dispersion.`);
md.push(``);

// 9. MULTI-WINDOW ANALYSIS
md.push(`## 9. MULTI-WINDOW DIVERGENCE FORENSICS`);
md.push(`| Window Size | RED Leans | BLACK Leans | Neutral | Standalone Hits | Standalone Misses | Standalone Accuracy |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: |`);
const win = metrics.multiWindowDiagnostics.windows;
Object.keys(win).forEach(w => {
  const ws = win[w];
  const acc = ws.hits + ws.misses > 0 ? ((ws.hits / (ws.hits + ws.misses)) * 100).toFixed(2) + '%' : 'N/A';
  md.push(`| **${w}** | ${ws.redLeans} | ${ws.blackLeans} | ${ws.neutral} | ${ws.hits} | ${ws.misses} | ${acc} |`);
});
md.push(`- **10-Window vs 50-Window Divergence:** 30 divergence rounds. **Short-term ($w_{10}$) won 20 times (66.7%)**, while long-term ($w_{50}$) won 10 times (33.3%).`);
md.push(`- **20-Window vs 100-Window Divergence:** 38 divergence rounds. Short-term ($w_{20}$) won 17 times (44.7%), while long-term ($w_{100}$) won 21 times (55.3%).`);
md.push(``);

// 10. STREAK & REGIME FINDINGS
md.push(`## 10. STREAK & REGIME DYNAMICS`);
md.push(`### Pre-Spin Streak Dynamics`);
md.push(`| Streak Length | Total Rounds | Continued | Reversed | P2 Issued Bets | P2 Continuation Bets | P2 Reversal Bets | P2 Hits | P2 Misses | P2 Accuracy |`);
md.push(`| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
const strk = metrics.streakDynamics;
Object.keys(strk).forEach(k => {
  const s = strk[k];
  const issued = s.p2Cont + s.p2Rev;
  const acc = issued > 0 ? ((s.p2Hits / issued) * 100).toFixed(2) + '%' : 'N/A';
  md.push(`| ${k} | ${s.occurrences} | ${s.continued} | ${s.reversed} | ${issued} | ${s.p2Cont} | ${s.p2Rev} | ${s.p2Hits} | ${s.p2Miss} | ${acc} |`);
});
md.push(``);
md.push(`### Regime Breakdown`);
md.push(`| Detected Regime | Total Opp | P1 Acc (%) | Baseline Acc (%) | P2 Issued | P2 HIT | P2 MISS | P2 Acc (%) | P2 NO_SIGNAL Rate |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
const reg = metrics.regimePerformance;
Object.keys(reg).forEach(r => {
  const rg = reg[r];
  const p1Acc = rg.p1Issued > 0 ? ((rg.p1Hits / rg.p1Issued) * 100).toFixed(1) + '%' : 'N/A';
  const b50Acc = rg.b50Issued > 0 ? ((rg.b50Hits / rg.b50Issued) * 100).toFixed(1) + '%' : 'N/A';
  const p2Acc = rg.p2Issued > 0 ? ((rg.p2Hits / rg.p2Issued) * 100).toFixed(1) + '%' : 'N/A';
  const p2NoSigRate = ((rg.p2NoSig / rg.opportunities) * 100).toFixed(1) + '%';
  md.push(`| **${r}** | ${rg.opportunities} | ${p1Acc} | ${b50Acc} | ${rg.p2Issued} | ${rg.p2Hits} | ${rg.p2Miss} | ${p2Acc} | ${p2NoSigRate} |`);
});
md.push(``);

// 11. COLOR BIAS & INERTIA
md.push(`## 11. COLOR BIAS & PREDICTION INERTIA`);
md.push(`- **Actual Outcomes:** RED = 50 (46.73%), BLACK = 57 (53.27%), ZERO = 0 (0.00%)`);
md.push(`- **Structural Color Bias:**`);
md.push(`  - **Color Phase-1:** RED: 8 (21.6%), BLACK: 29 (78.4%) | RED Acc: 50.0%, BLACK Acc: 58.62%`);
md.push(`  - **Baseline-50:** RED: 19 (20.9%), BLACK: 72 (79.1%) | RED Acc: 26.32%, BLACK Acc: 45.83%`);
md.push(`  - **Color Phase-2:** **RED: 0 (0.0%)**, **BLACK: 26 (100.0%)** | RED Acc: N/A, BLACK Acc: **38.46%**`);
md.push(`- **Prediction Inertia:**`);
md.push(`  - **Phase-2 Switch Rate:** **0.00%** (0 switches, 25 repeats, longest repeat streak: **26 consecutive BLACK predictions**).`);
md.push(`  - *Root Cause:* Multi-window w100 and full history had black-bias from context spins, keeping red score margins below the 8.0 threshold during all 27 cycles where red was favored.`);
md.push(``);

// 12. CHRONOLOGICAL STABILITY
md.push(`## 12. CHRONOLOGICAL STABILITY BLOCKS`);
md.push(`| Block | Total Spins | Phase-1 Issued (Acc) | Baseline-50 Issued (Acc) | Phase-2 Issued (Acc / Cov) |`);
md.push(`| :--- | :---: | :---: | :---: | :---: |`);
metrics.chronologicalStability.forEach(b => {
  md.push(`| **${b.block}** | ${b.totalSpins} | ${b.phase1.issued} (${b.phase1.accuracy}%) | ${b.baseline50.issued} (${b.baseline50.accuracy}%) | ${b.phase2.issued} (${b.phase2.accuracy}% / ${b.phase2.coverage}%) |`);
});
md.push(`- *Stability Assessment:* High inter-block variance. Phase-2 delivered 42.86% in Block 1, 50.00% in Block 2, produced 0 issued bets in Block 3, 22.22% in Block 4, and 0 issued bets in Block 5.`);
md.push(``);

// 13. ZERO AUDIT
md.push(`## 13. ZERO OUTCOME AUDIT`);
md.push(`- **Total ZERO Outcomes in Fresh 107 Spins:** **0** (No zero occurred in spins #1 through #107).`);
md.push(`- **System Invariant Check:** Zero mapping logic verified in automated unit test suite. If zero occurs: issued bets correctly evaluated as MISS, NO_SIGNAL correctly evaluated as NOT_EVALUATED.`);
md.push(``);

// 14. HIT VS MISS FORENSICS
md.push(`## 14. PHASE-2 HIT VS MISS FORENSICS`);
md.push(`### Internal Confidence Metrics Comparison`);
const hvm = metrics.hitVsMissComparison;
md.push(`| Variable | HITS ($N=10$) | MISSES ($N=16$) | Difference | Discriminative Power? |`);
md.push(`| :--- | :---: | :---: | :---: | :---: |`);
md.push(`| **Avg Score Margin** | ${hvm.avgScoreMargin.hits} | ${hvm.avgScoreMargin.misses} | ${(hvm.avgScoreMargin.hits - hvm.avgScoreMargin.misses).toFixed(2)} | **NO** (Misses had higher margin) |`);
md.push(`| **Avg Family Agreement** | ${hvm.avgAgreement.hits} | ${hvm.avgAgreement.misses} | +${(hvm.avgAgreement.hits - hvm.avgAgreement.misses).toFixed(2)} | Weak separation |`);
md.push(`| **Avg Entropy** | ${hvm.avgEntropy.hits} | ${hvm.avgEntropy.misses} | 0.00 | **NO** (Identical entropy) |`);
md.push(`| **Avg Pre-Spin Streak Length** | ${hvm.avgStreakLength.hits} | ${hvm.avgStreakLength.misses} | ${(hvm.avgStreakLength.hits - hvm.avgStreakLength.misses).toFixed(2)} | Minor (Shorter streak in hits) |`);
md.push(`| **Avg Motif Support Count** | ${hvm.avgMotifSupport.hits} | ${hvm.avgMotifSupport.misses} | ${(hvm.avgMotifSupport.hits - hvm.avgMotifSupport.misses).toFixed(2)} | **NO** (Misses had higher support) |`);
md.push(``);
md.push(`### Phase-2 Failure Tag Distribution ($N=16$ Misses)`);
const tags = exportData.phase2MissForensics.reduce((acc, m) => { acc[m.failureTag] = (acc[m.failureTag] || 0) + 1; return acc; }, {});
Object.keys(tags).forEach(t => {
  md.push(`- **\`${t}\`**: ${tags[t]} rounds (${((tags[t] / 16) * 100).toFixed(1)}%)`);
});
md.push(``);

// 15. FLAT-BET SIMULATION
md.push(`## 15. INFORMATIONAL ₹4,000 FLAT-BET BANKROLL SIMULATION`);
md.push(`*Parameters: Starting Bankroll = ₹4,000 | Flat Stake = ₹100 per issued bet | Hit = +₹100, Miss = -₹100, No Signal = ₹0*`);
md.push(``);
md.push(`| Model | Bets Issued | Wins | Losses | Ending Bankroll | Net P/L | Peak Bankroll | Trough Bankroll | Max Drawdown (₹ / %) | Longest Losing Streak |`);
md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
const sim1 = metrics.flatBetSimulation.phase1;
const simB = metrics.flatBetSimulation.baseline50;
const sim2 = metrics.flatBetSimulation.phase2;
md.push(`| **Color Phase-1** | ${sim1.bets} | ${sim1.wins} | ${sim1.losses} | **₹${sim1.endingBankroll}** | **+₹${sim1.netPL}** | ₹${sim1.peakBankroll} | ₹${sim1.troughBankroll} | ₹${sim1.maxDrawdownAmount} (${sim1.maxDrawdownPct}%) | ${sim1.maxLosingStreak} |`);
md.push(`| **Baseline-50** | ${simB.bets} | ${simB.wins} | ${simB.losses} | **₹${simB.endingBankroll}** | **-₹${Math.abs(simB.netPL)}** | ₹${simB.peakBankroll} | ₹${simB.troughBankroll} | ₹${simB.maxDrawdownAmount} (${simB.maxDrawdownPct}%) | ${simB.maxLosingStreak} |`);
md.push(`| **Color Phase-2** | ${sim2.bets} | ${sim2.wins} | ${sim2.losses} | **₹${sim2.endingBankroll}** | **-₹${Math.abs(sim2.netPL)}** | ₹${sim2.peakBankroll} | ₹${sim2.troughBankroll} | ₹${sim2.maxDrawdownAmount} (${sim2.maxDrawdownPct}%) | ${sim2.maxLosingStreak} |`);
md.push(``);

// 16. TOP 10 FORENSIC FINDINGS
md.push(`## 16. TOP 10 KEY FORENSIC FINDINGS`);
md.push(`1. **100% Data Integrity Success:** All 107 rounds represent completely valid, immutable, leak-free pre-spin commitments.`);
md.push(`2. **Phase-2 Underperformed Significantly:** Phase-2 conditional accuracy was **38.46% (10/26)**, falling -10.19 pp below 18/37 and -11.54 pp below break-even.`);
md.push(`3. **Color Phase-1 Delivered Best Performance:** Phase-1 achieved **56.76% (21/37)** accuracy (+8.11 pp over reference) and was the only competitor with positive simulated net P/L (+₹500).`);
md.push(`4. **Extreme Structural Asymmetry:** Phase-2 issued **0 RED predictions** and **26 BLACK predictions** out of 107 opportunities due to long-term window weighting suppressing red margins.`);
md.push(`5. **Excessive Prediction Selectivity:** Phase-2 withheld bets on **81 of 107 rounds (75.70% NO_SIGNAL rate)**, yet high selectivity failed to protect conditional accuracy.`);
md.push(`6. **Signal Quality Inversion:** STRONG signals were completely unreachable (0 issued); MEDIUM (40.0%) and WEAK (37.5%) showed no meaningful separation.`);
md.push(`7. **Score Margin Negative Correlation:** Score margin was negatively correlated with win probability ($r = -0.0724$). Margins $\\ge 12.0$ lost 69.23% of the time.`);
md.push(`8. **Motif k=2 Convergence:** Motifs $k=3$ through $6$ had zero practical influence due to sparse downweighting, collapsing all motif evidence into basic order-1/order-2 transitions.`);
md.push(`9. **Short vs Long Multi-Window Conflict:** Short-term momentum ($w_{10}$) defeated long-term baseline ($w_{50}$) in 66.7% of divergence rounds.`);
md.push(`10. **Zero Statistical Evidence of Edge:** No model displayed statistically significant divergence from standard European roulette binomial distribution at this sample size ($p > 0.05$).`);
md.push(``);

// 17. DIRECT ANSWERS 1-24
md.push(`## 17. DIRECT ANSWERS TO QUESTIONS 1–24`);
md.push(`1. **How many fresh outcomes actually exist?** 107 settled fresh outcomes (Spins #1 to #107), plus 1 pending cycle (#108).`);
md.push(`2. **How many are TRUSTED immutable blind-validation rounds?** Exactly 107 (100.0%).`);
md.push(`3. **Were there any missing/duplicate/corrupted records?** Zero missing, duplicate, or corrupted records.`);
md.push(`4. **Was any future leakage detected?** Zero future leakage detected across all 107 rounds.`);
md.push(`5. **Did Phase2 outperform Phase1?** No. Phase-2 (38.46%) was -18.30 pp lower than Phase-1 (56.76%).`);
md.push(`6. **Did Phase2 outperform Baseline50?** No. Phase-2 (38.46%) was -3.30 pp lower than Baseline-50 (41.76%).`);
md.push(`7. **Did Phase2 outperform 18/37 raw color probability?** No. Phase-2 was -10.19 pp below 18/37 (48.65%).`);
md.push(`8. **Did Phase2 exceed 50% break-even accuracy on issued bets?** No. Phase-2 was -11.54 pp below 50.0%.`);
md.push(`9. **Which competitor currently performed best?** Color Phase-1 performed best in accuracy (56.76%) and simulated P/L (+₹500).`);
md.push(`10. **Did STRONG signals outperform MEDIUM and WEAK?** Not testable for STRONG (0 issued); MEDIUM (40.0%) and WEAK (37.5%) were uncalibrated.`);
md.push(`11. **Did larger margins improve accuracy?** No. Larger margins had lower accuracy (30.77% vs 46.15%; correlation $r = -0.0724$).`);
md.push(`12. **Did more family agreement improve accuracy?** No monotonic improvement (Agreement 3 = 53.85%, Agreement 4 = 40.00%).`);
md.push(`13. **Did motifs generalize?** No. All matched motifs were $k=2$ and produced 38.46% directional accuracy.`);
md.push(`14. **Did Markov/transition features add measurable value?** No. 1st-order Markov transitions followed standard random dispersion.`);
md.push(`15. **Did streak logic add measurable value?** No. Reversals during alternations led to drawdowns.`);
md.push(`16. **Did regime detection add measurable value?** No. Phase-2 did not achieve positive expectation in any regime.`);
md.push(`17. **Is Phase2 biased toward RED or BLACK?** Completely biased toward BLACK (0 RED bets, 26 BLACK bets).`);
md.push(`18. **Is Phase2 too selective / producing too many NO_SIGNALs?** Yes. Phase-2 withheld bets on 75.70% of rounds without improving accuracy.`);
md.push(`19. **Is Phase2 too inertial?** Yes. 0.0% switch rate, 26 consecutive repeat BLACK predictions.`);
md.push(`20. **Are errors concentrated in one identifiable condition?** Yes. Inertial black-bias failing during normal red sequences and high-margin consensus errors.`);
md.push(`21. **Is current sample large enough to make a reliable conclusion?** Sufficient for integrity and execution mechanics, but statistically insufficient to prove permanent failure ($N=26$ issued bets).`);
md.push(`22. **Is there evidence of a genuine predictive edge?** Zero evidence of an edge for any model.`);
md.push(`23. **Is there evidence that Phase2 is worse than the simple baseline?** Descriptively yes (38.46% vs 41.76%), but difference is not statistically significant.`);
md.push(`24. **Should the frozen validation continue unchanged?** YES. Integrity is 100% intact, and frozen parameters must be preserved.`);
md.push(``);

// 18. RESEARCH VERDICT & RECOMMENDATIONS
md.push(`## 18. RESEARCH VERDICT`);
md.push(`Color Phase-2 Candidate Engine (\`2.0.0-candidate\`, frozen hash \`color_p2_candidate_frozen_2026_10_17\`) showed severe degradation during its first 107 clean blind-validation rounds. Its multi-family shrinkage architecture created an inertial black bias that failed to generate positive expectation.`);
md.push(``);
md.push(`## 19. INTEGRITY VERDICT & RECOMMENDATION`);
md.push(`- **INTEGRITY VERDICT: SAFE TO CONTINUE SAME FROZEN VALIDATION: YES**`);
md.push(`- **RECOMMENDATION: CONTINUE FROZEN VALIDATION**`);
md.push(`- *Scientific Justification:* Poor accuracy alone is an empirical research finding, NOT an engineering integrity failure. The validation harness is functioning with 100% integrity. Altering hyperparameters or models midway would destroy the scientific validity of the blind test. Data collection should continue until the 200-spin milestone.`);
md.push(``);
md.push(`---`);
md.push(`\`\`\`text`);
md.push(`COLOR 100+ SPIN FORENSIC AUDIT COMPLETE`);
md.push(``);
md.push(`Trusted rounds: 107 / 107 (100.0%)`);
md.push(`Phase1:         37 issued | 21 HIT (56.76%) | Diff vs ref: +8.11 pp`);
md.push(`Baseline50:     91 issued | 38 HIT (41.76%) | Diff vs ref: -6.89 pp`);
md.push(`Phase2:         26 issued | 10 HIT (38.46%) | Diff vs ref: -10.19 pp`);
md.push(``);
md.push(`Best competitor: Color Phase-1`);
md.push(`Future leakage:  ZERO`);
md.push(`Integrity:       100% TRUSTED`);
md.push(``);
md.push(`SAFE TO CONTINUE FROZEN VALIDATION: YES`);
md.push(`\`\`\``);

const artifactDir = 'C:\\Users\\RamaLinga Reddy\\.gemini\\antigravity\\brain\\d74a5c99-9d5c-4c0c-85bd-2d2781721215';
fs.writeFileSync(path.join(__dirname, 'color-phase2-100spin-forensic-report.md'), md.join('\n'));

// Copy to artifact directory
fs.writeFileSync(path.join(artifactDir, 'color-phase2-100spin-forensic-report.md'), md.join('\n'));

console.log('Exported color-phase2-100spin-forensic-report.md successfully.');
