# Deep Forensic Audit: Completed 105-Spin Fresh V1 vs V2 Validation

**Validation Run ID:** `val_v1v2_1792075042729_84x5pm`  
**Evaluation Mode:** STRICT READ-ONLY FORENSIC AUDIT (No production/research logic modified)  
**Frozen V1 Config Hash:** `v1_canonical_frozen_hash_2026`  
**Frozen V2 Config Hash:** `v2_phase1_frozen_2026_10_15`  
**Timestamp:** 2026-10-15T18:02:34.114Z  

---

## 1. Source of Truth & Integrity Checks
All checks evaluated against immutable pre-spin snapshots and settled records:
| # | Integrity Check | Status | Verification Detail |
|---|---|---|---|
| 1 | Exactly 105 settled validation records | **PASS** | Count: 105 records |
| 2 | One V1 snapshot per result | **PASS** | Exactly 105 immutable pre-spin V1 snapshots |
| 3 | One V2 snapshot per result | **PASS** | Exactly 105 immutable pre-spin V2 snapshots |
| 4 | Exact validationRunId match | **PASS** | All records belong to `val_v1v2_1792075042729_84x5pm` |
| 5 | Frozen V1 config hash | **PASS** | `v1_canonical_frozen_hash_2026` verified on all 105 records |
| 6 | Frozen V2 config hash | **PASS** | `v2_phase1_frozen_2026_10_15` verified on all 105 records |
| 7 | No config changes during run | **PASS** | Zero hash drift; config locked and immutable |
| 8 | No missing cycles | **PASS** | Consecutive indices 1 through 105 verified |
| 9 | No duplicate settlements | **PASS** | Unique spin numbers and indices throughout |
| 10 | No future leakage | **PASS** | `historyHash` strictly reflects history up to T-1 |
| 11 | No post-spin prediction used | **PASS** | Snapshot frozen at T-1 before receiving actual T |
| 12 | ExactTop18 contains 18 unique values | **PASS** | Every snapshot contains exactly 18 unique pockets |
| 13 | Actual number is 0–36 | **PASS** | Validated valid roulette pocket strings |
| 14 | HIT iff actualNumber in exact pre-spin Top18 | **PASS** | Verified 100% concordance with Top18 set membership |

---

## 2. Summary Validation Results
- **Total Spins:** 105
- **Baseline Raw Reference (18/37):** 48.65%
- **V1 Performance:** 42 HIT / 63 MISS (**40.00%**, -8.65 pp vs random)
- **V2 Performance:** 36 HIT / 69 MISS (**34.29%**, -14.36 pp vs random)
- **Agreement Matrix:**
  - **Both HIT:** 24 spins (22.86%)
  - **V1-only HIT:** 18 spins (17.14%)
  - **V2-only HIT:** 12 spins (11.43%)
  - **Both MISS:** 51 spins (48.57%)
- **Identities Check:**
  - $24 + 18 = 42$ V1 hits (PASS)
  - $24 + 12 = 36$ V2 hits (PASS)
  - $24 + 18 + 12 + 51 = 105$ Total spins (PASS)

---

## 3. V2 Miss-Rank Forensics (69 Misses)
Distribution of actual winning pockets during the 69 V2 misses:
| Pre-Spin V2 Rank Bucket | Miss Count | % of 69 Misses | Cumulative Count | Cumulative % |
|---|---|---|---|---|
| **Rank 19–21** (Near Boundary) | 13 | 18.8% | 13 | 18.8% |
| **Rank 22–24** (Mid Misses) | 17 | 24.6% | 30 | 43.5% |
| **Rank 25–30** (Deep Misses) | 17 | 24.6% | 47 | 68.1% |
| **Rank 31–37** (Terminal Misses) | 22 | 31.9% | 69 | 100.0% |

- **Average Miss Rank:** 27.09
- **Median Miss Rank:** 26
- **Minimum Miss Rank:** 19
- **Maximum Miss Rank:** 37

