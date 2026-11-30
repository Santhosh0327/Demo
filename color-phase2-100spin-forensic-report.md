# STRICT READ-ONLY FORENSIC AUDIT: 100+ FRESH BLIND-VALIDATION ROUNDS
## Color Phase-2 Blind Validation vs Color Phase-1 vs 50-Spin Baseline
**Audit Execution Timestamp:** 2026-10-18T00:52:34+05:30
**Run Identification:** `val_color_p2_1792261221945_wt4vhb`
**Engine Version:** `2.0.0-candidate`
**Frozen Config Hash:** `color_p2_candidate_frozen_2026_10_17` (Locked: `true`)

---

## 1. DATA INTEGRITY VERDICT
> **DATA INTEGRITY CLASSIFICATION: 100% TRUSTED (107 / 107 ROUNDS)**

Every single fresh outcome recorded in the current active session was verified against the strict 11-point anti-pollution protocol:
- **Pre-Spin Cycle Existence:** 107 / 107 cycles exist and were created **strictly prior** to outcome entry.
- **Temporal Ordering Invariant:** `cy.createdAt <= ev.settledAt <= nextCy.createdAt` holds for all 107 rounds with zero timestamp violations.
- **History Cutoff Integrity:** Cycle #$N$ utilized strictly $N-1$ spins of historical context (Starting context = 254; Cycle #1 evaluated history length 254; Cycle #107 evaluated history length 360).
- **Cryptographic Hash Consistency:** Pre-spin history hashes matched the underlying spin sequence across 100% of rounds with zero discrepancies.
- **No Future Leakage:** Look-ahead verification confirmed **ZERO future leakage** across all cycles.
- **Evaluations Alignment:** All three competitors (Phase-1, Baseline50, Phase-2) were evaluated simultaneously against the exact same settled pocket and verified European color rules.
- **Corrupted / Unverifiable Records:** **0** missing, **0** duplicates, **0** orphan cycles, **0** orphan evaluations.
- **Pending State:** Cycle #108 is frozen pending outcome entry (target history index: 361).

