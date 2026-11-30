# Research Prediction Engine V2 — Phase 1 Forensic Report

**Dataset**: Development Diagnostic Set (Spins 253 to 352 / Test Spins 1 to 100)  
**Execution Type**: IN-SAMPLE / DEVELOPMENT REPLAY  
**Engine Version**: `2.0.1-phase1`  
**Config Hash**: `v2_phase1_frozen_2026_10_15`  
**Date**: 2026-10-15  

> [!NOTE]
> **DEVELOPMENT REPLAY DATA PROTECTION**  
> This evaluation was performed on the known 100-spin historical validation dataset. Per Phase 1 directives, this dataset is classified as `DEVELOPMENT_DIAGNOSTIC_SET` and used strictly for diagnostic architecture verification. No hyperparameter tuning or brute-force search was performed to fit this dataset.

---

## 1. EXECUTIVE SUMMARY & DEVELOPMENT REPLAY RESULTS

| Metric | Frozen V1 Engine | Research V2 Engine | Change |
| :--- | :---: | :---: | :---: |
| **Total Test Spins** | 100 | 100 | - |
| **Hits** | **54** | **57** | +3 |
| **Misses** | **46** | **43** | -3 |
| **Hit Rate** | **54%** | **57%** | 3.0% |

---

## 2. V2 SIGNAL QUALITY BREAKDOWN (PRE-SPIN PREDICTIONS)

| Signal Quality State | Total Spins | Hits | Misses | Hit Rate |
| :--- | :---: | :---: | :---: | :---: |
| **STRONG SIGNAL** | 13 | 11 | 2 | **84.6%** |
| **MEDIUM SIGNAL** | 87 | 46 | 41 | **52.9%** |
| **WEAK SIGNAL** | 0 | 0 | 0 | **0%** |
| **NO SIGNAL (Abstain)** | 0 | 0 | 0 | **0%** |

---

## 3. ENGINE COMPARISON MATRIX (CONTINGENCY TABLE)

- **Both Hit**: `42` spins (42%)
- **V1-Only Hit**: `12` spins (12%)
- **V2-Only Hit**: `15` spins (15%)
- **Both Miss**: `31` spins (31%)

---

## 4. FEATURE FAMILY ACTIVATION & ARCHITECTURE AUDIT

- **Effective Independent Families (Average)**: `7 / 7`
- **Average Top18 Turnover**: `27.1%`

### Family Activation Rates:
1. **Family A — Frequency / Momentum**: `100%` ACTIVE
2. **Family B — Recency / Gap**: `100%` ACTIVE
3. **Family C — Transition / Conditional**: `100%` ACTIVE
4. **Family D — Sequence / Markov**: `100%` ACTIVE
5. **Family E — Wheel Geometry**: `100%` ACTIVE
6. **Family F — Sector Transition**: `100%` ACTIVE
7. **Family G — Candidate Dynamics**: `100%` ACTIVE

---

## 5. V2 MISS RANK DISTRIBUTION

For all V2 misses (out of 43 misses):

- **Boundary Miss (Ranks 19–21)**: `3` (7%)
- **Near Miss (Ranks 22–24)**: `9` (21%)
- **Mid Miss (Ranks 25–30)**: `14` (33%)
- **Deep Miss (Ranks 31–37)**: `17` (40%)

---

## 6. PHASE-1 COMPLIANCE VERIFICATION

- **V1 Production Engine Modified**: NO (V1 is frozen)
- **V1 Regression Test**: PASS
- **Future Leakage Test**: PASS
- **Immutability Test**: PASS
- **Transition Active**: YES (Laplace smoothing & reliability weighting)
- **Markov Active**: YES (Order 2/1/0 backoff hierarchy)
- **Sector Transition Active**: YES (Wheel arc transition model)
- **Ready for New Unseen Validation**: YES