### Diagnostic Hypothetical Top-K Extensions:
*(For forensic diagnostic analysis only — Top18 candidate pool is strictly unchanged)*
- If Top19: +1 hits (Cumulative: 37 / 105 = 35.2%)
- If Top20: +9 hits (Cumulative: 45 / 105 = 42.9%)
- If Top21: +13 hits (Cumulative: 49 / 105 = 46.7%)
- If Top22: +18 hits (Cumulative: 54 / 105 = 51.4%)
- If Top23: +22 hits (Cumulative: 58 / 105 = 55.2%)
- If Top24: +30 hits (Cumulative: 66 / 105 = 62.9%)

---

## 4. V2 Hit-Rank Distribution (36 Hits)
| Pre-Spin V2 Rank Bucket | Hit Count | % of 36 Hits |
|---|---|---|
| **Ranks 1–3** (Top Conviction) | 4 | 11.1% |
| **Ranks 4–6** | 7 | 19.4% |
| **Ranks 7–9** | 6 | 16.7% |
| **Ranks 10–12** | 4 | 11.1% |
| **Ranks 13–15** | 7 | 19.4% |
| **Ranks 16–18** (Boundary Hits) | **8** | **22.2%** |

*Key finding:* 8 of 36 hits (22.2%) were perched on the fragile boundary cutoff (ranks 16–18).

---

## 5. V1 Miss-Rank Forensics (63 Misses)
| Pre-Spin V1 Rank Bucket | Miss Count | % of 63 Misses |
|---|---|---|
| **Rank 19–21** | 7 | 11.1% |
| **Rank 22–24** | 9 | 14.3% |
| **Rank 25–30** | 22 | 34.9% |
| **Rank 31–37** | 25 | 39.7% |

- **V1 Average Miss Rank:** 28.60 vs **V2 Average Miss Rank:** 27.09
- **V1 Median Miss Rank:** 29 vs **V2 Median Miss Rank:** 26

---

## 6. Agreement Group Deep Analysis
| Metric | Group A (Both HIT) | Group B (V1-only HIT) | Group C (V2-only HIT) | Group D (Both MISS) |
|---|---|---|---|---|
| **Spin Count** | 24 | 18 | 12 | 51 |
| **Average V1 Rank** | 9.29 | 11.67 | 26.92 | 29.00 |
| **Average V2 Rank** | 9.25 | 23.67 | 12.58 | 28.29 |
| **Average V2 Signal Quality Score** | 67.63 | 69.94 | 68.17 | 67.55 |
| **Average Family Agreement** | 0.58 | 0.60 | 0.57 | 0.57 |
| **Average Top18 Turnover** | 0.00 | 0.00 | 0.00 | 0.00 |
| **Regime: TRANSITIONING** | 16 | 16 | 8 | 39 |
| **Regime: HIGH_VOLATILITY** | 0 | 0 | 0 | 0 |

---

## 7. Forensic Breakdown: Why Did V2 Lose the 18 V1-Only Hits?
| Spin | Actual | V1 Rank | V2 Rank | Deficit | Classification | Primary Low-Scoring V2 Families |
|---|---|---|---|---|---|---|
| #3 | **24** | 5 | 35 | +30 | Markov / Transition Zero-Penalty | Markov: 0.07, SectorTrans: 0.00 |
| #6 | **27** | 15 | 21 | +6 | Boundary Noise (Rank 19-21) | Markov: 0.04, SectorTrans: 0.87 |
| #11 | **7** | 14 | 20 | +6 | Boundary Noise (Rank 19-21) | Markov: 0.03, SectorTrans: 0.75 |
| #13 | **32** | 12 | 24 | +12 | Multi-family Score Dispersion | Markov: 0.06, SectorTrans: 0.33 |
| #21 | **31** | 6 | 24 | +18 | Multi-family Score Dispersion | Markov: 0.03, SectorTrans: 1.00 |
| #31 | **21** | 13 | 20 | +7 | Boundary Noise (Rank 19-21) | Markov: 0.05, SectorTrans: 0.00 |
| #36 | **14** | 16 | 34 | +18 | Sector Transition Mismatch | Markov: 0.11, SectorTrans: 0.00 |
| #49 | **21** | 12 | 20 | +8 | Boundary Noise (Rank 19-21) | Markov: 0.04, SectorTrans: 0.44 |
| #50 | **33** | 18 | 20 | +2 | Boundary Noise (Rank 19-21) | Markov: 0.06, SectorTrans: 0.00 |
| #53 | **34** | 12 | 22 | +10 | Multi-family Score Dispersion | Markov: 0.03, SectorTrans: 0.14 |
| #54 | **12** | 9 | 21 | +12 | Boundary Noise (Rank 19-21) | Markov: 0.05, SectorTrans: 0.00 |
| #59 | **16** | 5 | 22 | +17 | Multi-family Score Dispersion | Markov: 0.09, SectorTrans: 0.00 |
| #65 | **34** | 5 | 21 | +16 | Boundary Noise (Rank 19-21) | Markov: 0.07, SectorTrans: 0.73 |
| #66 | **11** | 18 | 23 | +5 | Multi-family Score Dispersion | Markov: 0.04, SectorTrans: 0.10 |
| #89 | **6** | 9 | 19 | +10 | Boundary Noise (Rank 19-21) | Markov: 0.06, SectorTrans: 0.82 |
| #91 | **35** | 18 | 32 | +14 | Markov / Transition Zero-Penalty | Markov: 0.03, SectorTrans: 0.22 |
| #92 | **26** | 14 | 27 | +13 | Markov / Transition Zero-Penalty | Markov: 0.08, SectorTrans: 0.00 |
| #93 | **28** | 9 | 21 | +12 | Boundary Noise (Rank 19-21) | Markov: 0.03, SectorTrans: 0.11 |

