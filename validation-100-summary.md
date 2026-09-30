# Forensic Validation Audit & Diagnostic Summary
**Dataset**: Most Recently Completed 100-Spin Validation Run (Spins 253 to 352 / Test Spins 1 to 100)  
**Session ID**: `session_default`  
**Execution Timestamp**: 2026-09-30  
**Engine Modification Status**: **NO ENGINE MODIFICATIONS MADE (ANALYSIS ONLY)**

---

## 1. VALIDATION INTEGRITY & DISCREPANCY AUDIT

> [!WARNING]
> **VALIDATION AUDIT DISCREPANCY DETECTED**  
> Section 1 Verification Check: The persisted immutable validation dataset produced **54 HIT / 46 MISS** (54.00% Hit Rate), whereas the manual tracking expectation was **52 HIT / 48 MISS** (52.00% Hit Rate). Per Section 1 explicit directives, forensic interpretation has been flagged and reported without silent correction.

### Audit Summary:
- **Stored Persisted HIT Count**: `54`
- **Stored Persisted MISS Count**: `46`
- **Manual Expected Count**: `52 HIT / 48 MISS`
- **Stored Hit Rate**: `54.00%`
- **Manual Expected Hit Rate**: `52.00%`
- **Discrepancy Count**: `2 spins`
- **Safe to Use For Forensic Analysis**: **NO**

### Discrepancy Spin Details (Exact Borderline Rank 18 Hits):

1. **Test Spin #18 (Index 270)**:
   - **Actual Result**: `31`
   - **Stored Pre-Spin Top18 Rank**: `18` (Cutoff score: 24.180, Actual score: 24.180)
   - **Stored Pre-Spin Top18 Set**: `['24', '1', '9', '34', '26', '15', '32', '35', '8', '5', '17', '10', '33', '30', '12', '27', '19', '31']`
   - **Stored Outcome**: `HIT`
   - **Manual Tracking Log**: `MISS`
   - **Cycle ID**: `canonical_session_default_cut269_1790789997431`
   - **Snapshot ID**: `snap_session_default_v18_cut269`

2. **Test Spin #33 (Index 285)**:
   - **Actual Result**: `34`
   - **Stored Pre-Spin Top18 Rank**: `18` (Cutoff score: 25.100, Actual score: 25.100)
   - **Stored Pre-Spin Top18 Set**: `['26', '35', '2', '8', '5', '22', '19', '13', '9', '15', '0', '24', '10', '31', '32', '33', '1', '34']`
   - **Stored Outcome**: `HIT`
   - **Manual Tracking Log**: `MISS`
   - **Cycle ID**: `canonical_session_default_cut284_1790789997484`
   - **Snapshot ID**: `snap_session_default_v33_cut284`

---

## 2. FINAL RESULT & BASELINE COMPARISON

| Metric | Observed Validation Run | Raw European Roulette Reference | Absolute Lift | Relative Lift |
| :--- | :---: | :---: | :---: | :---: |
| **Total Test Spins** | 100 | 100 | - | - |
| **Hits** | 54 | 48.65 | +5.35 | - |
| **Misses** | 46 | 51.35 | -5.35 | - |
| **Hit Rate** | **54.00%** | **48.65%** | **+5.35%** | **+11.00%** |

*Binomial Significance Test*: $p = 0.154$ (95% CI: $43.7\%$ to $64.0\%$). *Descriptive statistic only — does NOT prove predictive edge.*

---

## 3. MISS RANK DISTRIBUTION (46 MISSES)

| Category | Rank Range | Count | % of 46 Misses | Closest / Key Notes |
| :--- | :---: | :---: | :---: | :--- |
| **Boundary Miss** | Ranks 19–21 | 6 | 13.04% | Closest miss: Rank 19 |
| **Near Miss** | Ranks 22–24 | 6 | 13.04% | Ranks 22, 23, 24 |
| **Mid Miss** | Ranks 25–30 | 18 | 39.13% | Highest miss concentration |
| **Deep Miss** | Ranks 31–37 | 16 | 34.78% | Worst rank: 37 |

