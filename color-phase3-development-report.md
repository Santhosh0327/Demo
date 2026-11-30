# Color Phase-3 Research Engine — Final Development Report

> [!IMPORTANT]
> **SCIENTIFIC & EPISTEMOLOGICAL BOUNDARY:**
> The completed Phase-2 experiment (Spins #1–#200, $N=200$ trusted rounds) serves **strictly as retrospective DEVELOPMENT / RESEARCH evidence** for the design and calibration of Phase-3.
> Under no circumstance do those 200 development rounds count as Phase-3 blind-validation results.
> Phase-3 Blind Validation starts clean from **Phase-3 Validation Spin #1** ($N=0$ opportunities, $0$ evaluations, $0$ hits, $0$ misses, $0$ no-signal).

---

## 1. Development Dataset Overview
- **Source:** Completed 200-spin Color Phase-2 Blind Validation Dataset (`val_color_p2_1792261221945_wt4vhb`, Spins #1–#200).
- **Pre-spin Historical Context:** 254 baseline spins across Hindi, Goa, Elite, Mega Fire Blaze, and Prestige roulette tables.
- **Total Development Sample Size:** $N = 200$ rounds evaluated via strictly expanding walk-forward chronology.
- **Empirical Color Outcome Distribution:** 93 RED (46.5%), 104 BLACK (52.0%), 3 ZERO (1.5%).

---

## 2. Confirmed Phase-2 Empirical Weaknesses Addressed
1. **Severe Model Redundancy:**
   - Multi-window voting ($w_{20}, w_{30}, w_{50}, w_{100}$) was treated as multiple independent votes despite pairwise correlations exceeding $r = 0.76 - 0.86$.
   - Phase-2 agreed with Phase-1 on 35/35 mutually issued predictions ($100\%$) and with Baseline50 on 55/59 mutual predictions ($93.2\%$), supplying almost zero independent directional information.
2. **Confidence Inversion & Score Margin Breakdown:**
   - Phase-2 WEAK confidence achieved $52.78\%$, MEDIUM achieved $43.48\%$, and STRONG achieved $0\%$ ($0/1$).
   - Score margin 8.0–11.9 achieved $59.38\%$, 12.0–17.9 achieved $37.04\%$, and 18.0+ achieved $0\%$. Raw additive scores failed completely as confidence proxies.
3. **Non-Contributing Theoretical Families:**
   - Motifs ($k=3$ to $k=6$) added no useful predictive signal.
   - Markov 1st-order transitions performed near $50\%$ and regime/streak families added noise without establishing independent value.
4. **Excessive Abstention Without Quality Premium:**
   - Phase-2 withheld predictions on $70\%$ of rounds, yet issued predictions performed at $48.33\%$ overall.

---

## 3. Feature Redundancy & Correlation Analysis

Using the 200-spin development sample, pairwise Pearson correlation coefficients were computed across all candidate windows and indicators:

| Horizon | $w_5$ | $w_{10}$ | $w_{15}$ | $w_{20}$ | $w_{30}$ | $w_{50}$ | $w_{75}$ | $w_{100}$ | Div ($w_{10}-w_{50}$) | Transition |
|---|---|---|---|---|---|---|---|---|---|---|
| **$w_5$** | 1.000 | 0.737 | 0.539 | 0.441 | 0.408 | 0.149 | 0.112 | 0.311 | 0.712 | -0.058 |
| **$w_{10}$** | 0.737 | 1.000 | 0.820 | 0.665 | 0.566 | 0.286 | 0.263 | 0.451 | 0.936 | 0.001 |
| **$w_{15}$** | 0.539 | 0.820 | 1.000 | 0.858 | 0.679 | 0.456 | 0.385 | 0.571 | 0.687 | 0.095 |
| **$w_{20}$** | 0.441 | 0.665 | 0.858 | 1.000 | 0.796 | 0.620 | 0.481 | 0.644 | 0.464 | 0.150 |
| **$w_{30}$** | 0.408 | 0.566 | 0.679 | 0.796 | 1.000 | 0.765 | 0.576 | 0.654 | 0.308 | 0.209 |
| **$w_{50}$** | 0.149 | 0.286 | 0.456 | 0.620 | 0.765 | 1.000 | 0.762 | 0.678 | -0.070 | 0.280 |
| **$w_{75}$** | 0.112 | 0.263 | 0.385 | 0.481 | 0.576 | 0.762 | 1.000 | 0.732 | -0.007 | 0.272 |
| **$w_{100}$** | 0.311 | 0.451 | 0.571 | 0.644 | 0.654 | 0.678 | 0.732 | 1.000 | 0.220 | 0.267 |

### Redundancy Grouping Decision:
Because correlation within clusters exceeds $0.75$, raw multi-window voting was abolished and collapsed into **5 Latent Evidence Groups**:
1. **`SHORT_MOMENTUM`**: Average of $(w_5 + w_{10}) / 2 - 0.5$ ($r=0.737$)
2. **`MEDIUM_HORIZON`**: Average of $(w_{20} + w_{30}) / 2 - 0.5$ ($r=0.796$)
3. **`LONG_BASELINE`**: Average of $(w_{50} + w_{75} + w_{100}) / 3 - 0.5$ ($r=0.762$)
4. **`HORIZON_DIVERGENCE`**: Short-vs-long spread $(w_{10} - w_{50})$
5. **`TRANSITION`**: Laplace-smoothed 1st-order Markov bias $(P(\text{Red} \mid \text{LastColor}) - 0.5)$

---

## 4. Regularized Calibration & Coefficients
To prevent overfitting on the $N=200$ development sample, a regularized logistic probability model with $L_2$ shrinkage ($\lambda = 0.05$) was fitted:

$$\text{logit}(z) = \beta_0 + \sum_{k=1}^5 w_k \cdot (10 \cdot x_k)$$

$$P(\text{RED}) = \frac{1}{1 + e^{-z}}, \quad P(\text{BLACK}) = 1 - P(\text{RED})$$

| Parameter | Fitted Value | Empirical Rationale |
|---|---|---|
| **Intercept ($\beta_0$)** | **$-0.111$** | Reflects slight negative empirical bias (93 Red vs 104 Black in dev sample) |
| **$w_{\text{shortMomentum}}$** | **$+0.093$** | Positive responsiveness to short-term runs without overreacting |
| **$w_{\text{mediumHorizon}}$** | **$-0.027$** | Negative stabilizer against medium-term noise |
| **$w_{\text{longBaseline}}$** | **$-0.076$** | Counteracts long-term memory inertia / regression-to-mean dampening |
| **$w_{\text{divergence}}$** | **$+0.068$** | Captures short-term departure from long-term baseline ($w_{10} - w_{50}$) |
| **$w_{\text{transition}}$** | **$-0.029$** | Conservative shrinkage on alternating vs repeating transitions |

---

## 5. Walk-Forward Development Performance (Pre-Freeze)
Across the $N=200$ development spins, evaluating strictly forward without future leakage:
- **Total Opportunities:** 200
- **Issued Predictions:** 89 (Coverage: **$44.50\%$**)
- **Abstained (NO_SIGNAL):** 111 (Abstention rate: **$55.50\%$**)
- **Hits:** 47 | **Misses:** 42
- **Conditional Accuracy:** **$52.81\%$**
- **Brier Score:** **$0.2518$**
- **Effective Evidence Agreement:** High/Moderate evidence tiers required $\ge 3$ agreeing latent groups and uncertainty $\le 0.30$.

> [!NOTE]
> Development accuracy ($52.81\%$) is descriptive model-fit evidence over historical data, NOT guaranteed future accuracy. Strict blind validation is required to test whether this edge generalizes out-of-sample.

---

## 6. Selected Frozen Phase-3 Architecture & Configuration
- **Engine Version:** `3.0.0-research-frozen`
- **Config Hash:** `color_p3_frozen_nuc7fq_2026`
- **Config Locked:** `true`
- **Candidate Definitions:**
  - **Competitor A:** Color Phase-1 Engine (`1.0.0-canonical`)
  - **Competitor B:** 50-Spin Majority Baseline (`1.0.0-majority50`)
  - **Competitor C:** Frozen Phase-2 Cross-Table Candidate (`2.0.0-candidate`, `color_p2_candidate_frozen_2026_10_17`)
  - **Competitor D:** Phase-3 Research Engine (`3.0.0-research-frozen`, `color_p3_frozen_nuc7fq_2026`)
- **Signal Gating Rules:**
  - `NO_SIGNAL`: Margin $< 0.04$, or effective independent evidence $< 2$, or uncertainty $> 0.40$, or history $< 50$.
  - `LOW_EVIDENCE`: Margin $\ge 0.04$, evidence $\ge 2$, uncertainty $\le 0.40$.
  - `MODERATE_EVIDENCE`: Margin $\ge 0.08$, evidence $\ge 3$, uncertainty $\le 0.30$.
  - `HIGH_EVIDENCE`: Margin $\ge 0.12$, evidence $\ge 4$, uncertainty $\le 0.22$.
- **Zero Handling:** Pocket 0 is strictly evaluated as `MISS` for all issued color predictions, and `NOT_EVALUATED` for `NO_SIGNAL`.

---

## 7. Pre-Spin Cycle #1 State (Frozen Before User Input)
- **Validation Run ID:** `val_color_p3_1792341250538_edcs1b`
- **Starting Pre-Spin History Length:** $458$ spins
- **History Hash:** `h_458_3702e8`
- **Target Validation Spin:** **#1**
- **Frozen Pre-Spin Predictions for Spin #1:**
  - **Phase-1:** `NO_SIGNAL`
  - **Baseline50:** `BLACK`
  - **Phase-2:** `NO_SIGNAL`
  - **Phase-3:** `NO_SIGNAL` (Uncertainty: $42.0\%$, Gated due to uncertainty threshold)