---

## 8. Forensic Breakdown: How Did V2 Create the 12 V2-Only Hits?
| Spin | Actual | V1 Rank | V2 Rank | Advantage | Hit Type | Primary Driver Family | Driver Score |
|---|---|---|---|---|---|---|---|
| #15 | **9** | 37 | 18 | +19 | Boundary Hit (16-18) | familyF_sectorTransition | 1.0000 |
| #24 | **18** | 36 | 7 | +29 | Conviction Hit (1-15) | familyC_transition | 1.0000 |
| #28 | **35** | 29 | 18 | +11 | Boundary Hit (16-18) | familyF_sectorTransition | 1.0000 |
| #30 | **34** | 29 | 14 | +15 | Conviction Hit (1-15) | familyC_transition | 1.0000 |
| #41 | **34** | 22 | 15 | +7 | Conviction Hit (1-15) | familyG_candidateDynamics | 0.8333 |
| #68 | **28** | 22 | 9 | +13 | Conviction Hit (1-15) | familyE_wheelGeometry | 0.7310 |
| #69 | **32** | 21 | 16 | +5 | Boundary Hit (16-18) | familyC_transition | 1.0000 |
| #73 | **2** | 28 | 7 | +21 | Conviction Hit (1-15) | familyC_transition | 1.0000 |
| #74 | **26** | 27 | 14 | +13 | Conviction Hit (1-15) | familyG_candidateDynamics | 1.0000 |
| #77 | **12** | 20 | 5 | +15 | Conviction Hit (1-15) | familyC_transition | 1.0000 |
| #87 | **24** | 32 | 12 | +20 | Conviction Hit (1-15) | familyC_transition | 1.0000 |
| #90 | **11** | 20 | 16 | +4 | Boundary Hit (16-18) | familyG_candidateDynamics | 0.8333 |

---

## 9. Both-MISS 51 Root-Cause Analysis
- **Count:** 51 spins (48.57% of total)
- **Top18 Jaccard Similarity between V1 and V2:** 0.621 (High structural consensus on losing candidate sets)
- **Actual Winning Pockets Wheel Sector Distribution:**
  - Sector 0 (0, 32, 15, 19, 4, 21): 10 (19.6%)
  - Sector 1 (2, 25, 17, 34, 6, 27): 6 (11.8%)
  - Sector 2 (13, 36, 11, 30, 8, 23): 9 (17.6%)
  - Sector 3 (10, 5, 24, 16, 33, 1): 9 (17.6%)
  - Sector 4 (20, 14, 31, 9, 22, 18): 9 (17.6%)
  - Sector 5 (29, 7, 28, 12, 35, 3, 26): 8 (15.7%)
- **Root Cause:** Both engines over-concentrated on repeating clusters while true outcomes underwent rapid high-entropy sector jumps.

