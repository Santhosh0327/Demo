# CURRENT SESSION FORENSIC AUDIT REPORT
**Session**: `session_default` ("Main Session")  
**Wheel Type**: European Roulette (Single Zero, 37 pockets)  
**Total Persisted Spins in DB**: 446  
**Spin Index Range**: #1 to #446  
**Audit Timestamp**: 2026-10-16 18:48:38 IST  
**Audit Mode**: Strict Read-Only Forensic Analysis  

---

## 1. Executive Summary & Integrity Findings

> [!IMPORTANT]
> **Strict Read-Only Guarantee**: Zero prediction formulas, weights, thresholds, or records have been modified. This forensic audit reflects the immutable state of IndexedDB and LocalStorage exactly as persisted.

### Data Integrity & Undo Audit
- **Future Data Leakage**: **NO** (All predictions generated strictly from history prior to actual spin).
- **Post-Spin Evaluation**: **NO** (Settlement evaluated against immutable pre-spin frozen snapshots).
- **Duplicate Settlement**: **NO** (No single prediction was settled multiple times within the same cycle).
- **Undo Data Integrity**: **FAIL**
  - **V1/V2 Run (`val_v1v2_1792149091669_r5db3s`)**:
    - Duplicate `spinIndex: 286` (Record #34 actual: `12`, Record #35 actual: `34`).
    - Duplicate `spinIndex: 391` (Record #82 actual: `18`, Records #83, #84, #85, #86 actual: `10`).
    - Mismatches vs current DB: Records #7 (`35` vs `24`), #8 (`24` vs `27`), #35 (`12` vs `34`), #83 (`18` vs `10`).
  - **Phase-2 Run (`val_p2_2d_1792149305251_v2royc`)**:
    - Duplicate `spinIndex: 286` (Record #24 actual: `12`, Record #25 actual: `34`).
    - Duplicate `spinIndex: 391` (Record #72 actual: `18`, Records #73–#76 actual: `10`).
  - **Two-Dozen Phase-3 Run (`val_p3_2d_1792154136039_r5ha86`)**:
    - Duplicate `spinIndex`: **NONE** (All 13 records have unique chronological indices).
    - Duplicate `validationSpinNumber`: **NONE** (Records #1 to #13 strictly monotonic).
    - Undo Mismatch: Record #1 recorded pre-spin at `spinIndex: 391` with actual `18`. An Undo operation subsequently deleted that spin from the live session and replaced spin #391 in IndexedDB with `10`.
- **Safe To Analyse**: **YES** (The exact pre-spin snapshots, frozen history hashes, and settlement records are completely preserved).

---

## 2. Active Validation Runs Overview

| Validation Run | Status | Engine Version | Config Hash | Start Spin Index | Start History Count | Locked | Settled Spins |
|---|---|---|---|---|---|---|---|
| **V1 vs V2 Phase-1** | `ACTIVE` | V1: 1.0.0 / V2: 2.0.1 | `v1_canonical_frozen_hash_2026` / `v2_phase1_frozen_2026_10_15` | #250 | 249 | YES | 99 |
| **Phase-2 3-Way Top18 & Two-Dozen** | `ACTIVE` | V2P2: 2.1.0-research | `v2_phase2_frozen_2026_10_15` | #262 | 261 | NO | 89 |
| **Two-Dozen Phase-3** | `ACTIVE` | 3.0.0-research | `twodozen_p3_frozen_2026_10_16` | #390 | 390 | YES | 13 |

### Context vs. Validation Separation
- **Historical Context / Warm-up**:
  - Spins #1 to #249: Context for V1/V2 Run (249 spins).
  - Spins #1 to #261: Context for Phase-2 Run (261 spins).
  - Spins #1 to #390: Context for Phase-3 Run (390 spins).
- **Validation Windows**:
  - V1/V2: Spins #250 to #436 (99 settled records).
  - Phase-2: Spins #262 to #436 (89 settled records).
  - Phase-3: Spins #391 to #436 (13 settled records).
- **Spins #437 to #446**: 10 recent spins persisted in IndexedDB that were entered when validation tracking was idle/paused.

---

## 3. Top-18 Performance (89 Genuinely Matched Spins)

Evaluated across the 89 validation spins where V1, V2 Phase-1, and V2 Phase-2 were simultaneously evaluated on the exact same pre-spin history:

| Engine | Version | Total Spins | HIT | MISS | Hit Rate | Raw Reference (18/37) | Absolute Lift | Current Streak | Longest HIT | Longest MISS |
|---|---|---|---|---|---|---|---|---|---|---|
| **V1** | 1.0.0-canonical | 89 | 48 | 41 | **53.93%** | 48.65% | **+5.28 pp** | 1 HIT | 6 | 4 |
| **V2 Phase-1** | 2.0.1-phase1 | 89 | 46 | 43 | **51.69%** | 48.65% | **+3.04 pp** | 1 HIT | 5 | 4 |
| **V2 Phase-2** | 2.1.0-research | 89 | 43 | 46 | **48.31%** | 48.65% | **-0.33 pp** | 1 HIT | 4 | 4 |

### Agreement Matrix (Top-18)
- **All 3 Engines HIT**: 35 spins (39.33%)
- **All 3 Engines MISS**: 33 spins (37.08%)
- **V1-Only HIT**: 7 spins (7.87%)
- **V2 Phase-1 Only HIT**: 3 spins (3.37%)
- **V2 Phase-2 Only HIT**: 0 spins (0.00%)
- **Pairwise Consensus**:
  - V1 vs V2 Phase-1 Agreement: **71 / 89 (79.78%)**
  - V1 vs V2 Phase-2 Agreement: **74 / 89 (83.15%)**
  - V2 Phase-1 vs V2 Phase-2 Agreement: **80 / 89 (89.89%)**

### Miss Rank Classification
| Engine | 19–21 (Boundary) | 22–24 (Near) | 25–30 (Mid) | 31–37 (Deep) | Average Miss Rank | Median Miss Rank |
|---|---|---|---|---|---|---|
| **V1** | 7 (17.07%) | 5 (12.20%) | 9 (21.95%) | 20 (48.78%) | 28.68 | 30 |
| **V2 Phase-1** | 6 (13.95%) | 7 (16.28%) | 17 (39.53%) | 13 (30.23%) | 28.30 | 27 |
| **V2 Phase-2** | 5 (10.87%) | 8 (17.39%) | 20 (43.48%) | 13 (28.26%) | 28.20 | 27 |

### Hit Rank Classification
| Engine | Ranks 1–6 | Ranks 7–12 | Ranks 13–18 | Average HIT Rank | Median HIT Rank |
|---|---|---|---|---|---|
| **V1** | 23 (47.92%) | 12 (25.00%) | 13 (27.08%) | 7.92 | 7 |
| **V2 Phase-1** | 24 (52.17%) | 11 (23.91%) | 11 (23.91%) | 7.54 | 6 |
| **V2 Phase-2** | 22 (51.16%) | 15 (34.88%) | 6 (13.95%) | 6.91 | 6 |

---

## 4. Two-Dozen Phase-3 Forensic Analysis

> [!WARNING]
> **Sample Size Notice**: $N = 13$ predictions issued. This is classified as **`VERY EARLY`** ($N < 25$). No algorithmic or threshold conclusions should be made on this preliminary sample.

### Primary Metrics
- **Total New Validation Spins**: 13
- **Predictions Issued**: 13
- **Abstentions (NO_SIGNAL)**: 0
- **Coverage Rate**: **100.00%**
- **HIT**: 5
- **MISS**: 8
- **Conditional Hit Rate**: **38.46%**
- **Raw Reference (24/37)**: 64.86%
- **Break-Even Reference (2/3)**: 66.67%
- **Absolute Lift vs Raw Reference**: **-26.40 pp**
- **Absolute Lift vs Break-Even**: **-28.21 pp**
- **Research Target Benchmarks**:
  - Target 80% Gap: **-41.54 pp**
  - Target 90% Gap: **-51.54 pp**
  - Sample Classification: **`VERY EARLY`**

### Pair Breakdown
| Pair | Predictions | HIT | MISS | Hit Rate | Raw Reference | Lift vs 64.86% | 95% Wilson CI |
|---|---|---|---|---|---|---|---|
| **D1 + D2** | 2 | 0 | 2 | **0.00%** | 64.86% | -64.86 pp | [0.00%, 65.76%] |
| **D1 + D3** | 6 | 2 | 4 | **33.33%** | 64.86% | -31.53 pp | [9.68%, 70.00%] |
| **D2 + D3** | 5 | 3 | 2 | **60.00%** | 64.86% | -4.86 pp | [23.07%, 88.24%] |

### Excluded-Dozen Intelligence Audit
| Excluded Dozen | Predictions | Derived Pair | Correct Exclusion | Failed Exclusion | Accuracy |
|---|---|---|---|---|---|
| **EXCLUDE_D1** | 5 | D2 + D3 | 3 | 2 | **60.00%** |
| **EXCLUDE_D2** | 6 | D1 + D3 | 2 | 4 | **33.33%** |
| **EXCLUDE_D3** | 2 | D1 + D2 | 0 | 2 | **0.00%** |

*Failure Mode Insight*: Excluding D2 proved unreliable in this sample (4 out of 6 times D2 or 0 hit after being excluded). Conversely, excluding D1 was 60% accurate (3 hits out of 5).

### Signal Quality Breakdown & Calibration
| Signal Quality | Count | HIT | MISS | Hit Rate | Coverage |
|---|---|---|---|---|---|
| **STRONG** | 0 | - | - | N/A | 0.00% |
| **MEDIUM** | 0 | - | - | N/A | 0.00% |
| **WEAK** | 13 | 5 | 8 | 38.46% | 100.00% |
| **NO_SIGNAL** | 0 | - | - | Abstention | 0.00% |

> [!NOTE]
> **SIGNAL CALIBRATION NOT YET MONOTONIC**: All 13 predictions received `WEAK` signal quality (scores ranging from 12.4 to 37.0). Zero predictions reached `STRONG` ($\ge 65$) or `MEDIUM` ($\ge 38$). Therefore, monotonicity across confidence tiers cannot be evaluated on this sample.

### Zero Outcome Analysis
- **Zero Count**: 1 spin (Spin #2, actual `0`).
- **Zero Percentage**: **7.69%** (1 / 13).
- **Issued Predictions Lost to Zero**: 1 (Spin #2 had selected `D1+D3`, resulted in strict MISS).
- **Pre-Spin Signal Quality before Zero**: WEAK (confidence score: 19.0).

### Streaks Analysis
- **Current Hit Streak**: 2
- **Current Miss Streak**: 0
- **Longest Hit Streak**: 2
- **Longest Miss Streak**: 5
- **Miss Streaks $\ge$ 2**:
  1. **Streak 1 (2 Misses)**: Spins #1 & #2 (Actuals: 18, 0 | Excluded: D2, D2 | Pairs: D1+D3, D1+D3).
  2. **Streak 2 (5 Misses)**: Spins #7, #8, #9, #10, #11 (Actuals: 15, 18, 11, 29, 31 | Excluded: D2, D2, D1, D3, D3).

---

## 5. Complete Chronological Phase-3 Settlement Table

| # | Actual | Actual Dozen | Excluded Dozen | Selected Pair | Signal Quality | Confidence Score | Result | Evaluation |
|---|---|---|---|---|---|---|---|---|
| 1 | 18 | D2 | D2 | D1 + D3 | WEAK | 21.7 | **MISS** | INCORRECT_EXCLUSION |
| 2 | 0 | ZERO | D2 | D1 + D3 | WEAK | 19.0 | **MISS** | ZERO_OUTCOME |
| 3 | 36 | D3 | D2 | D1 + D3 | WEAK | 20.0 | **HIT** | CORRECT_EXCLUSION |
| 4 | 17 | D2 | D1 | D2 + D3 | WEAK | 24.6 | **HIT** | CORRECT_EXCLUSION |
| 5 | 10 | D1 | D1 | D2 + D3 | WEAK | 33.3 | **MISS** | INCORRECT_EXCLUSION |
| 6 | 31 | D3 | D2 | D1 + D3 | WEAK | 32.0 | **HIT** | CORRECT_EXCLUSION |
| 7 | 15 | D2 | D2 | D1 + D3 | WEAK | 35.7 | **MISS** | INCORRECT_EXCLUSION |
| 8 | 18 | D2 | D2 | D1 + D3 | WEAK | 24.1 | **MISS** | INCORRECT_EXCLUSION |
| 9 | 11 | D1 | D1 | D2 + D3 | WEAK | 18.3 | **MISS** | INCORRECT_EXCLUSION |
| 10 | 29 | D3 | D3 | D1 + D2 | WEAK | 37.0 | **MISS** | INCORRECT_EXCLUSION |
| 11 | 31 | D3 | D3 | D1 + D2 | WEAK | 12.4 | **MISS** | INCORRECT_EXCLUSION |
| 12 | 27 | D3 | D1 | D2 + D3 | WEAK | 27.9 | **HIT** | CORRECT_EXCLUSION |
| 13 | 29 | D3 | D1 | D2 + D3 | WEAK | 30.2 | **HIT** | CORRECT_EXCLUSION |

---

## 6. Informational Bankroll Simulations (Starting ₹4,000)

> [!CAUTION]
> These calculations are retrospective arithmetic simulations for informational audit purposes only. They do not constitute financial advice or guarantees of future performance.

### A. Two-Dozen Phase-3 Simulation
- **Fixed Staking**: ₹50 on Dozen A + ₹50 on Dozen B = **₹100 per prediction**.
- **Payout**: 2:1 standard dozen payout (HIT = +₹50 net profit, MISS = -₹100 net loss).
- **Starting Bankroll**: ₹4,000
- **Total Amount Staked**: ₹1,300 (13 predictions × ₹100)
- **Gross Winning Returns**: ₹750 (5 hits × ₹150 return)
- **Net P/L**: **-₹550**
- **Ending Bankroll**: **₹3,450**
- **Lowest Bankroll Reached**: **₹3,350** (after spin #11)
- **Highest Bankroll Reached**: ₹4,000
- **Maximum Drawdown**: **₹650** (16.25%)
- **Bankroll Insufficient**: **NO** (Bankroll never dropped below ₹3,350).

### B. Top-18 Simulation on the Same 13 Spins (V2 Phase-2 Reference)
- **Fixed Staking**: ₹20 on 18 numbers = **₹360 per prediction**.
- **Payout**: 35:1 straight-up payout (HIT = +₹360 net profit, MISS = -₹360 net loss).
- **Starting Bankroll**: ₹4,000
- **Predictions Evaluated**: 13 (4 HIT, 9 MISS | 30.77% hit rate)
- **Total Amount Staked**: ₹4,680 (13 × ₹360)
- **Net P/L**: **-₹1,800**
- **Ending Bankroll**: **₹2,200**
- **Lowest Bankroll Reached**: **₹1,840**
- **Highest Bankroll Reached**: ₹4,000
- **Maximum Drawdown**: **₹2,160** (54.00%)
- **Bankroll Insufficient**: **NO** (Lowest reached ₹1,840).

---

## 7. Conclusions & Research Recommendations

1. **Top-18 Consistency**: Across the 89 validation spins, V1 (53.93%) and V2 Phase-1 (51.69%) performed above the 48.65% raw baseline, whereas V2 Phase-2 (48.31%) aligned exactly with the raw baseline.
2. **Two-Dozen Phase-3**: With only 13 spins logged, the engine is in a `VERY EARLY` state. The observed hit rate of 38.46% reflects a cold streak on D2 exclusions where D2 repeated frequently.
3. **Infrastructure Integrity**: The Undo operation caused duplicate spinIndex values in the older V1/V2 and Phase-2 validation runs. Phase-3 preserved unique indices internally, but Record #1 exhibits an Undo replacement artifact.
4. **Research Rule**: Maintain complete configuration freeze. No parameters or thresholds may be modified based on these 13 spins.
