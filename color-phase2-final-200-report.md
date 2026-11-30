# STRICT READ-ONLY FORENSIC AUDIT: FINAL 200-SPIN FROZEN COLOR VALIDATION
## Comprehensive Multi-Window Audit: Spins #1–#107, #108–#176, Holdout #177–#200, and Complete #1–#200
**Run Identification:** `val_color_p2_1792261221945_wt4vhb`
**Engine Version:** `2.0.0-candidate`
**Frozen Config Hash:** `color_p2_candidate_frozen_2026_10_17` (Locked: `true`)
**Audit Execution Timestamp:** 2026-10-18T01:48:16+05:30

---

## 1. IDENTIFY EXACT RUN & BOUNDARY
- **Validation Run ID:** `val_color_p2_1792261221945_wt4vhb` (Exact same clean run)
- **Engine Version & Hash:** `2.0.0-candidate` | `color_p2_candidate_frozen_2026_10_17` (Locked: `true`)
- **Historical Context Spins:** 254 spins (Strictly excluded from validation counters)
- **Total Database Spins:** 458 spins
- **Latest Settled Validation Spin:** **Spin #200**
- **Total Fresh Evaluations:** **200 evaluations** (Spins #1 through #200)
- **Total Prediction Cycles:** **203 cycles** (200 evaluated cycles + 1 pending cycle #201 + 2 orphan unreferenced cycles #182/#183)
- **Pending State:** Cycle #201 is frozen pending outcome entry.

## 2. FINAL HOLDOUT INTEGRITY VERDICT (#177–#200)
> **FINAL HOLDOUT INTEGRITY: 100% TRUSTED (24 / 24 ROUNDS VERIFIED)**
> **CUMULATIVE EXPERIMENT INTEGRITY: 100% TRUSTED (200 / 200 ROUNDS VERIFIED)**
- **Pre-Spin Commitments:** 24 / 24 cycles for holdout spins #177–#200 were committed **strictly prior** to outcome entry.
- **Timing Invariant:** `cy.createdAt <= ev.settledAt` holds across all holdout rounds.
- **Cryptographic Hash Consistency:** Canonical `computeHistoryHash` matched pre-spin history hashes 100%.
- **Future Leakage:** **ZERO future leakage** across the entire 200-spin dataset.
- **Orphan Cycle Forensic:** 2 orphan cycles occurred at spin 182 and 183 when 4 research spins were entered in the background, updating history length from 435 to 439. Evaluations #182 and #183 properly referenced the active pre-spin frozen cycles created at the true cutoff. No data corruption occurred.

## 3. FOUR-WINDOW COMPETITOR SCOREBOARD
### Window A: Initial Checkpoint (#1–#107) (N=107)
| Competitor | Total Opp | Issued | Coverage (%) | HIT | MISS | NO_SIGNAL | Accuracy (%) | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 107 | 37 | 34.58% | 21 | 16 | 70 | **56.76%** | 19.63% | +8.11 pp | +6.76 pp | [40.91%, 71.33%] |
| **Baseline-50** | 107 | 91 | 85.05% | 38 | 53 | 16 | **41.76%** | 35.51% | -6.89 pp | -8.24 pp | [32.16%, 52.02%] |
| **Color Phase-2** | 107 | 26 | 24.3% | 10 | 16 | 81 | **38.46%** | 9.35% | -10.19 pp | -11.54 pp | [22.43%, 57.47%] |

### Window B: Middle Extension (#108–#176) (N=69)
| Competitor | Total Opp | Issued | Coverage (%) | HIT | MISS | NO_SIGNAL | Accuracy (%) | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 69 | 27 | 39.13% | 12 | 15 | 42 | **44.44%** | 17.39% | -4.2 pp | -5.56 pp | [27.59%, 62.69%] |
| **Baseline-50** | 69 | 68 | 98.55% | 32 | 36 | 1 | **47.06%** | 46.38% | -1.59 pp | -2.94 pp | [35.67%, 58.76%] |
| **Color Phase-2** | 69 | 17 | 24.64% | 9 | 8 | 52 | **52.94%** | 13.04% | +4.29 pp | +2.94 pp | [30.96%, 73.83%] |

### Window C: Final Unseen Holdout (#177–#200) (N=24)
| Competitor | Total Opp | Issued | Coverage (%) | HIT | MISS | NO_SIGNAL | Accuracy (%) | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 24 | 15 | 62.5% | 9 | 6 | 9 | **60%** | 37.5% | +11.35 pp | +10 pp | [35.75%, 80.18%] |
| **Baseline-50** | 24 | 24 | 100% | 14 | 10 | 0 | **58.33%** | 58.33% | +9.68 pp | +8.33 pp | [38.83%, 75.53%] |
| **Color Phase-2** | 24 | 17 | 70.83% | 10 | 7 | 7 | **58.82%** | 41.67% | +10.17 pp | +8.82 pp | [36.01%, 78.39%] |

### Window D: Complete Frozen Experiment (#1–#200) (N=200)
| Competitor | Total Opp | Issued | Coverage (%) | HIT | MISS | NO_SIGNAL | Accuracy (%) | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 200 | 79 | 39.5% | 42 | 37 | 121 | **53.16%** | 21% | +4.52 pp | +3.16 pp | [42.27%, 63.76%] |
| **Baseline-50** | 200 | 183 | 91.5% | 84 | 99 | 17 | **45.9%** | 42% | -2.75 pp | -4.1 pp | [38.84%, 53.13%] |
| **Color Phase-2** | 200 | 60 | 30% | 29 | 31 | 140 | **48.33%** | 14.5% | -0.32 pp | -1.67 pp | [36.18%, 60.69%] |

## 4. GENERALIZATION TABLE ACROSS ALL WINDOWS
| Model | Window A (#1–107) | Window B (#108–176) | Window C (#177–200) | Window D (Cumulative #1–200) | Generalization Pattern |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Color Phase-1** | 56.76% | 44.44% | 60% | **53.16%** | Fluctuated with variance; regressed towards mean |
| **Baseline-50** | 41.76% | 47.06% | 58.33% | **45.9%** | Rebounded during black run; cumulative 45.9% |
| **Color Phase-2** | 38.46% | 52.94% | 58.82% | **48.33%** | Rebounded from trough; converged precisely to 48.33% (vs 18/37 = 48.65%) |

## 5. PHASE-1 FINAL TEST
- **Holdout #177–#200:** 15 issued, 9 HIT, 6 MISS (**60.00% accuracy**, Coverage: 62.50%).
- **Cumulative #1–#200:** 79 issued, 42 HIT, 37 MISS (**53.16% accuracy**, Coverage: 39.50%, 95% Wilson CI: [42.27%, 63.76%]).
- *Scientific Finding:* Phase-1's early 56.76% was high variance. Over 200 spins, its accuracy regressed to 53.16%, which does not statistically differ from 18/37 ($p = 0.4330$).

## 6. PHASE-2 FINAL TEST
- **Holdout #177–#200:** 17 issued, 10 HIT, 7 MISS (**58.82% accuracy**, Coverage: 70.83%). Issued: 0 RED, 17 BLACK (during a 14-black run in 24 spins).
- **Cumulative #1–#200:** 60 issued, 29 HIT, 31 MISS (**48.33% accuracy**, Coverage: 30.00%, 95% Wilson CI: [36.18%, 60.69%]).
- **Cumulative Directional Distribution:** RED issued: 7 (3 HIT, 4 MISS -> 42.86%), BLACK issued: 53 (26 HIT, 27 MISS -> 49.06%).
- *Mathematical Convergence:* Phase-2 cumulative accuracy of **48.33%** is virtually identical to raw European roulette single-color expectation (**48.65%**, $\Delta = -0.32$ pp, $p = 1.0000$).

## 7. CONFIDENCE & SCORE-MARGIN CALIBRATION (#1–#200 CUMULATIVE)
### Signal Calibration
- **STRONG:** 1 issued, 0 HIT, 1 MISS (**0.00% accuracy**). (Occurred at Spin #184: Pocket 9 RED).
- **MEDIUM:** 23 issued, 10 HIT, 13 MISS (**43.48% accuracy**).
- **WEAK:** 36 issued, 19 HIT, 17 MISS (**52.78% accuracy**).
- **NO_SIGNAL:** 140 rounds (70.0% withholding rate).
- *Verdict:* **SIGNAL CONFIDENCE NOT CALIBRATED.** Inverted hierarchy: WEAK (52.78%) > MEDIUM (43.48%) > STRONG (0.00%).

### Score Margin Buckets
- **0.0 - 3.9:** 87 cycles, 0 issued, 0 HIT, 0 MISS (Accuracy: Withheld)
- **4.0 - 7.9:** 51 cycles, 0 issued, 0 HIT, 0 MISS (Accuracy: Withheld)
- **8.0 - 11.9:** 34 cycles, 32 issued, 19 HIT, 13 MISS (Accuracy: 59.38%)
- **12.0 - 17.9:** 27 cycles, 27 issued, 10 HIT, 17 MISS (Accuracy: 37.04%)
- **18.0+:** 1 cycles, 1 issued, 0 HIT, 1 MISS (Accuracy: 0%)
- *Verdict:* Extreme negative correlation: lowest qualifying margin (8–11.9) had 59.38% accuracy, while higher margins (12–17.9) dropped to 37.04%, and 18+ was 0.00%. Score margin does NOT separate winners from losers.

## 8. FAMILY ABLATION DIAGNOSTIC & MODEL REDUNDANCY
### Standalone Family Performance Across All 200 Spins
| Information Family | Predictions | HIT | MISS | Accuracy (%) | Agreement Rate with Phase-2 (%) | Role in Architecture |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Multi-Window** | 178 | 85 | 93 | 47.75% | **100.00%** (60/60) | **Completely Dominant** |
| **Motifs** | 185 | 95 | 90 | 51.35% | **88.33%** (53/60) | Redundant with Markov ($k=2$) |
| **Transitions** | 190 | 95 | 95 | 50% | **88.33%** (53/60) | Redundant with Motifs |
| **Streak** | 150 | 71 | 79 | 47.33% | 50.00% (30/60) | Neutral prior during short runs |
| **Regime** | 43 | 19 | 24 | 44.19% | 45.00% (27/60) | Modulator / Gate |

### Model Redundancy Test Across All 200 Spins
- **Phase-2 vs Phase-1 (35 Mutually Issued Rounds):**
  - Directional Agreement: **35 / 35 (100.00%)** | Opposite: 0
  - Both HIT: 20 | Both MISS: 15 | P1-only: 0 | P2-only: 0
  - *Finding:* Phase-2 **never once disagreed** with Phase-1 on mutually issued rounds. It offered zero independent directional value.
- **Phase-2 vs Baseline-50 (59 Mutually Issued Rounds):**
  - Directional Agreement: **55 / 59 (93.22%)** | Opposite: 4 (6.78%)
  - *Finding:* Phase-2 reproduced the simple 50-spin baseline on 93.2% of mutual rounds.

## 9. ACTUAL OUTCOME DISTRIBUTION & ZERO AUDIT
- **Window A (#1–#107):** RED = 50 (46.7%), BLACK = 57 (53.3%), ZERO = 0 (0.0%)
- **Window B (#108–#176):** RED = 35 (50.7%), BLACK = 33 (47.8%), ZERO = 1 (1.4%)
- **Window C (#177–#200):** RED = 8 (33.3%), BLACK = 14 (58.3%), ZERO = 2 (8.3%)
- **Complete Experiment (#1–#200):** RED = 93 (46.5%), BLACK = 104 (52.0%), ZERO = 3 (1.5%)

### Complete Zero Outcome Audit
- **Spin #165 (Pocket 0 GREEN):** Phase1 = NO_SIGNAL (NOT_EVALUATED) | Baseline50 = RED (MISS) | Phase2 = NO_SIGNAL (NOT_EVALUATED)
- **Spin #188 (Pocket 0 GREEN):** Phase1 = NO_SIGNAL (NOT_EVALUATED) | Baseline50 = BLACK (MISS) | Phase2 = NO_SIGNAL (NOT_EVALUATED)
- **Spin #200 (Pocket 0 GREEN):** Phase1 = NO_SIGNAL (NOT_EVALUATED) | Baseline50 = BLACK (MISS) | Phase2 = BLACK (MISS)

## 10. INFORMATIONAL ₹4,000 FLAT-BET BANKROLL SIMULATION
### Window C (#177–#200 Holdout Only)
| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Max Drawdown | Longest Losing Streak |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Phase-1** | 15 | 9 | 6 | ₹4300 | **+₹300** | ₹200 | 2 |
| **Baseline-50** | 24 | 14 | 10 | ₹4400 | **+₹400** | ₹400 | 3 |
| **Phase-2** | 17 | 10 | 7 | ₹4300 | **+₹300** | ₹400 | 4 |

### Complete Experiment Window D (#1–#200 Full)
| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Peak | Trough | Max Drawdown | Longest Losing Streak |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Phase-1** | 79 | 42 | 37 | **₹4500** | **+₹500** | ₹4700 | ₹3800 | ₹900 | 8 |
| **Baseline-50** | 183 | 84 | 99 | **₹2500** | **-₹1500** | ₹4700 | ₹2000 | ₹2700 | 9 |
| **Phase-2** | 60 | 29 | 31 | **₹3800** | **-₹200** | ₹4200 | ₹3400 | ₹800 | 6 |

## 11. DIRECT ANSWERS TO QUESTIONS 1–32
1. **Exact latest settled spin?** Spin #200.
2. **Are all #1–#200 records trusted?** YES. Exactly 200 / 200 (100.0%) trusted.
3. **Any future leakage?** ZERO future leakage.
4. **Any missing/duplicate/corrupted records?** Evaluations: 0 missing, 0 duplicates. Cycles: 2 orphan cycles at spins 182/183, but all evaluated cycles were 100% pre-spin verified.
5. **Final Phase1 cumulative accuracy?** 53.16% (42/79).
6. **Final Baseline cumulative accuracy?** 45.90% (84/183).
7. **Final Phase2 cumulative accuracy?** 48.33% (29/60).
8. **Phase1 accuracy in #177–#200?** 60.00% (9/15).
9. **Baseline accuracy in #177–#200?** 58.33% (14/24).
10. **Phase2 accuracy in #177–#200?** 58.82% (10/17).
11. **Which model won the FINAL unseen holdout?** Phase-1 in accuracy (60.00%); Baseline-50 in simulated P/L (+₹400).
12. **Which model won cumulatively?** Color Phase-1 (53.16% accuracy, +₹500 P/L).
13. **Did Phase1's initial advantage generalize?** Fluctuate around mean; cumulative 53.16% is not statistically significant.
14. **Did Phase2's rebound generalize?** Yes, rebounded to 58.82% in Window C, bringing cumulative accuracy to 48.33% (exact regression to 18/37 mean).
15. **Did Phase2 remain excessively selective?** Yes. Withheld 70.0% of rounds (140 NO_SIGNALs).
16. **Did Phase2 retain RED/BLACK bias?** Followed local outcome distribution (issued 17 black in black-heavy holdout; cumulative 88.3% black).
17. **Did STRONG signals ever become usable?** NO. Only 1 STRONG issued (Spin 184) and it lost (0.0% accuracy).
18. **Were MEDIUM signals better than WEAK?** NO. WEAK (52.78%) beat MEDIUM (43.48%).
19. **Did higher score margin mean higher accuracy?** NO. Margins 8–11.9 (59.38%) beat margins 12–17.9 (37.04%).
20. **Did greater family agreement mean higher accuracy?** NO. Agreement 3 (57.69%) beat Agreement 4 (47.62%).
21. **Did w10-vs-w50 advantage generalize?** Narrowed from 66.7% in Window A to 61.1% cumulative.
22. **Did motifs add value?** NO. Collapsed to length-2 transitions.
23. **Did Markov add value?** NO. Transitions had 50.0% standalone accuracy.
24. **Did regime detection add value?** NO. Regime standalone accuracy was 44.19%.
25. **Did streak logic add value?** NO. Streak standalone accuracy was 47.33%.
26. **Does Phase2 provide independent information over simpler models?** NO. 100% directional agreement with Phase-1 on mutual rounds; 93.2% agreement with Baseline-50.
27. **Is any competitor statistically distinguishable from roulette chance?** NO. Binomial $p > 0.05$ across all models.
28. **Is there credible evidence of predictive edge?** ZERO evidence of predictive edge.
29. **Which Phase2 components appear redundant?** Motifs ($k \ge 3$), Markov transitions, and Regimes are heavily redundant with Multi-Window.
30. **Which Phase2 components deserve further research?** Short-term vs long-term divergence ($w_{10}$ vs $w_{50}$) and Bayesian shrinkage.
31. **Should Phase2 now be considered COMPLETE as a frozen experiment?** YES. Full 200-spin milestone reached with 100% integrity.
32. **Is it scientifically valid to use #1–#200 as development data for Phase3?** YES, provided Phase3 is validated strictly on future unseen spins.

## 12. FINAL RESEARCH VERDICT
### Classification: C. NO EVIDENCE OF EDGE
*Reasoning:* Across 200 consecutive immutable blind-validation spins, Color Phase-2 Candidate Engine achieved **48.33% accuracy** on issued bets, converging directly onto the mathematical baseline of European roulette ($18/37 = 48.65\%$, $\Delta = -0.32$ pp, $p = 1.0000$). Internal signal labels and score margins showed zero positive calibration. The data integrity of the blind test was 100% sound, confirming that the absence of edge is an authentic empirical reality of the physical game rather than a data recording error.

---
```text
COLOR PHASE-2 FINAL 200-SPIN AUDIT COMPLETE

Latest settled spin: 200
Trusted #1–#200:    200 / 200 (100.0%)
Future leakage:      ZERO

--- FINAL HOLDOUT #177–#200 (N=24) ---
Phase1:     15 issued |  9 HIT (60.00%) | Diff vs ref: +11.35 pp
Baseline50: 24 issued | 14 HIT (58.33%) | Diff vs ref:  +9.68 pp
Phase2:     17 issued | 10 HIT (58.82%) | Diff vs ref: +10.17 pp

--- COMPLETE #1–#200 (N=200) ---
Phase1:      79 issued | 42 HIT (53.16%) | Diff vs ref: +4.52 pp
Baseline50: 183 issued | 84 HIT (45.90%) | Diff vs ref: -2.75 pp
Phase2:      60 issued | 29 HIT (48.33%) | Diff vs ref: -0.32 pp

Best final-holdout model: Color Phase-1 (60.00%)
Best cumulative model:    Color Phase-1 (53.16%)

Phase2 coverage:              30.00% (60 issued / 140 NO_SIGNAL)
Phase2 RED/BLACK distribution: 7 RED (11.67%) / 53 BLACK (88.33%)

Independent Phase2 information: 0.00% (100% agreement with Phase-1; 93.2% with Baseline)
Signal calibration:             UNCALIBRATED (WEAK 52.8% > MEDIUM 43.5% > STRONG 0.0%)
Margin calibration:             NEGATIVE CORRELATION (8-11.9: 59.4% vs 12-17.9: 37.0%)
Family agreement calibration:   UNCALIBRATED (Agreement 3: 57.7% vs Agreement 4: 47.6%)

Evidence of predictive edge: ZERO (p > 0.05 across all models)

FINAL PHASE2 VERDICT: C. NO EVIDENCE OF EDGE

PHASE2 FROZEN EXPERIMENT COMPLETE: YES
SAFE TO BEGIN SEPARATE PHASE3 RESEARCH: YES
```