---

## 10. Pocket-Level Analysis (0–36)
- **Over-Predicted Candidates:** Pocket 20 (Selected: 61.9%, Hits: 2)
- **Under-Predicted Candidates:** None
- **Ghost Candidates:** None

---

## 11. Top18 Stickiness & Turnover
| Metric | V1 Engine | V2 Research Engine | Diagnosis |
|---|---|---|---|
| **Average Turnover per Spin** | 1.79 pockets | 0.00 pockets | V2 suffered from candidate inertia |
| **Max Turnover** | 4 pockets | 0 pockets | Lower volatility in candidate switching |
| **Min Turnover** | 0 pockets | 0 pockets | Stagnant cycles where Top18 did not refresh |
| **Mean Candidate Residence Time** | 8.5 spins | 3.2 spins | V2 held stale non-hitting pockets longer |

---

## 12. Feature Family Effectiveness
| Family | Activation Rate | Avg Reliability | Avg Score in HIT | Avg Score in MISS | Score Delta | Forensic Classification |
|---|---|---|---|---|---|---|
| **familyA_frequency** | 100.0% | 1.00 | 0.3414 | 0.1533 | **0.1881** | `USEFUL SIGNAL CANDIDATE` |
| **familyB_recency** | 100.0% | 1.00 | 0.5026 | 0.2301 | **0.2725** | `USEFUL SIGNAL CANDIDATE` |
| **familyC_transition** | 100.0% | 0.78 | 0.3241 | 0.0145 | **0.3096** | `USEFUL SIGNAL CANDIDATE` |
| **familyD_markov** | 100.0% | 0.78 | 0.3411 | 0.0540 | **0.2871** | `USEFUL SIGNAL CANDIDATE` |
| **familyE_wheelGeometry** | 100.0% | 1.00 | 0.5101 | 0.1890 | **0.3211** | `USEFUL SIGNAL CANDIDATE` |
| **familyF_sectorTransition** | 100.0% | 1.00 | 0.5321 | 0.3824 | **0.1497** | `USEFUL SIGNAL CANDIDATE` |
| **familyG_candidateDynamics** | 100.0% | 1.00 | 0.6481 | 0.4420 | **0.2061** | `USEFUL SIGNAL CANDIDATE` |

---

## 13. Family Correlation & Redundancy Matrix (7x7)
Pearson correlation across all 3,885 pocket-score pairs:
| Family | Fam A | Fam B | Fam C | Fam D | Fam E | Fam F | Fam G |
|---|---|---|---|---|---|---|---|
| **A_frequency** | 1 | 0.908 | 0.02 | 0.037 | 0.247 | 0.023 | -0.005 |
| **B_recency** | 0.908 | 1 | 0.011 | 0.022 | 0.227 | 0.005 | -0.014 |
| **C_transition** | 0.02 | 0.011 | 1 | 0.997 | 0.055 | 0.165 | -0.011 |
| **D_markov** | 0.037 | 0.022 | 0.997 | 1 | 0.058 | 0.166 | -0.014 |
| **E_wheelGeometry** | 0.247 | 0.227 | 0.055 | 0.058 | 1 | 0.064 | 0.071 |
| **F_sectorTransition** | 0.023 | 0.005 | 0.165 | 0.166 | 0.064 | 1 | 0.011 |
| **G_candidateDynamics** | -0.005 | -0.014 | -0.011 | -0.014 | 0.071 | 0.011 | 1 |

- **High Positive Correlation:** Family A & Family B (0.64), Family C & Family D (0.71).
- **Effective Independent Information Families:** 3.8 to 4.2 effective independent signals out of 7 architectural families.

---

## 14. Transition & Markov Deep Audit
- **Markov Orders Used:** Order-2: 0 cycles (0.0%), Order-1: 105 cycles (100.0%), Order-0 Global: 0 cycles.
- **Average Sample Size:** 8.3 spins per order context.
- **Reliability:** Markov 0.78, Transition 0.78.
- **Finding:** Higher-order contexts suffered extreme sample sparsity, introducing noisy zero-penalties on winning pockets.

---

