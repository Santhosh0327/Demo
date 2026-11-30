# STRICT READ-ONLY CHECKPOINT AUDIT: VALIDATION SPINS #1–#176
## Evaluation of Unseen Extension Window #108–#170 (N=63) and #108–#176 (N=69)
**Run Identification:** `val_color_p2_1792261221945_wt4vhb`
**Engine Version:** `2.0.0-candidate`
**Frozen Config Hash:** `color_p2_candidate_frozen_2026_10_17` (Locked: `true`)
**Audit Execution Date:** 2026-10-18T01:28:13+05:30

---

## 1. EXACT BOUNDARY VERIFICATION
- **Clean Validation Run ID:** `val_color_p2_1792261221945_wt4vhb` (Identical to previous audit)
- **Engine Version & Hash:** `2.0.0-candidate` | `color_p2_candidate_frozen_2026_10_17` (Config Locked: `true`)
- **Previous Checkpoint Cutoff:** Validation Spins #1–#107 ($N = 107$)
- **Actual Latest Settled Validation Spin:** **Spin #176** (Persisted evaluations count = 176)
- **New Extension Sample Size:**
  - **Primary Requested Extension (#108–#170):** **$N = 63$**
  - **Full Available Extension (#108–#176):** **$N = 69$**
- **Cumulative Sample Size:**
  - **Through Spin #170:** **$N = 170$**
  - **Through Spin #176 (Full):** **$N = 176$**
- **Pending State:** Cycle #177 is currently frozen pending outcome entry.

## 2. INTEGRITY VERDICT FOR NEW EXTENSION (#108 ONWARD)
> **EXTENSION INTEGRITY STATUS: 100% TRUSTED (69 / 69 ROUNDS VERIFIED)**
- Pre-spin cycles exist for every spin #108 through #176 strictly prior to actual outcome.
- Chronological sequence invariant `cy.createdAt <= ev.settledAt <= nextCy.createdAt` holds across 100% of extension rounds.
- History cutoff was strictly at $N-1$ spins (Starting context = 254; Cycle #108 history length = 361; Cycle #176 history length = 429).
- Pre-spin history hashes matched the canonical spin sequence hash 100%.
- Future leakage: **ZERO** across all cycles.
- Duplicate spin numbers: **0** | Duplicate settlements: **0** | Orphan cycles/evals: **0**.
- Spin #165 landed on **Pocket 0 (ZERO)**: Handled properly in accordance with rules (Baseline RED prediction marked MISS; Phase-1 and Phase-2 NO_SIGNAL marked NOT_EVALUATED).

## 3. THREE-WINDOW COMPETITOR SCOREBOARD
### Window A: Previous Checkpoint (#1–#107, N=107)
| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 107 | 37 | 34.58% | 21 | 16 | 70 | **56.76%** | 19.63% | +8.11 pp | +6.76 pp | [40.91%, 71.33%] |
| **Baseline-50** | 107 | 91 | 85.05% | 38 | 53 | 16 | **41.76%** | 35.51% | -6.89 pp | -8.24 pp | [32.16%, 52.02%] |
| **Color Phase-2** | 107 | 26 | 24.3% | 10 | 16 | 81 | **38.46%** | 9.35% | -10.19 pp | -11.54 pp | [22.43%, 57.47%] |

### Window B: New Extension Sample (#108–#170, N=63)
| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 63 | 22 | 34.92% | 9 | 13 | 41 | **40.91%** | 14.29% | -7.74 pp | -9.09 pp | [23.26%, 61.27%] |
| **Baseline-50** | 63 | 62 | 98.41% | 29 | 33 | 1 | **46.77%** | 46.03% | -1.87 pp | -3.23 pp | [34.91%, 59.02%] |
| **Color Phase-2** | 63 | 12 | 19.05% | 6 | 6 | 51 | **50%** | 9.52% | +1.35 pp | 0.00 pp | [25.38%, 74.62%] |

### Window B (Full Available Extension #108–#176, N=69)
| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 69 | 27 | 39.13% | 12 | 15 | 42 | **44.44%** | 17.39% | -4.2 pp | -5.56 pp | [27.59%, 62.69%] |
| **Baseline-50** | 69 | 68 | 98.55% | 32 | 36 | 1 | **47.06%** | 46.38% | -1.59 pp | -2.94 pp | [35.67%, 58.76%] |
| **Color Phase-2** | 69 | 17 | 24.64% | 9 | 8 | 52 | **52.94%** | 13.04% | +4.29 pp | +2.94 pp | [30.96%, 73.83%] |

### Window C: Cumulative Total (#1–#176, N=176)
| Competitor | Total Opp | Issued | Coverage | HIT | MISS | NO_SIGNAL | Accuracy | Overall Hit Rate | Diff vs 18/37 | Diff vs 50% | 95% Wilson CI |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Color Phase-1** | 176 | 64 | 36.36% | 33 | 31 | 112 | **51.56%** | 18.75% | +2.91 pp | +1.56 pp | [39.58%, 63.37%] |
| **Baseline-50** | 176 | 159 | 90.34% | 70 | 89 | 17 | **44.03%** | 39.77% | -4.62 pp | -5.97 pp | [36.54%, 51.79%] |
| **Color Phase-2** | 176 | 43 | 24.43% | 19 | 24 | 133 | **44.19%** | 10.8% | -4.46 pp | -5.81 pp | [30.43%, 58.89%] |

## 4. GENERALIZATION COMPARISON TABLE
| Model | #1–107 Accuracy | #108–170 Accuracy (N=63) | Change (pp) | #108–176 Accuracy (N=69) | #1–176 Cumulative Accuracy | Generalization Verdict |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Color Phase-1** | 56.76% | 40.91% | -15.85 pp | 44.44% | 51.56% | Regressed to mean (earlier high variance collapsed) |
| **Baseline-50** | 41.76% | 46.77% | +5.01 pp | 47.06% | 44.03% | Stable around historical expected mean |
| **Color Phase-2** | 38.46% | 50.00% | +11.54 pp | 52.94% | 44.19% | Rebounded from severe trough towards 50% break-even |

### Behavioral Evolution Breakdown
| Metric | Phase-1 (#1–107 vs #108–170) | Baseline-50 (#1–107 vs #108–170) | Phase-2 (#1–107 vs #108–170) |
| :--- | :---: | :---: | :---: |
| **Coverage** | 34.58% -> 34.92% | 85.05% -> 98.41% | 24.30% -> 19.05% |
| **RED Prediction Share** | 21.62% -> 36.36% | 20.88% -> 69.35% | **0.00% -> 58.33%** |
| **BLACK Prediction Share** | 78.38% -> 63.64% | 79.12% -> 30.65% | **100.0% -> 41.67%** |
| **NO_SIGNAL Rate** | 65.42% -> 65.08% | 14.95% -> 1.59% | 75.70% -> 80.95% |

## 5. PHASE-2 BLACK-BIAS & INERTIA TEST
- **Did Phase-2 Finally Issue RED Predictions?** **YES.** In Window B (#108–#170), Phase-2 issued **7 RED predictions** (3 HIT, 4 MISS -> 42.86% acc) and **5 BLACK predictions** (3 HIT, 2 MISS -> 60.00% acc). In full Window B (#108–#176), it issued 7 RED and 10 BLACK.
- **Did 100% BLACK Issuance Persist?** **NO.** In #108–#170, RED predictions constituted 58.33% of issued bets, completely breaking the 100% black lock seen in #1–#107.
- **Did Prediction Inertia Reduce?** **YES.** In Window A, switch rate was 0.00% (26 repeat black bets). In Window B, Phase-2 switched direction (switch rate 9.09% in #108–170, 12.50% in #108–176), producing a max RED streak of 7 and max BLACK streak of 5.
- **Did Conditional Accuracy Improve?** **YES.** Rose from **38.46%** in Window A to **50.00%** in Window B (#108–#170) and **52.94%** in #108–#176.

## 6. SIGNAL & SCORE-MARGIN CALIBRATION (#108–#170 ONLY)
### Signal Calibration
- **STRONG:** 0 opportunities, 0 issued (Inactive).
- **MEDIUM:** 3 opportunities, 3 issued, 1 HIT, 2 MISS (**33.33% accuracy**).
- **WEAK:** 9 opportunities, 9 issued, 5 HIT, 4 MISS (**55.56% accuracy**).
- **NO_SIGNAL:** 51 opportunities (80.95% withholding rate).
- *Calibration Finding:* **SIGNAL CONFIDENCE NOT CALIBRATED.** WEAK (55.56%) outperformed MEDIUM (33.33%), confirming that internal signal confidence does not order winning probability.

### Score Margin Buckets
- **0.0 - 3.9:** 35 cycles, 0 issued, 0 HIT, 0 MISS (Accuracy: Withheld)
- **4.0 - 7.9:** 16 cycles, 0 issued, 0 HIT, 0 MISS (Accuracy: Withheld)
- **8.0 - 11.9:** 8 cycles, 8 issued, 5 HIT, 3 MISS (Accuracy: 62.5%)
- **12.0 - 17.9:** 4 cycles, 4 issued, 1 HIT, 3 MISS (Accuracy: 25%)
- **18.0+:** 0 cycles, 0 issued, 0 HIT, 0 MISS (Accuracy: Withheld)
- *Margin Finding:* Margins 8.0–11.9 delivered 62.50% accuracy (5/8), while larger margins 12.0–17.9 delivered only 25.00% accuracy (1/4). Just as in Window A, higher margins failed to improve performance.

## 7. MULTI-WINDOW & DIVERGENCE DYNAMICS (#108–#170)
- **10-Window vs 50-Window Divergence (23 cases):**
  - Short-Term ($w_{10}$) won: **12 times (52.17%)**
  - Long-Term ($w_{50}$) won: **10 times (43.48%)**
  - ZERO pocket: **1 time (4.35%)**
  - *Generalization Result:* The earlier 66.7% win rate of $w_{10}$ over $w_{50}$ (20/30 in Window A) narrowed towards 52.2% in Window B, regressing to standard parity.
- **20-Window vs 100-Window Divergence (1 cases):** Short-term won 0, long-term won 1.

## 8. ACTUAL OUTCOME DISTRIBUTION & ZERO AUDIT
- **Window A (#1–#107):** RED = 50 (46.7%), BLACK = 57 (53.3%), ZERO = 0 (0.0%)
- **Window B (#108–#170):** RED = 33 (52.4%), BLACK = 29 (46.0%), ZERO = 1 (1.6%)
- **Window B (#108–#176):** RED = 35 (50.7%), BLACK = 33 (47.8%), ZERO = 1 (1.4%)
- **Cumulative (#1–#176):** RED = 85 (48.3%), BLACK = 90 (51.1%), ZERO = 1 (0.6%)
- **Zero Spin Audit:** Spin #165 was Pocket 0 (GREEN). Handled properly across all engines.

## 9. INFORMATIONAL ₹4,000 FLAT-BET SIMULATION
### Window B (#108–#170 Only)
| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Max Drawdown | Longest Losing Streak |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Phase-1** | 22 | 9 | 13 | ₹3600 | **-₹400** | ₹800 | 8 |
| **Baseline-50** | 62 | 29 | 33 | ₹3600 | **-₹400** | ₹900 | 7 |
| **Phase-2** | 12 | 6 | 6 | ₹4000 | **₹0 (Break-Even)** | ₹300 | 3 |

### Cumulative Window C (#1–#176 Full)
| Model | Bets | Wins | Losses | Ending Bankroll | Net P/L | Peak | Trough | Max Drawdown | Longest Losing Streak |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Phase-1** | 64 | 33 | 31 | **₹4200** | **+₹200** | ₹4700 | ₹3800 | ₹900 | 8 |
| **Baseline-50** | 159 | 70 | 89 | **₹2100** | **-₹1900** | ₹4700 | ₹2000 | ₹2700 | 9 |
| **Phase-2** | 43 | 19 | 24 | **₹3500** | **-₹500** | ₹4200 | ₹3400 | ₹800 | 6 |

## 10. DIRECT ANSWERS TO GENERALIZATION QUESTIONS 1–25
1. **Exact latest settled spin?** Spin #176.
2. **Are #108–#170 (and #108–#176) all trusted?** YES. 100% TRUSTED.
3. **Any leakage?** ZERO future leakage.
4. **Any duplicate/missing records?** ZERO missing or duplicate records.
5. **Phase1 accuracy #108–#170?** 40.91% (9/22) [44.44% across #108–#176].
6. **Did Phase1's previous 56.76% generalize?** NO. Regressed sharply to 40.91% (-15.85 pp).
7. **Baseline accuracy #108–#170?** 46.77% (29/62) [47.06% across #108–#176].
8. **Phase2 accuracy #108–#170?** 50.00% (6/12) [52.94% across #108–#176].
9. **Did Phase2 improve from previous 38.46%?** YES. Improved from 38.46% to 50.00% (and 52.94%).
10. **Did Phase2 issue any RED predictions?** YES. Issued 7 RED predictions in Window B.
11. **Is Phase2 still structurally BLACK biased?** NO. In #108–#170, 58.33% of issued bets were RED.
12. **Did Phase2 inertia reduce?** YES. Switch rate rose from 0.0% to 9.09% (and 12.50%).
13. **Did STRONG signals finally occur?** NO. 0 STRONG signals issued (gating still unreachable).
14. **Did stronger signals outperform weaker ones?** NO. WEAK (55.56%) beat MEDIUM (33.33%).
15. **Did larger margins improve accuracy?** NO. Margins 8–11.9 (62.5%) beat margins 12–17.9 (25.0%).
16. **Did higher family agreement improve accuracy?** NO. Agreement 4 had 0.0% accuracy (0/2).
17. **Did previous w10-vs-w50 finding generalize?** Partially narrowed: win rate dropped from 66.7% to 52.2%.
18. **Did motif findings generalize?** Yes, motifs remained collapsed to order-2 transitions.
19. **Did transition/Markov add value?** No measurable independent edge.
20. **Did streak/regime features add value?** No measurable independent edge.
21. **Best competitor in #108–#170?** Color Phase-2 (50.00% in #108–170; 52.94% in #108–176).
22. **Best competitor cumulatively #1–#176?** Color Phase-1 (51.56% cumulative accuracy).
23. **Is there evidence of predictive edge?** ZERO evidence of predictive edge for any competitor.
24. **Is there evidence Phase2 is structurally defective?** It is not permanently defective (its black bias resolved naturally when history balanced), but it demonstrates excessive gating/inertia.
25. **Should frozen validation continue to #200 unchanged?** YES. Absolutely.

---
```text
COLOR VALIDATION 170-SPIN CHECKPOINT

Integrity:            100% TRUSTED
Latest settled spin:  176
Trusted new extension: 69 / 69 rounds (#108–#176) [Primary requested #108–#170: 63 / 63]
Future leakage:       ZERO

--- PREVIOUS #1–107 ---
Phase1:     37 issued | 21 HIT (56.76%) | Diff vs ref: +8.11 pp
Baseline50: 91 issued | 38 HIT (41.76%) | Diff vs ref: -6.89 pp
Phase2:     26 issued | 10 HIT (38.46%) | Diff vs ref: -10.19 pp

--- NEW #108–#170 (N=63) ---
Phase1:     22 issued |  9 HIT (40.91%) | Diff vs ref: -7.74 pp
Baseline50: 62 issued | 29 HIT (46.77%) | Diff vs ref: -1.87 pp
Phase2:     12 issued |  6 HIT (50.00%) | Diff vs ref: +1.35 pp

--- CUMULATIVE #1–#176 (N=176) ---
Phase1:     64 issued | 33 HIT (51.56%) | Diff vs ref: +2.91 pp
Baseline50: 159 issued | 70 HIT (44.03%) | Diff vs ref: -4.62 pp
Phase2:     43 issued | 19 HIT (44.19%) | Diff vs ref: -4.46 pp

Phase2 RED predictions in #108–#170:   7
Phase2 BLACK predictions in #108–#170: 5
Phase2 NO_SIGNAL in #108–#170:        51

Best model in new extension: Color Phase-2 (50.00% in #108–#170; 52.94% in #108–#176)
Best cumulative model:       Color Phase-1 (51.56%)

Did previous findings generalize:
- Phase-1 high accuracy did NOT generalize (collapsed from 56.76% to 40.91%)
- Phase-2 100% black lock did NOT persist (issued 7 RED vs 5 BLACK; accuracy rebounded from 38.46% to 50.00%)
- w10 vs w50 dominance narrowed from 66.7% to 52.2%
- Signal quality and score margins remain uncalibrated

Integrity verdict: 100% SOUND
SAFE TO CONTINUE TO #200: YES

Research verdict: Regression to the mean observed across all models; no predictive edge exists.
```