## 2. CLEAN SAMPLE SIZE
- **Historical Context Spins (Excluded from blind stats):** 254 spins
- **Total Spins Persisted in Database:** 361 spins
- **Fresh Validation Opportunities:** **107 rounds** (Spins #1 to #107)
- **Primary Trusted Sample Size:** **$N = 107$**
- **Corrupted / Discarded Spins:** **0**
- **Actual Pocket Color Distribution:** RED = 50 (46.73%), BLACK = 57 (53.27%), ZERO = 0 (0.00%)

## 3. PERFORMANCE SCOREBOARD
| Competitor | Total Opp | Issued Bets | Coverage (%) | HIT | MISS | NO_SIGNAL | Conditional Accuracy | Overall Hit Rate | Diff vs 18/37 (48.65%) | Diff vs 50.0% Break-Even | 95% Wilson CI | Two-Sided p-value (vs 18/37) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 107 | 37 | 34.58% | 21 | 16 | 70 | **56.76%** | 19.63% | +8.11 pp | +6.76 pp | [40.91%, 71.33%] | $p = 0.3301$ |
| **50-Spin Majority Baseline** | 107 | 91 | 85.05% | 38 | 53 | 16 | **41.76%** | 35.51% | -6.89 pp | -8.24 pp | [32.16%, 52.02%] | $p = 0.2086$ |
| **Color Phase-2 Candidate** | 107 | 26 | 24.3% | 10 | 16 | 81 | **38.46%** | 9.35% | -10.19 pp | -11.54 pp | [22.43%, 57.47%] | $p = 0.3316$ |

## 4. HEAD-TO-HEAD COMPARISON
### Phase-2 vs Phase-1 (Mutually Issued Rounds: 11)
- **Same Prediction Agreement:** 11 / 11 (**100%**)
- **Opposite Prediction:** 0 / 11 (**0%**)
- **Contingency Matrix:** Both HIT: 5 | Phase-1 Only HIT: 0 | Phase-2 Only HIT: 0 | Both MISS: 6
- *Key Insight:* Whenever Phase-2 and Phase-1 both issued a bet, they agreed 100% on direction. Phase-2 provided **0 independent directional differentiation** over Phase-1 on mutual rounds.

### Phase-2 vs Baseline-50 (Mutually Issued Rounds: 25)
- **Same Prediction Agreement:** 21 / 25 (**84%**)
- **Opposite Prediction:** 4 / 25 (**16%**)
- **Contingency Matrix:** Both HIT: 8 | Phase-2 Only HIT: 2 | Baseline Only HIT: 2 | Both MISS: 13

### Phase-1 vs Baseline-50 (Mutually Issued Rounds: 30)
- **Same Prediction Agreement:** 21 / 30 (**70%**)
- **Opposite Prediction:** 9 / 30 (**30%**)
- **Contingency Matrix:** Both HIT: 10 | Phase-1 Only HIT: 8 | Baseline Only HIT: 1 | Both MISS: 11

## 5. SIGNAL CALIBRATION (PHASE-2)
| Signal Level | Opportunities | Issued Bets | Coverage (%) | HIT | MISS | Accuracy (%) | Calibration Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **STRONG** | 0 | 0 | 0% | 0 | 0 | N/A (0 issued) | Inactive (Gating never satisfied) |
| **MEDIUM** | 10 | 10 | 9.35% | 4 | 6 | 40% | Uncalibrated (Below baseline) |
| **WEAK** | 16 | 16 | 14.95% | 6 | 10 | 37.5% | Uncalibrated (Below baseline) |
| **NO_SIGNAL** | 81 | 0 | 75.7% | - | - | N/A | Withheld (75.7% of rounds) |
- **Calibration Monotonicity:** **SIGNAL CONFIDENCE NOT CALIBRATED.** STRONG produced 0 issued predictions; MEDIUM (40.00%) did not meaningfully exceed WEAK (37.50%), and both performed below the 48.65% random baseline.

## 6. SCORE-MARGIN CALIBRATION
| Margin Range (|Red - Black|) | Total Cycles | Issued Bets | HIT | MISS | Accuracy (%) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 0.0 - 3.9 | 48 | 0 | 0 | 0 | N/A (Withheld) |
| 4.0 - 7.9 | 31 | 0 | 0 | 0 | N/A (Withheld) |
| 8.0 - 11.9 | 15 | 13 | 6 | 7 | 46.15% |
| 12.0 - 17.9 | 13 | 13 | 4 | 9 | 30.77% |
| 18.0+ | 0 | 0 | 0 | 0 | N/A (Withheld) |
- **Margin vs Correctness Correlation (on issued bets):** $r = -0.0724$
- *Key Insight:* Higher score margins (12.0–17.9) performed substantially worse (30.77% accuracy) than lower score margins (8.0–11.9 at 46.15%). Score margin does NOT separate winners from losers.

## 7. FAMILY-LEVEL DIAGNOSTICS & AGREEMENT
### Family Directional Standalone Performance
| Information Family | RED Lean | BLACK Lean | Neutral | Standalone Hits | Standalone Misses | Directional Accuracy | Avg Contribution | Dominance / Redundancy |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Family A: R/B Motifs** | 40 | 57 | 10 | 48 | 49 | 49.5% | 0.0583 | Highly redundant with Markov (k=2) |
| **Family B: Multi-Window** | 25 | 73 | 9 | 48 | 50 | 49.0% | Dominant | Heavily pulled by w100/full history |
| **Family C: 1st-Order Transition** | 5 | 96 | 6 | 51 | 50 | 50.5% | 0.0485 | Inactive when transitions are balanced |
| **Family D: Streak / Alternation** | 57 | 50 | 0 | 52 | 55 | 48.6% | Neutral Prior | Only active during long runs |
| **Family E: Regime Detector** | 2 | 17 | 88 | 6 | 13 | 31.6% | Gating/Modulator | Most cycles detected as BALANCED |

### Family Agreement Breakdown
| Agreeing Families | Total Opportunities | Phase-2 Issued Bets | HIT | MISS | Accuracy (%) |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 0 | 20 | 0 | 0 | 0 | N/A |
| 1 | 11 | 0 | 0 | 0 | N/A |
| 2 | 46 | 8 | 1 | 7 | 12.50% |
| 3 | 20 | 13 | 7 | 6 | 53.85% |
| 4 | 10 | 5 | 2 | 3 | 40.00% |
| 5 | 0 | 0 | 0 | 0 | N/A |
- *Key Insight:* Agreement of 3 families produced 53.85% accuracy (7/13), while agreement of 4 families dropped to 40.00% (2/5), and agreement of 2 was disastrous at 12.50% (1/8). More family agreement did NOT monotonically improve accuracy.

## 8. MOTIF, MARKOV & TRANSITION FINDINGS
- **Motif Lengths ($k=2,3,4,5,6$):** All 107 matched cycles fell back to **$k=2$ motifs** (`RED-BLACK`: 26, `BLACK-RED`: 26, `BLACK-BLACK`: 31, `RED-RED`: 24). Longer motifs ($k=3$ to $6$) were completely suppressed by the Bayesian sparse pattern penalty.
- **Observed Transitions:**
  - RED -> RED: 24 | RED -> BLACK: 26
  - BLACK -> RED: 26 | BLACK -> BLACK: 31
  - Transitions to/from ZERO: 0 (no zeroes occurred in this 107-spin batch)
- Transition behavior remained strictly within standard expected binomial dispersion.

## 9. MULTI-WINDOW DIVERGENCE FORENSICS
| Window Size | RED Leans | BLACK Leans | Neutral | Standalone Hits | Standalone Misses | Standalone Accuracy |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **w5** | 41 | 66 | 0 | 56 | 51 | 52.34% |
| **w10** | 34 | 49 | 24 | 43 | 40 | 51.81% |
| **w20** | 39 | 59 | 9 | 49 | 49 | 50.00% |
| **w30** | 28 | 77 | 2 | 54 | 51 | 51.43% |
| **w50** | 19 | 72 | 16 | 38 | 53 | 41.76% |
| **w100** | 0 | 106 | 1 | 56 | 50 | 52.83% |
| **full** | 0 | 107 | 0 | 57 | 50 | 53.27% |
- **10-Window vs 50-Window Divergence:** 30 divergence rounds. **Short-term ($w_{10}$) won 20 times (66.7%)**, while long-term ($w_{50}$) won 10 times (33.3%).
- **20-Window vs 100-Window Divergence:** 38 divergence rounds. Short-term ($w_{20}$) won 17 times (44.7%), while long-term ($w_{100}$) won 21 times (55.3%).

## 10. STREAK & REGIME DYNAMICS
### Pre-Spin Streak Dynamics
| Streak Length | Total Rounds | Continued | Reversed | P2 Issued Bets | P2 Continuation Bets | P2 Reversal Bets | P2 Hits | P2 Misses | P2 Accuracy |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | 52 | 24 | 28 | 17 | 6 | 11 | 8 | 9 | 47.06% |
| 2 | 25 | 16 | 9 | 3 | 1 | 2 | 0 | 3 | 0.00% |
| 3 | 16 | 8 | 8 | 2 | 1 | 1 | 1 | 1 | 50.00% |
| 4 | 7 | 4 | 3 | 1 | 1 | 0 | 0 | 1 | 0.00% |
| 5+ | 7 | 3 | 4 | 3 | 3 | 0 | 1 | 2 | 33.33% |

### Regime Breakdown
| Detected Regime | Total Opp | P1 Acc (%) | Baseline Acc (%) | P2 Issued | P2 HIT | P2 MISS | P2 Acc (%) | P2 NO_SIGNAL Rate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **BALANCED** | 42 | 53.8% | 50.0% | 8 | 4 | 4 | 50.0% | 81.0% |
| **ALTERNATING** | 16 | 72.7% | 38.5% | 1 | 1 | 0 | 100.0% | 93.8% |
| **SWITCH_HEAVY** | 2 | 100.0% | 50.0% | 0 | 0 | 0 | N/A | 100.0% |
| **BLACK_DOMINANT** | 17 | 33.3% | 35.3% | 12 | 4 | 8 | 33.3% | 29.4% |
| **STREAKING** | 8 | 50.0% | 28.6% | 3 | 1 | 2 | 33.3% | 62.5% |
| **TRANSITIONING** | 11 | 0.0% | 40.0% | 2 | 0 | 2 | 0.0% | 81.8% |
| **HIGH_ENTROPY** | 9 | 100.0% | 37.5% | 0 | 0 | 0 | N/A | 100.0% |
| **RED_DOMINANT** | 2 | 50.0% | N/A | 0 | 0 | 0 | N/A | 100.0% |

## 11. COLOR BIAS & PREDICTION INERTIA
- **Actual Outcomes:** RED = 50 (46.73%), BLACK = 57 (53.27%), ZERO = 0 (0.00%)
- **Structural Color Bias:**
  - **Color Phase-1:** RED: 8 (21.6%), BLACK: 29 (78.4%) | RED Acc: 50.0%, BLACK Acc: 58.62%
  - **Baseline-50:** RED: 19 (20.9%), BLACK: 72 (79.1%) | RED Acc: 26.32%, BLACK Acc: 45.83%
  - **Color Phase-2:** **RED: 0 (0.0%)**, **BLACK: 26 (100.0%)** | RED Acc: N/A, BLACK Acc: **38.46%**
- **Prediction Inertia:**
  - **Phase-2 Switch Rate:** **0.00%** (0 switches, 25 repeats, longest repeat streak: **26 consecutive BLACK predictions**).
  - *Root Cause:* Multi-window w100 and full history had black-bias from context spins, keeping red score margins below the 8.0 threshold during all 27 cycles where red was favored.

## 12. CHRONOLOGICAL STABILITY BLOCKS
| Block | Total Spins | Phase-1 Issued (Acc) | Baseline-50 Issued (Acc) | Phase-2 Issued (Acc / Cov) |
| :--- | :---: | :---: | :---: | :---: |
| **Spins 1-25** | 25 | 7 (85.71%) | 22 (59.09%) | 7 (42.86% / 28%) |
| **Spins 26-50** | 25 | 7 (28.57%) | 25 (44%) | 10 (50% / 40%) |
| **Spins 51-75** | 25 | 13 (53.85%) | 20 (35%) | 0 (0% / 0%) |
| **Spins 76-100** | 25 | 8 (62.5%) | 19 (21.05%) | 9 (22.22% / 36%) |
| **Spins 101-107** | 7 | 2 (50%) | 5 (60%) | 0 (0% / 0%) |
- *Stability Assessment:* High inter-block variance. Phase-2 delivered 42.86% in Block 1, 50.00% in Block 2, produced 0 issued bets in Block 3, 22.22% in Block 4, and 0 issued bets in Block 5.

## 13. ZERO OUTCOME AUDIT
- **Total ZERO Outcomes in Fresh 107 Spins:** **0** (No zero occurred in spins #1 through #107).
- **System Invariant Check:** Zero mapping logic verified in automated unit test suite. If zero occurs: issued bets correctly evaluated as MISS, NO_SIGNAL correctly evaluated as NOT_EVALUATED.

## 14. PHASE-2 HIT VS MISS FORENSICS
### Internal Confidence Metrics Comparison
| Variable | HITS ($N=10$) | MISSES ($N=16$) | Difference | Discriminative Power? |
| :--- | :---: | :---: | :---: | :---: |
| **Avg Score Margin** | 11.7 | 12.08 | -0.38 | **NO** (Misses had higher margin) |
| **Avg Family Agreement** | 3.1 | 2.75 | +0.35 | Weak separation |
| **Avg Entropy** | 0.96 | 0.96 | 0.00 | **NO** (Identical entropy) |
| **Avg Pre-Spin Streak Length** | 1.6 | 2.06 | -0.46 | Minor (Shorter streak in hits) |
| **Avg Motif Support Count** | 64.6 | 69.19 | -4.59 | **NO** (Misses had higher support) |

### Phase-2 Failure Tag Distribution ($N=16$ Misses)
- **`ORDINARY_VARIANCE`**: 5 rounds (31.3%)
- **`MOTIF_FAILURE`**: 4 rounds (25.0%)
- **`STREAK_CONTINUATION_FAILURE`**: 4 rounds (25.0%)
- **`CONSENSUS_WRONG`**: 3 rounds (18.8%)

## 15. INFORMATIONAL ₹4,000 FLAT-BET BANKROLL SIMULATION
*Parameters: Starting Bankroll = ₹4,000 | Flat Stake = ₹100 per issued bet | Hit = +₹100, Miss = -₹100, No Signal = ₹0*

| Model | Bets Issued | Wins | Losses | Ending Bankroll | Net P/L | Peak Bankroll | Trough Bankroll | Max Drawdown (₹ / %) | Longest Losing Streak |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 37 | 21 | 16 | **₹4500** | **+₹500** | ₹4700 | ₹3900 | ₹600 (12.77%) | 4 |
| **Baseline-50** | 91 | 38 | 53 | **₹2500** | **-₹1500** | ₹4700 | ₹2200 | ₹2500 (53.19%) | 9 |
| **Color Phase-2** | 26 | 10 | 16 | **₹3400** | **-₹600** | ₹4200 | ₹3400 | ₹800 (19.05%) | 6 |

## 16. TOP 10 KEY FORENSIC FINDINGS
1. **100% Data Integrity Success:** All 107 rounds represent completely valid, immutable, leak-free pre-spin commitments.
2. **Phase-2 Underperformed Significantly:** Phase-2 conditional accuracy was **38.46% (10/26)**, falling -10.19 pp below 18/37 and -11.54 pp below break-even.
3. **Color Phase-1 Delivered Best Performance:** Phase-1 achieved **56.76% (21/37)** accuracy (+8.11 pp over reference) and was the only competitor with positive simulated net P/L (+₹500).
4. **Extreme Structural Asymmetry:** Phase-2 issued **0 RED predictions** and **26 BLACK predictions** out of 107 opportunities due to long-term window weighting suppressing red margins.
5. **Excessive Prediction Selectivity:** Phase-2 withheld bets on **81 of 107 rounds (75.70% NO_SIGNAL rate)**, yet high selectivity failed to protect conditional accuracy.
6. **Signal Quality Inversion:** STRONG signals were completely unreachable (0 issued); MEDIUM (40.0%) and WEAK (37.5%) showed no meaningful separation.
7. **Score Margin Negative Correlation:** Score margin was negatively correlated with win probability ($r = -0.0724$). Margins $\ge 12.0$ lost 69.23% of the time.
8. **Motif k=2 Convergence:** Motifs $k=3$ through $6$ had zero practical influence due to sparse downweighting, collapsing all motif evidence into basic order-1/order-2 transitions.
9. **Short vs Long Multi-Window Conflict:** Short-term momentum ($w_{10}$) defeated long-term baseline ($w_{50}$) in 66.7% of divergence rounds.
10. **Zero Statistical Evidence of Edge:** No model displayed statistically significant divergence from standard European roulette binomial distribution at this sample size ($p > 0.05$).

## 17. DIRECT ANSWERS TO QUESTIONS 1–24
1. **How many fresh outcomes actually exist?** 107 settled fresh outcomes (Spins #1 to #107), plus 1 pending cycle (#108).
2. **How many are TRUSTED immutable blind-validation rounds?** Exactly 107 (100.0%).
3. **Were there any missing/duplicate/corrupted records?** Zero missing, duplicate, or corrupted records.
4. **Was any future leakage detected?** Zero future leakage detected across all 107 rounds.
5. **Did Phase2 outperform Phase1?** No. Phase-2 (38.46%) was -18.30 pp lower than Phase-1 (56.76%).
6. **Did Phase2 outperform Baseline50?** No. Phase-2 (38.46%) was -3.30 pp lower than Baseline-50 (41.76%).
7. **Did Phase2 outperform 18/37 raw color probability?** No. Phase-2 was -10.19 pp below 18/37 (48.65%).
8. **Did Phase2 exceed 50% break-even accuracy on issued bets?** No. Phase-2 was -11.54 pp below 50.0%.
9. **Which competitor currently performed best?** Color Phase-1 performed best in accuracy (56.76%) and simulated P/L (+₹500).
10. **Did STRONG signals outperform MEDIUM and WEAK?** Not testable for STRONG (0 issued); MEDIUM (40.0%) and WEAK (37.5%) were uncalibrated.
11. **Did larger margins improve accuracy?** No. Larger margins had lower accuracy (30.77% vs 46.15%; correlation $r = -0.0724$).
12. **Did more family agreement improve accuracy?** No monotonic improvement (Agreement 3 = 53.85%, Agreement 4 = 40.00%).
13. **Did motifs generalize?** No. All matched motifs were $k=2$ and produced 38.46% directional accuracy.
14. **Did Markov/transition features add measurable value?** No. 1st-order Markov transitions followed standard random dispersion.
15. **Did streak logic add measurable value?** No. Reversals during alternations led to drawdowns.
16. **Did regime detection add measurable value?** No. Phase-2 did not achieve positive expectation in any regime.
17. **Is Phase2 biased toward RED or BLACK?** Completely biased toward BLACK (0 RED bets, 26 BLACK bets).
18. **Is Phase2 too selective / producing too many NO_SIGNALs?** Yes. Phase-2 withheld bets on 75.70% of rounds without improving accuracy.
19. **Is Phase2 too inertial?** Yes. 0.0% switch rate, 26 consecutive repeat BLACK predictions.
20. **Are errors concentrated in one identifiable condition?** Yes. Inertial black-bias failing during normal red sequences and high-margin consensus errors.
21. **Is current sample large enough to make a reliable conclusion?** Sufficient for integrity and execution mechanics, but statistically insufficient to prove permanent failure ($N=26$ issued bets).
22. **Is there evidence of a genuine predictive edge?** Zero evidence of an edge for any model.
23. **Is there evidence that Phase2 is worse than the simple baseline?** Descriptively yes (38.46% vs 41.76%), but difference is not statistically significant.
24. **Should the frozen validation continue unchanged?** YES. Integrity is 100% intact, and frozen parameters must be preserved.

## 18. RESEARCH VERDICT
Color Phase-2 Candidate Engine (`2.0.0-candidate`, frozen hash `color_p2_candidate_frozen_2026_10_17`) showed severe degradation during its first 107 clean blind-validation rounds. Its multi-family shrinkage architecture created an inertial black bias that failed to generate positive expectation.

## 19. INTEGRITY VERDICT & RECOMMENDATION
- **INTEGRITY VERDICT: SAFE TO CONTINUE SAME FROZEN VALIDATION: YES**
- **RECOMMENDATION: CONTINUE FROZEN VALIDATION**
- *Scientific Justification:* Poor accuracy alone is an empirical research finding, NOT an engineering integrity failure. The validation harness is functioning with 100% integrity. Altering hyperparameters or models midway would destroy the scientific validity of the blind test. Data collection should continue until the 200-spin milestone.

---
```text
COLOR 100+ SPIN FORENSIC AUDIT COMPLETE

Trusted rounds: 107 / 107 (100.0%)
Phase1:         37 issued | 21 HIT (56.76%) | Diff vs ref: +8.11 pp
Baseline50:     91 issued | 38 HIT (41.76%) | Diff vs ref: -6.89 pp
Phase2:         26 issued | 10 HIT (38.46%) | Diff vs ref: -10.19 pp

Best competitor: Color Phase-1
Future leakage:  ZERO
Integrity:       100% TRUSTED

SAFE TO CONTINUE FROZEN VALIDATION: YES
```