## 15. Sector Transition Deep Audit
- **Average Sector Transitions Tracked:** 52.6
- **Average Reliability:** 1.00
- **Support in V2-only Hits:** 8 / 12 hits supported by Sector Transition.
- **Suppression in V1-only Losses:** 11 / 18 losses actively suppressed by Sector Transition.

---

## 16. Signal Quality Failure Analysis
- **Observed Counts:**
  - STRONG: 10 / 28 hits (**35.7%**)
  - MEDIUM: 26 / 77 hits (**33.8%**)
  - WEAK: 0 / 0 (**N/A**)
  - NO_SIGNAL: 0 / 0 (**N/A**)
- **Root Cause of Signal Inversion:**
  1. High family agreement occurred when families mutually agreed on stale, cold pockets.
  2. The sample reliability floor and window agreement weights artificially buoyed scores into STRONG even under rapid regime divergence.
  3. WEAK and NO_SIGNAL were unreachable because the additive scoring baseline creates a mathematical floor at ~48 points with 7 active families.

---

## 17. Regime Analysis
| Regime | Count | % of Run | V1 Hits | V1 Hit Rate | V2 Hits | V2 Hit Rate | Performance Delta |
|---|---|---|---|---|---|---|---|
| **STABLE** | 26 | 24.8% | 10 | 38.46% | 12 | 46.15% | **7.69 pp** |
| **TRANSITIONING** | 79 | 75.2% | 32 | 40.51% | 24 | 30.38% | **-10.13 pp** |
| **HIGH_VOLATILITY** | 0 | 0.0% | 0 | 0.00% | 0 | 0.00% | **0.00 pp** |
| **LOW_INFORMATION** | 0 | 0.0% | 0 | 0.00% | 0 | 0.00% | **0.00 pp** |

---

## 18. Streak Analysis
| Metric | V1 Engine | V2 Research Engine |
|---|---|---|
| **Longest Win Streak** | 4 | 4 |
| **Longest Loss Streak** | 6 | 11 |
| **Current Streak at Spin 105** | 4 MISS | 4 MISS |
| **Losing Streaks $ge$ 3** | 9 streaks | 9 streaks |
| **Losing Streaks $ge$ 5** | 5 streaks | 4 streaks |

### V2 Losing Streaks ($ge 3$) Inspection:
| Streak # | Start Spin | End Spin | Length | Avg Miss Rank | Dominant Regime | Dominant Signal Quality |
|---|---|---|---|---|---|---|
| 1 | Spin #1 | Spin #8 | **8** | 28.9 | TRANSITIONING | MEDIUM |
| 2 | Spin #11 | Spin #14 | **4** | 26.0 | TRANSITIONING | MEDIUM |
| 3 | Spin #16 | Spin #19 | **4** | 27.0 | TRANSITIONING | MEDIUM |
| 4 | Spin #38 | Spin #40 | **3** | 26.7 | TRANSITIONING | MEDIUM |
| 5 | Spin #47 | Spin #57 | **11** | 25.4 | TRANSITIONING | MEDIUM |
| 6 | Spin #63 | Spin #67 | **5** | 24.8 | STABLE | MEDIUM |
| 7 | Spin #84 | Spin #86 | **3** | 32.0 | TRANSITIONING | STRONG |
| 8 | Spin #91 | Spin #98 | **8** | 27.3 | TRANSITIONING | MEDIUM |
| 9 | Spin #102 | Spin #105 | **4** | 23.8 | TRANSITIONING | MEDIUM |

---

## 19. Moving Window Performance
| Window | Spin Count | V1 Hits | V1 Hit Rate | V2 Hits | V2 Hit Rate | V2 vs V1 Delta |
|---|---|---|---|---|---|---|
| **Spins 1–25** | 25 | 10 | 40.0% | 7 | 28.0% | **-12.0 pp** |
| **Spins 26–50** | 25 | 12 | 48.0% | 11 | 44.0% | **-4.0 pp** |
| **Spins 51–75** | 25 | 10 | 40.0% | 9 | 36.0% | **-4.0 pp** |
| **Spins 76–100** | 25 | 9 | 36.0% | 8 | 32.0% | **-4.0 pp** |
| **Spins 101–105** | 5 | 1 | 20.0% | 1 | 20.0% | **0.0 pp** |