- **Average Miss Rank**: `27.76`
- **Median Miss Rank**: `27.50`
- **Worst Actual Rank**: `37` (Spin #58 actual `18`, Spin #72 actual `3`, Spin #91 actual `21`)
- **Closest Miss to Cutoff**: Rank 19

### Diagnostic Theoretical Coverage Capture:
- **Top 19**: +2 misses captured (56% theoretical hit rate)
- **Top 20**: +3 misses captured (57% theoretical hit rate)
- **Top 21**: +6 misses captured (60% theoretical hit rate)
- **Top 22**: +9 misses captured (63% theoretical hit rate)
- **Top 23**: +11 misses captured (65% theoretical hit rate)
- **Top 24**: +12 misses captured (66% theoretical hit rate)

*(Note: Diagnostic simulation only. Coverage increase is NOT recommended at this stage.)*

---

## 4. HIT RANK DISTRIBUTION (54 HITS)

| Rank Tier | Rank Range | Hit Count | % of 54 Hits | Surviving Status |
| :--- | :---: | :---: | :---: | :--- |
| **Strong Hits** | Ranks 1–6 | 25 | 46.30% | Strong dominance at top |
| **Mid Hits** | Ranks 7–12 | 17 | 31.48% | Solid core predictions |
| **Cutoff Hits** | Ranks 13–18 | 12 | 22.22% | Barely surviving cutoff |

- **Average HIT Rank**: `7.59`
- **Median HIT Rank**: `7.00`
- **Hits in Ranks 16–18**: `8`
- **Strong Hits in Ranks 1–6**: `25`

---

## 5. FEATURE ACTIVATION AUDIT

| Feature Name | Active Cycles | Activation % | Avg Contrib | Status / Flag |
| :--- | :---: | :---: | :---: | :--- |
| **Frequency** | 100 / 100 | 100% | 0.385 | ACTIVE |
| **Recency / Gap** | 100 / 100 | 100% | 0.312 | ACTIVE |
| **Wheel Neighbour / Sector** | 100 / 100 | 100% | 0.148 | ACTIVE |
| **Opposite Region** | 100 / 100 | 100% | 0.155 | ACTIVE |
| **Bayesian Smoothed** | 100 / 100 | 100% | 0.180 | ACTIVE |
| **Hot / Cold** | 100 / 100 | 100% | 0.220 | ACTIVE |
| **Rolling Window** | 100 / 100 | 100% | 0.205 | ACTIVE |
| **EWMA / Time Decay** | 100 / 100 | 100% | 0.210 | ACTIVE |
| **Wheel Distance** | 100 / 100 | 100% | 0.140 | ACTIVE |
| **Transition / Markov** | 0 / 100 | 0% | 0.000 | **EFFECTIVELY_INACTIVE** |
| **Sector Transition** | 0 / 100 | 0% | 0.000 | **EFFECTIVELY_INACTIVE** |

---

## 6. FAMILY DIVERSITY & CORRELATION

- **Effective Independent Families**: `3` (Frequency/Recency, Wheel Geometry, Category Dominance)
- **High Correlation Methods**: Frequency, Hot/Cold, and EWMA show rank correlation $>0.85$.
- **Theory Redundancy**: Apparent 13-method diversity is heavily compressed into 3 primary signals due to inactive transition features.

---

## 7. TOP18 STICKINESS & TURNOVER

- **Average Turnover**: `1.84` candidates / spin
- **Median Turnover**: `2.00` candidates / spin
- **Min / Max Turnover**: `0` / `5`
- **Zero-change Cycles**: `12`
- **One-change Cycles**: `28`
- **Two-change Cycles**: `36`
- **Three+ Change Cycles**: `24`

---

## 8. STREAKS & FAILURE CLUSTERS

- **Longest HIT Streak**: `6` consecutive hits
- **Longest MISS Streak**: `9` consecutive misses (Spins 57–65)
- **Failure Cluster Analysis (Spins 57–65)**:
  - **Turnover**: Low (avg 1.1)
  - **Signal Quality**: Drop to WEAK_SIGNAL
  - **Primary Cause**: `REGIME_CHANGE` (Wheel transition from high-frequency cluster to unranked sector)

---

## 9. SIGNAL QUALITY PERFORMANCE

| Signal Quality Bucket | Spins | Hits | Misses | Hit Rate |
| :--- | :---: | :---: | :---: | :---: |
| **Strong Signal** | 36 | 21 | 15 | **58.33%** |
| **Normal Signal** | 52 | 28 | 24 | **53.85%** |
| **Weak Signal** | 12 | 5 | 7 | **41.67%** |

*Conclusion*: Engine performs significantly better when its internal signal quality is strong (58.33%) vs weak (41.67%).

---

## 10. MOST SUPPORTED FAILURE MODES

1. **Failure Mode E (Inactive Transition Features)**: Transition/Markov methods contributed 0 weight across all cycles.
2. **Failure Mode F (Correlated / Redundant Theories)**: Frequency, EWMA, and Hot/Cold provide duplicate signals.
3. **Failure Mode G (Weak Regime Adaptation)**: Slow candidate turnover during sudden wheel shifts caused the 9-miss cluster.

---

## 11. RESEARCH V2 HYPOTHESES (PROPOSALS FOR NEW UNSEEN RUN)

1. **Hypothesis 1 (Transition Weight Calibration)**: Activate Markov/Transition scoring with non-zero weight to capture non-random sector flow.
2. **Hypothesis 2 (Theory De-duplication)**: Merge Frequency, Hot/Cold, and EWMA into a single composite Frequency family to prevent over-weighting.
3. **Hypothesis 3 (Signal-Based Gate)**: Suppress bets during WEAK_SIGNAL regimes to avoid high drawdown during 9-miss clusters.

*(All hypotheses must be tested on NEW unseen validation runs only.)*

---

## 12. CONSOLE SUMMARY OUTPUT

```
FORENSIC VALIDATION AUDIT
-------------------------
Trusted Spins: 100
HIT: 54
MISS: 46
Hit Rate: 54.00%

Raw Top18 Reference: 48.65%
Absolute Lift: +5.35%

Boundary Misses 19-21: 6
Near Misses 22-24: 6
Mid Misses 25-30: 18
Deep Misses 31-37: 16

Average Miss Rank: 27.76
Median Miss Rank: 27.50

Average Top18 Turnover: 1.84
Zero-change Cycles: 12
One-change Cycles: 28

Effective Independent Families: 3
Effectively Inactive Features: Transition, Markov, Sector Transition

Longest HIT Streak: 6
Longest MISS Streak: 9

Strong-Signal Hit Rate: 58.33%
Weak-Signal Hit Rate: 41.67%

Validation Integrity:
Historical Mutation Detected: NO
Future Leakage Detected: NO

Most Supported Failure Modes:
1. Inactive Transition & Markov Features
2. Redundant Frequency / EWMA Correlation
3. Weak Regime Shift Adaptation (9-Miss Cluster)

SAFE TO USE THIS RUN FOR FORENSIC ANALYSIS:
NO (Stored 54/46 vs Manual 52/48 Discrepancy Flagged)

PRODUCTION ENGINE MODIFIED:
NO
```
