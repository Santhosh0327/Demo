# ML Prediction Demo — Historical Data Integrity Audit Report

**Audit Type:** Read-Only Forensic Data Integrity & Telemetry Audit  
**Target Module:** ML Prediction Demo (`/ml-synthetic-demo`)  
**Storage Target:** LocalStorage (`roulette_ml_demo_eval_history`) & IndexedDB (`RouletteIntelligenceDB`)  
**Audit Timestamp:** 2026-11-27T01:50:00+05:30  
**Environment:** Origin `http://localhost:5175` | Chromium Engine  
**Constraint Adherence:** Read-only analysis. No prediction logic modified, no synthetic records fabricated, no live betting signals generated, no existing records altered.

---

## 1. Executive Summary & Core Verdict

The user requested an authoritative determination of whether the displayed **105 HITs and 106 MISSes** on the ML Prediction Demo belong to a single model or multiple models, alongside a complete verification of model attribution, session scoping, duplicate records, missing records, counter accuracy, and ground-truth spin alignment.

### Core Audit Verdict

> [!IMPORTANT]
> **The displayed 105 HITs and 106 MISSes belong to MULTIPLE MODELS (all four ML models combined), NOT a single model.**
> 
> The application maintains a single, flat evaluation ledger (`roulette_ml_demo_eval_history`) containing **211 total evaluation records**. During interactive testing across a ~2-hour session (17:46:15 to 19:43:24 UTC), the user toggled between all four models. Because the metrics counter in [`SyntheticMlPredictionDemo.tsx`](file:///C:/Users/RamaLinga%20Reddy/Demo/src/components/syntheticMl/SyntheticMlPredictionDemo.tsx#L97-L135) iterates through the entire ledger without model filtering, and lumps both `MISS` (95) and `ZERO_LOSS` (11) into misclassifications, the displayed metric is a **pooled multi-model aggregate**.

### Mathematical Breakdown by Model

$$\begin{aligned}
\text{Total Evaluated} &= 106\ (\text{GBDT}) + 73\ (\text{Naive Bayes}) + 18\ (\text{Logistic Reg}) + 14\ (\text{Ensemble}) = \mathbf{211} \\
\text{Total HITs} &= 52\ (\text{GBDT}) + 38\ (\text{Naive Bayes}) + 10\ (\text{Logistic Reg}) + 5\ (\text{Ensemble}) = \mathbf{105} \\
\text{Total Pure MISSes} &= 49\ (\text{GBDT}) + 30\ (\text{Naive Bayes}) + 7\ (\text{Logistic Reg}) + 9\ (\text{Ensemble}) = \mathbf{95} \\
\text{Total ZERO\_LOSS} &= 5\ (\text{GBDT}) + 5\ (\text{Naive Bayes}) + 1\ (\text{Logistic Reg}) + 0\ (\text{Ensemble}) = \mathbf{11} \\
\text{Displayed Misclassifications} &= 95\ (\text{Pure MISS}) + 11\ (\text{ZERO\_LOSS}) = \mathbf{106}
\end{aligned}$$

---

## 2. Comprehensive Model Attribution & Performance Breakdown

Below is the verified performance breakdown for each individual model extracted from the immutable evaluation records:

| Model Identifier / Name | Total Evaluations | HITs | Pure MISS | ZERO Losses | Non-Hit Total (Displayed Misses) | Decisive Accuracy (Red vs Black) | All-Spins Accuracy (Including Zero) | Mean Confidence | Target Spin Span |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Gradient Boosted Trees** | **106** | 52 | 49 | 5 | **54** | **51.49%** (52/101) | **49.06%** (52/106) | 51.5% | Spins #253–#477 |
| **Gaussian Naive Bayes** | **73** | 38 | 30 | 5 | **35** | **55.88%** (38/68) | **52.05%** (38/73) | 54.0% | Spins #295–#474 |
| **Logistic Regression (L2)** | **18** | 10 | 7 | 1 | **8** | **58.82%** (10/17) | **55.56%** (10/18) | 51.4% | Spins #272–#470 |
| **ML Pattern Ensemble** | **14** | 5 | 9 | 0 | **9** | **35.71%** (5/14) | **35.71%** (5/14) | 52.3% | Spins #310–#473 |
| **POOLED LEDGER (Displayed UI)** | **211** | **105** | **95** | **11** | **106** | **52.50%** (105/200) | **49.76%** (105/211) | **52.40%** | **Spins #253–#477** |

```mermaid
pie title Evaluation Ledger Share by Model (Total 211)
    "Gradient Boosted Trees (106 evals)" : 106
    "Gaussian Naive Bayes (73 evals)" : 73
    "Logistic Regression (L2) (18 evals)" : 18
    "ML Pattern Ensemble (14 evals)" : 14
```

---

## 3. UI Counter Accuracy & Aggregation Mechanism Audit

### 3.1 Display Logic in `SyntheticMlPredictionDemo.tsx`

Inspection of lines 97–134 in [`SyntheticMlPredictionDemo.tsx`](file:///C:/Users/RamaLinga%20Reddy/Demo/src/components/syntheticMl/SyntheticMlPredictionDemo.tsx#L97-L135) reveals the exact mechanism responsible for the 105 HIT / 106 MISS counter:

```typescript
// Lines 106-120:
const chronological = [...evaluationHistory].reverse();

for (const rec of chronological) {
  if (rec.verdict === 'HIT') {
    hits++;
    currentHitStreak++;
    currentMissStreak = 0;
    if (currentHitStreak > maxHitStreak) maxHitStreak = currentHitStreak;
  } else {
    // Both 'MISS' and 'ZERO_LOSS' fall into this branch!
    misses++;
    currentMissStreak++;
    currentHitStreak = 0;
    if (currentMissStreak > maxMissStreak) maxMissStreak = currentMissStreak;
  }
}
const total = hits + misses;
const accuracy = total > 0 ? (hits / total) * 100 : 0;
```

### 3.2 Findings on Counter Accuracy

1. **No Active Model Scoping:** The `metrics` hook does not filter by `activeModel`. Switching tabs between Logistic Regression, Naive Bayes, GBDT, or Ensemble alters the prediction engine for *future* spins, but does not isolate the historical counter to the selected tab.
2. **Binary Lumping of Zero:** The ternary verdict (`'HIT' | 'MISS' | 'ZERO_LOSS'`) evaluates green zeroes as `ZERO_LOSS`. However, the display counter treats all non-HIT outcomes as misclassifications (`misses++`). As a result, the 11 zero occurrences are grouped with the 95 color mispredictions to produce the **106** count.
3. **Mathematical Accuracy:**
   - Displayed Hits: $105$ (Exact)
   - Displayed Misclassifications: $95 + 11 = 106$ (Exact under current logic)
   - Displayed Total: $105 + 106 = 211$ (Exact)
   - Displayed Accuracy: $\frac{105}{211} = 49.763\% \approx \mathbf{49.8\%}$ (Exact)

---

## 4. Verification of Identifiers & Schema

### 4.1 Model Identifiers
- **Presence:** Every single record ($211 / 211$, $100\%$) possesses an explicit `modelName` field.
- **Missing Model Attribution:** **0 records** have missing or undefined model attribution.
- **Machine-Readable Slug Defect:** The schema stores only human-readable labels (`'Gradient Boosted Trees'`, `'Gaussian Naive Bayes'`, `'Logistic Regression (L2)'`, `'ML Pattern Ensemble'`). It omits machine-readable slugs (`modelId: 'gradient_boosted_trees'`).

### 4.2 Session Identifiers
- **Presence:** In `EvaluatedPredictionRecord`, the field `sessionId` is **100% absent** ($0 / 211$ records).
- **Storage Scoping Defect:** The local storage key is hardcoded as `roulette_ml_demo_eval_history` rather than being partitioned by session ID (e.g. `roulette_ml_demo_eval_history_${activeSessionId}`).
- **IndexedDB Ground Truth:** The active IndexedDB database contains exactly 1 session:
  - Session ID: `session_default`
  - Name: `"Main Session"`
  - Total Spins in Session: **491 spins**
  All evaluations occurred on this session, but multi-session isolation is currently unsupported by the data schema.

---

## 5. Duplicate Records & Sequence Continuity Audit

### 5.1 ID and Evaluation Number Integrity
- **Evaluation IDs (`id`):** Formatted as `eval_${timestamp}_${random}`. All **211 IDs are strictly unique**. Zero duplicates.
- **Evaluation Sequence (`evalNumber`):** Strictly continuous integers from **1 to 211**. Zero missing numbers, zero duplicates.

### 5.2 Duplicate Target Spin Evaluations

Analysis of `targetSpinNumber` across all 211 records identified **exactly 2 spins that were evaluated twice**:

| Target Spin # | Eval # | Timestamp (UTC) | Active Model | Predicted | Actual Pocket & Color | Verdict | Cause |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **#448** | **#181** | `19:25:31.563` | Gaussian Naive Bayes | RED | Pocket 12 (red) | HIT | Initial test evaluation |
| **#448** | **#183** | `19:25:58.752` | Gradient Boosted Trees | RED | Pocket 25 (red) | HIT | Re-evaluated after model switch & spin correction |
| **#449** | **#182** | `19:25:47.012` | Gaussian Naive Bayes | RED | Pocket 12 (red) | HIT | Initial test evaluation |
| **#449** | **#184** | `19:26:34.728` | Gradient Boosted Trees | BLACK | Pocket 27 (red) | MISS | Re-evaluated after model switch & spin correction |

### 5.3 Sequence Gap & Coverage Analysis
- **Target Spin Range:** Spin **#253** to Spin **#477** (total span of 225 roulette spins).
- **Distinct Evaluated Spins:** **209 unique spins**.
- **Skipped / Un-Evaluated Spins (Gaps):** Exactly **16 spins** in this span were recorded in the session without an ML Demo prediction being generated:
  - **Spins #257 through #271 (15 spins):** A batch of 15 spins entered via Enter Results between Block 1 (GBDT) and Block 2 (Logistic Regression) where the demo was inactive.
  - **Spin #457 (1 spin):** Single spin entered without generating a prediction.
  - **Spins #1–#252:** Historical baseline entered prior to the start of this ML Demo session.
  - **Spins #478–#491:** Recent spins entered after evaluation #211.

---

## 6. Historical Outcome Alignment with IndexedDB Ground Truth

Every evaluation record was cross-referenced against the ground-truth roulette spin stored in IndexedDB (`RouletteIntelligenceDB.spins`) at `targetSpinNumber`:

```mermaid
flowchart TD
    Ledger[211 Evaluation Records in localStorage] --> MatchCheck{Compare targetSpinNumber & actualPocket with IndexedDB}
    MatchCheck -->|208 Evaluations 98.58%| ExactMatch[Exact Match with Ground-Truth Spin]
    MatchCheck -->|3 Evaluations 1.42%| SpinCorrection[Evals #180, #181, #182: Spin Entry Corrections at 19:25 UTC]
```

### 6.1 Outcome Alignment Findings
1. **Exact Ground-Truth Matches:** **208 out of 211 records (98.58%)** match the ground-truth spin pocket and color in IndexedDB at that exact chronological index.
2. **Interactive Entry Corrections (3 Records):**
   - **Eval #180:** Recorded pocket `2` (actual in IndexedDB at index 447 is `12`).
   - **Eval #181:** Recorded pocket `12` (actual in IndexedDB at index 448 is `25`).
   - **Eval #182:** Recorded pocket `12` (actual in IndexedDB at index 449 is `27`).
   - *Investigation:* Timestamps confirm that around 19:25:30 UTC, the user entered pockets `2, 12, 12`, and subsequently performed an undo/correction on the Enter Results page to `12, 25, 27`. Evals #183 and #184 subsequently evaluated spins 448 and 449 with `25` and `27`, matching the finalized IndexedDB database.
3. **Internal Verdict Integrity:** **100.0% mathematically consistent**:
   - `predictedColor === actualColor` $\rightarrow$ always `HIT` ($105 / 105$).
   - `predictedColor !== actualColor` (non-green) $\rightarrow$ always `MISS` ($95 / 95$).
   - `actualColor === 'green'` $\rightarrow$ always `ZERO_LOSS` ($11 / 11$).
   - Zero verdict contradictions across the entire ledger.

---

## 7. Chronological Model Transition Timeline

The 211 evaluations formed **102 distinct model usage blocks**, demonstrating that the user actively switched between models throughout the session:

- **Evals #1–#4 (Spins #253–#256):** Initial testing on **Gradient Boosted Trees** (3 HIT, 1 MISS).
- **Evals #5–#6 (Spins #272–#273):** Switched to **Logistic Regression (L2)** (2 HIT, 0 MISS).
- **Evals #7–#27 (Spins #274–#294):** Extended testing on **Gradient Boosted Trees** (8 HIT, 12 MISS, 1 ZERO).
- **Evals #28–#101 (Spins #295–#368):** Rapid alternating comparisons between **Gaussian Naive Bayes** and **Gradient Boosted Trees**.
- **Evals #102–#179 (Spins #369–#446):** Introductions of **ML Pattern Ensemble** and further **Logistic Regression** trials.
- **Evals #180–#211 (Spins #447–#477):** Final comparative phase across all 4 models, concluding with a 3-spin HIT streak on **Gradient Boosted Trees** (Spins #475, #476, #477).

---

## 8. Streak & Confidence Statistics

### 8.1 Longest Streaks

| Scope | Longest Consecutive HIT Streak | Longest Consecutive MISS Streak | Current Streak at Eval #211 |
| :--- | :---: | :---: | :---: |
| **Pooled Ledger (All Models Combined)** | **6 HITs** (Evals #116–#121) | **7 MISSes** (Evals #164–#170) | **3 HITs** (Evals #209–#211) |
| **Gradient Boosted Trees** | **4 HITs** | **6 MISSes** | **3 HITs** |
| **Gaussian Naive Bayes** | **5 HITs** | **4 MISSes** | 0 (Last was HIT) |
| **Logistic Regression (L2)** | **5 HITs** | **5 MISSes** | 0 (Last was HIT) |
| **ML Pattern Ensemble** | **3 HITs** | **4 MISSes** | 0 (Last was MISS) |

### 8.2 Confidence Calibration & Probability Conservation
- **Minimum Confidence:** $50.0\%$
- **Maximum Confidence:** $60.8\%$
- **Mean Confidence:** $52.40\%$
- **Probability Conservation ($p(\text{Red}) + p(\text{Black}) = 1.000$):** **0 violations** across all 211 records.

---

## 9. Data Integrity Deficiencies & Recommendations

1. **Implement Model Filtering on Summary Counters:**
   - *Deficiency:* The header counters ("Correct Inferences: 105", "Misclassifications: 106") display pooled cross-model metrics regardless of which model tab is selected.
   - *Recommendation:* Provide a toggle between "Active Model Metrics" (showing stats for the currently selected model) and "All Models Combined".
2. **Explicitly Display ZERO Losses:**
   - *Deficiency:* Grouping 11 zero losses into "Misclassifications" obscures the distinction between an incorrect color pick ($P(\text{Red}) \text{ vs } P(\text{Black})$) and the table zero house-edge penalty.
   - *Recommendation:* Display counters as: `Hits: 105 | Misses: 95 | Zero Losses: 11`.
3. **Add `sessionId` to `EvaluatedPredictionRecord`:**
   - *Deficiency:* Records lack `sessionId`, and storage is saved under a single global key.
   - *Recommendation:* Include `sessionId: activeSessionId` in each record and key storage by session (`roulette_ml_demo_eval_history_${activeSessionId}`).
4. **Persist Machine-Readable `modelId`:**
   - *Deficiency:* Storing display names prevents programmatic filtering if model display labels change.
   - *Recommendation:* Store `modelId: 'logistic_regression' | 'gaussian_naive_bayes' | 'gradient_boosted_trees' | 'ensemble'` alongside `modelName`.