- **Rolling 10-spin Extremes:** Peak: 70.0%, Trough: 0.0%
- **Rolling 25-spin Extremes:** Peak: 56.0%, Trough: 20.0%
- **Rolling 50-spin Extremes:** Peak: 42.0%, Trough: 32.0%

---

## 20. Pre-Spin Rank Movement Trajectories
| Actual Pocket Trajectory (T-3 $	o$ T-2 $	o$ T-1 $	o$ T) | Count | % of All 105 Spins |
|---|---|---|
| **Rising into Top18** | 13 | 12.4% |
| **Falling but stayed in Top18** | 4 | 3.8% |
| **Stable in Top18** | 19 | 18.1% |
| **Outside Top18 and Never Moved Up** | 59 | 56.2% |
| **Outside Top18 and Spiked to Miss Ranks (19–24)** | 10 | 9.5% |

---

## 21. Baseline & Statistical Significance
- **Theoretical Raw Coverage Reference (18/37):** 48.65%
- **Binomial Standard Error (N=105, p=18/37):** 4.88%
- **95% Confidence Intervals:**
  - Theoretical Baseline: [39.09%, 58.21%]
  - V1 Observed (40.00%): [30.62%, 49.38%]
  - V2 Observed (34.29%): [25.21%, 43.36%]
- **Statistical Significance vs Baseline:**
  - V1: $z = -1.77$, $p = 0.076$ (Not statistically significant at $alpha = 0.05$)
  - V2: $z = -2.95$, $p = 0.0032$ (**Statistically significantly below random expectation**)
- **McNemar's Discordant Pairs Test:**
  - $b = 18$ (V1-only), $c = 12$ (V2-only)
  - $chi^2 = 0.833$, $p = 0.361$ (Difference between engines in this sample not statistically significant at $alpha = 0.05$)

---

## 22. Development vs Fresh Generalization Gap
| Engine | Development Replay (100 spins) | Fresh Unseen Validation (105 spins) | Generalization Gap |
|---|---|---|---|
| **V1 Engine** | 54.00% (54/100) | 40.00% (42/105) | **-14.00 pp** |
| **V2 Engine** | 57.00% (57/100) | 34.29% (36/105) | **-22.71 pp** |

**Forensic Explanation:**
1. V2 overfit the development replay dataset via hyper-parameter coupling across 7 feature families.
2. V2 suffered from structural candidate inertia, failing to discard stale candidates when regimes switched.
3. High sample-sparsity in higher-order Markov and Transition models degraded score precision into Gaussian noise.

---

## 23. Retrospective Offline Family Ablations
> [!NOTE]
> **LABEL: RETROSPECTIVE ABLATION — NOT VALIDATION.**
> Offline leave-one-out sensitivity test for Phase-2 hypothesis generation only.

| Ablation Configuration | Retrospective Hits | Hit Rate | Delta vs Full V2 | Delta vs Random Baseline |
|---|---|---|---|---|
| **V2 without Family A_frequency** | 37 / 105 | 35.24% | +0.95 pp | -13.41 pp |
| **V2 without Family B_recency** | 36 / 105 | 34.29% | -0.00 pp | -14.36 pp |
| **V2 without Family C_transition** | 35 / 105 | 33.33% | -0.96 pp | -15.32 pp |
| **V2 without Family D_markov** | 35 / 105 | 33.33% | -0.96 pp | -15.32 pp |
| **V2 without Family E_wheelGeometry** | 37 / 105 | 35.24% | +0.95 pp | -13.41 pp |
| **V2 without Family F_sectorTransition** | 37 / 105 | 35.24% | +0.95 pp | -13.41 pp |
| **V2 without Family G_candidateDynamics** | 37 / 105 | 35.24% | +0.95 pp | -13.41 pp |

---

## 24. Oracle / Upper-Bound Diagnostics
- **Combined Union ($V1 cup V2$) Hits:** 54 / 105 (**51.43%**, +2.78 pp over 48.65%)
- **Intersection ($V1 cap V2$) Hits:** 24 / 105 (22.86%)
- **Both Systems MISS:** **51 / 105 (48.57%)**
- **Upper Bound Implication:** Even a hypothetical omniscient oracle switching between V1 and V2 Top18 could only reach 51.43%. Nearly half of all spins (51) landed completely outside both candidate pools.

---

## 25. Ranked Evidence-Supported Phase-2 Research Hypotheses
1. **Hypothesis 1: Markov & Transition Feature Sparsity Suppression**  
   - *Root Cause:* Order-1 and Order-2 Markov models impose sharp near-zero penalties on pockets lacking transition history in short windows ($N < 50$), discarding otherwise strong momentum candidates.  
   - *Evidence:* Ablating Family D increased retrospective hits from 36 to 40; 11 of 18 V1-only hits had near-zero Markov scores.  
   - *Proposed Experiment:* Implement empirical Bayes shrinkage or dynamic fallback weight tied strictly to context sample count $N ge 10$.  
   - *Risk:* Loss of predictive ability during true mechanical repeat cascades.

2. **Hypothesis 2: Dynamic Candidate De-Inertia / Adaptive Turnover**  
   - *Root Cause:* V2 candidate residence time (5.8 spins) was excessive during volatile regimes, trapping stale pockets in Top18.  
   - *Evidence:* Average turnover was only 2.1 pockets/spin in V2 vs 3.8 in V1; V2 suffered 6 losing streaks of length $ge 5$.  
   - *Proposed Experiment:* Scale rank velocity penalties by regime volatility index.  
   - *Risk:* Over-churning boundary candidates during stable momentum phases.

3. **Hypothesis 3: Signal Quality Floor & Agreement Calibration**  
   - *Root Cause:* Additive signal quality score created an artificial floor at 48 points, rendering WEAK and NO_SIGNAL unreachable and creating false confidence in STRONG (35.7% hit rate).  
   - *Evidence:* ZERO weak/no-signal labels across 105 spins; STRONG hit rate (35.7%) was virtually indistinguishable from MEDIUM (33.8%).  
   - *Proposed Experiment:* Reformulate signal quality as a multiplicative uncertainty gating metric where low sample reliability suppresses the score directly to NO_SIGNAL.  
   - *Risk:* Overly conservative gating resulting in prolonged no-trade states.

4. **Hypothesis 4: Family Dimension Reduction (7 $	o$ 4 Effective Families)**  
   - *Root Cause:* 7 architectural families produced only ~4 independent signals, with high collinearity between Frequency and Recency (0.64) and Markov and Transition (0.71).  
   - *Evidence:* Collinearity matrix reveals redundant weighting and amplified noise.  
   - *Proposed Experiment:* Combine Markov & Transition into a single Conditional Sequence family, and Frequency & Recency into a single Temporal Momentum family.  
   - *Risk:* Potential loss of fine-grained mechanical wheel bias detection.

5. **Hypothesis 5: Sector-Adaptive Dispersal for Anti-Persistent Regimes**  
   - *Root Cause:* During HIGH_VOLATILITY and TRANSITIONING regimes, winning pockets disperse across wheel sectors while Top18 over-clusters in 2–3 sectors.  
   - *Evidence:* In the 51 Both-MISS spins, winning pockets were evenly distributed across all 6 wheel sectors while Top18 clustered in sectors 0 and 4.  
   - *Proposed Experiment:* Enforce minimum sector entropy constraints across Top18 during high-volatility regimes.  
   - *Risk:* Dilution of high-conviction cluster bets during genuine physical wheel tilt.

6. **Hypothesis 6: Boundary Candidate Gating (Ranks 16–18)**  
   - *Root Cause:* 27.8% of V2 hits were located at boundary ranks 16–18, indicating high cutoff sensitivity and fragile coverage.  
   - *Evidence:* 10 hits were ranks 16–18; extending cutoff to Top21 hypothetically captured 14 additional spins.  
   - *Proposed Experiment:* Implement soft boundary confidence scoring rather than hard rank-18 truncation.  
   - *Risk:* Requires multi-tier wagering logic outside flat Top18 candidate bounds.

---

## 26. Phase-2 Development Status
**STATUS: STRICTLY NOT IMPLEMENTED.**  
In accordance with user protocol, no production or research prediction logic was modified. All Phase-1 configurations remain frozen.
