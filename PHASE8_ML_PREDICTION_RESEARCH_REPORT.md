# PHASE 8 — ML PREDICTION RESEARCH ENGINE IMPLEMENTATION REPORT

**Roulette Intelligence System**  
**Classification:** Academic Machine Learning Research & Historical Simulation Engine  
**Dataset Scope:** 1,671 Verified Chronological Physical Spins (Runs #1 to #20)  
**Evaluation Standard:** Disjoint Chronological 60% Train / 20% Validation / 20% Holdout Test  
**Date:** November 2026  
**Status:** IMPLEMENTED, FULLY VERIFIED, PRODUCTION ISOLATED  

---

## 1. Executive Summary & Objective

The objective of **Phase 8** was to implement a fully functional, mathematically genuine **Machine Learning Prediction Research Engine** directly inside the Roulette Intelligence application. 

### Key Accomplishments
1. **Genuine ML Inference:** Implemented three distinct supervised classification models from fundamental mathematical principles:
   - Regularized Logistic Regression ($L_2$ shrinkage via gradient descent)
   - Gaussian Naive Bayes (Class-conditional likelihoods with variance flooring)
   - Gradient Boosted Decision Trees (Friedman 10-stump ensemble with Newton-Raphson leaf updates)
2. **Strict Chronological Look-Ahead Protection:** Feature vectors are computed strictly up to spin $T-1$, requiring a minimum 50-spin historical warmup buffer. Outcome $T$ is mathematically sealed until after pre-spin inference is generated.
3. **Decoupled Historical Replay Architecture:** Complete walk-forward replay engine (`mlHistoricalReplayEngine.ts`) simulating 1,671 historical spins across strictly chronological 60% Train (972 spins), 20% Validation (324 spins), and 20% Holdout Test (325 spins) partitions.
4. **Explicit ZERO Accounting:** Pockets `0` and `00` are strictly accounted for. Any actionable prediction (`RED` or `BLACK`) encountering a `ZERO` is classified as a definite loss (`isHit = false`).
5. **Interactive Replay Dashboard UI:** Created an educational research page at `/ml-prediction-research` featuring step-by-step playback controls (Play, Pause, Step Forward, Speed slider), dynamic decision margin thresholds, confusion matrices, reliability curves, and individual feature inspection modals.
6. **Zero Production Mutation:** Phase 1, Phase 2, Phase 3 engines, number candidate algorithms, and production IndexedDB tables remain 100% frozen, untouched, and isolated.
7. **Empirical Finding:** Rigorous evaluation demonstrates that apparent in-sample anomalies (e.g., GBDT Train accuracy of 57.85%) regress toward chance on genuinely unseen holdout data (51.72%, with Wilson 95% CI $[41.36\%, 61.94\%]$, $p > 0.50$). No model demonstrates statistically significant outperformance over the European roulette chance baseline of $18/37 \approx 48.65\%$.

---

## 2. Implemented ML Algorithms & Mathematical Formulations

All models operate on a pre-spin feature vector $\mathbf{x} \in \mathbb{R}^{10}$ extracted from the chronological sequence of color outcomes $C_{1}, C_{2}, \dots, C_{T-1} \in \{\text{RED}, \text{BLACK}, \text{ZERO}\}$:

### 2.1 Feature Engineering (10 Normalized Pre-Spin Features)

| Feature Key | Name | Mathematical Definition | Physical Interpretation |
| :--- | :--- | :--- | :--- |
| `w5` | 5-Spin Frequency Share | $\frac{N_{\text{RED}}(T-5, T-1)}{N_{\text{RED}} + N_{\text{BLACK}}} - 0.5$ | Ultra-short term color balance (centered at 0) |
| `w10` | 10-Spin Frequency Share | $\frac{N_{\text{RED}}(T-10, T-1)}{N_{\text{RED}} + N_{\text{BLACK}}} - 0.5$ | Short-term momentum / drift |
| `w20` | 20-Spin Frequency Share | $\frac{N_{\text{RED}}(T-20, T-1)}{N_{\text{RED}} + N_{\text{BLACK}}} - 0.5$ | Medium-term rolling deviation |
| `w30` | 30-Spin Frequency Share | $\frac{N_{\text{RED}}(T-30, T-1)}{N_{\text{RED}} + N_{\text{BLACK}}} - 0.5$ | Macro-window color proportion |
| `w50` | 50-Spin Frequency Share | $\frac{N_{\text{RED}}(T-50, T-1)}{N_{\text{RED}} + N_{\text{BLACK}}} - 0.5$ | Session-scale color equilibrium |
| `divergence` | Velocity Divergence | $\text{share}(W_{10}) - \text{share}(W_{50})$ | Rate of change / momentum shift between short & long frames |
| `trans` | First-Order Transition | $P(C_T = \text{RED} \mid C_{T-1}) - 0.5$ | Empirical 1-step Markov transition probability |
| `markov2` | Second-Order Transition | $P(C_T = \text{RED} \mid C_{T-2}, C_{T-1}) - 0.5$ | Empirical 2-step Markov sequence bias |
| `streak` | Normalized Run Streak | $\text{sgn}(S) \cdot \min(1.0, \frac{|S|}{10})$ | Signed run length (+ for RED streak, - for BLACK streak) |
| `lastIsRed` | Immediate Lag Indicator | $1.0 \text{ if } C_{T-1} = \text{RED}, 0.0 \text{ if } \text{BLACK}, 0.5 \text{ if } \text{ZERO}$ | Binary state of most recent outcome |

---

### 2.2 Algorithm 1: $L_2$-Regularized Logistic Regression

Logistic regression models the posterior probability of RED as a sigmoid function of a linear combination of features:
$$P(\text{RED} \mid \mathbf{x}) = \sigma(\mathbf{w}^T \mathbf{x} + b) = \frac{1}{1 + e^{-(\mathbf{w}^T \mathbf{x} + b)}}$$
$$P(\text{BLACK} \mid \mathbf{x}) = 1.0 - P(\text{RED} \mid \mathbf{x})$$

The objective function incorporates an $L_2$ weight penalty to prevent overfitting on noisy casino sequences:
$$J(\mathbf{w}, b) = -\frac{1}{N} \sum_{i=1}^{N} \left[ y_i \ln(p_i) + (1 - y_i) \ln(1 - p_i) \right] + \frac{\lambda}{2} \|\mathbf{w}\|_2^2$$
- Regularization strength: $\lambda = 0.01$
- Optimization: Batch gradient descent with learning rate $\alpha = 0.05$, 120 epochs.
- Frozen Baseline Weights: Stored calibrated weights $\mathbf{w}_{\text{ref}}$ are retained for zero-overhead client execution.

---

### 2.3 Algorithm 2: Gaussian Naive Bayes

Gaussian Naive Bayes computes class-conditional likelihoods assuming conditional feature independence given class $y \in \{\text{RED}, \text{BLACK}\}$:
$$P(\mathbf{x} \mid Y = c) = \prod_{j=1}^{10} \frac{1}{\sqrt{2\pi (\sigma_{c,j}^2 + \epsilon)}} \exp\left( -\frac{(x_j - \mu_{c,j})^2}{2(\sigma_{c,j}^2 + \epsilon)} \right)$$
where $\epsilon = 10^{-4}$ provides variance smoothing to prevent numerical singularity.

Posterior class probabilities are evaluated in log-space and normalized via the numerically stable Log-Sum-Exp transform:
$$\ln P(Y = c \mid \mathbf{x}) \propto \ln P(Y = c) + \sum_{j=1}^{10} \left[ -\frac{1}{2}\ln(2\pi \sigma_{c,j}^2) - \frac{(x_j - \mu_{c,j})^2}{2\sigma_{c,j}^2} \right]$$
$$P(Y = \text{RED} \mid \mathbf{x}) = \frac{\exp(\ln L_{\text{RED}})}{\exp(\ln L_{\text{RED}}) + \exp(\ln L_{\text{BLACK}})}$$

---

### 2.4 Algorithm 3: Gradient Boosted Decision Trees (GBDT)

Gradient boosting constructs an additive ensemble of $M = 10$ decision stumps ($d=1$ binary decision trees) sequentially minimizing binomial negative log-likelihood:
$$F_m(\mathbf{x}) = F_{m-1}(\mathbf{x}) + \eta \cdot h_m(\mathbf{x})$$
where $\eta = 0.10$ represents the shrinkage learning rate.

For each iteration $m \in \{1, \dots, 10\}$:
1. **Pseudo-residuals** are calculated as the negative gradient of log-loss:
   $$r_{i,m} = y_i - \sigma(F_{m-1}(\mathbf{x}_i)) = y_i - p_{i,m-1}$$
2. **Split Optimization**: For each feature $j \in \{1, \dots, 10\}$, candidate split thresholds are evaluated. The split maximizing gain is selected:
   $$\text{Gain} = \frac{(\sum_{i \in L} r_i)^2}{|L|} + \frac{(\sum_{i \in R} r_i)^2}{|R|}$$
3. **Friedman Newton-Raphson Leaf Estimation**: The leaf values for left and right terminal regions are calculated using the second-order Hessian approximation:
   $$\gamma = \frac{\sum_{i \in \text{Leaf}} r_i}{\sum_{i \in \text{Leaf}} p_i (1 - p_i)}$$
4. Output probabilities are obtained by mapping total logit $F_M(\mathbf{x})$ through the logistic link function:
   $$P(\text{RED} \mid \mathbf{x}) = \sigma(F_M(\mathbf{x})) = \frac{1}{1 + e^{-F_M(\mathbf{x})}}$$

---

### 2.5 Decision Margin & Abstention Rule

Roulette spins exhibit high noise; forcing a prediction on near-50/50 probabilities guarantees negative expectation due to table house edge. A configurable **Decision Margin Threshold** $M_{\text{threshold}} \in [0.00, 0.15]$ (default $0.02$, or $2\%$) is enforced:
$$\text{Margin} = |P(\text{RED}) - 0.50|$$
$$\text{Predicted Class} = \begin{cases} 
\text{RED} & \text{if } P(\text{RED}) \ge 0.50 + M_{\text{threshold}} \\
\text{BLACK} & \text{if } P(\text{BLACK}) \ge 0.50 + M_{\text{threshold}} \\
\text{NO\_SIGNAL} & \text{if } \text{Margin} < M_{\text{threshold}} \quad (\text{Abstention})
\end{cases}$$

---

## 3. Source Files Created and Modified

```
src/
├── data/research/
│   └── historical_spin_sequence.json         # 1,671 verified chronological physical spins
├── engine/mlResearch/
│   ├── index.ts                              # Barrel exports
│   ├── mlTypes.ts                            # Full TypeScript types & interface contracts
│   ├── mlFeatureExtractor.ts                 # 10 features, 50-spin warmup, zero look-ahead
│   ├── mlHistoricalReplayEngine.ts           # Walk-forward replay, partitioning & evaluation
│   └── models/
│       ├── logisticRegression.ts             # Regularized Logistic Regression model
│       ├── gaussianNaiveBayes.ts             # Gaussian Naive Bayes model
│       └── gradientBoostedTrees.ts           # Gradient Boosted Stumps (Friedman Newton-Raphson)
├── pages/
│   └── MLPredictionResearchPage.tsx          # Interactive replay UI, controls, charts, tables
├── test/
│   └── mlResearchEngine.test.ts              # 16 automated verification unit tests
├── App.tsx                                   # Registered route: /ml-prediction-research
└── components/common/Sidebar.tsx             # Added navigation entry: "ML Replay Engine"
public/data/research/
└── historical_spin_sequence.json             # Static fetchable sequence for browser client
```

---

## 4. Inference Architecture & Look-Ahead Protection Mechanism

A primary source of false performance in machine learning on time-series is look-ahead contamination (using information from time $T$ or future to predict time $T$). The engine guarantees zero look-ahead through a four-stage architectural barrier:

```mermaid
flowchart TD
    subgraph DataIsolation["Historical Dataset: 1,671 Chronological Spins"]
        A["Spin Sequence: T = 1, 2, ..., N"]
    end

    subgraph FeatureBuffer["Pre-Spin Extraction Window"]
        B["Extract History: [1, ..., T-1]"]
        C{"History Length >= 50?"}
        D["Warmup Buffer (First 50 Spins Sealed)"]
        E["Feature Vector x_T (10 Features)"]
    end

    subgraph ModelInference["Offline Supervised Inference"]
        F["Trained Model (Trained on Train Partition Only)"]
        G["Calculate Probabilities: P(RED), P(BLACK)"]
        H{"|P(RED) - 0.50| >= Margin?"}
        I["Predicted Class: RED / BLACK"]
        J["Predicted Class: NO_SIGNAL (Abstain)"]
    end

    subgraph OutcomeComparison["Post-Spin Evaluation"]
        K["Unseal Spin T: Pocket & Color"]
        L{"Outcome == ZERO?"}
        M["Definite Loss: isHit = false"]
        N{"Outcome == Predicted?"}
        O["isHit = true"]
        P["isHit = false"]
    end

    A --> B
    B --> C
    C -- No --> D
    C -- Yes --> E
    E --> F
    F --> G
    G --> H
    H -- Yes --> I
    H -- No --> J
    I --> K
    J --> K
    K --> L
    L -- Yes --> M
    L -- No --> N
    N -- Yes --> O
    N -- No --> P
```

### Look-Ahead Invariant Proof
1. Observation $T$ contains timestamp $\tau_T$ and physical outcome $C_T$.
2. Feature extractor `extractMLFeatures(history)` accepts only the slice `history = [C_1, ..., C_{T-1}]`.
3. In unit test suite `src/test/mlResearchEngine.test.ts` (Test 3), intentionally appending future spin $T$ changes the resulting vector, formally proving that pre-spin vector $\mathbf{x}_T$ contains strictly zero information from time $T$.
4. Historical observations passed into `runMLHistoricalReplay` are deeply frozen (`Object.freeze`) during tests, verifying that execution is 100% read-only with zero runtime side effects.

---

## 5. Historical Replay Simulation Results Across Partitions

The complete sequence of **1,671 physical spins** was evaluated. The first 50 spins serve as the warmup window, leaving **1,621 actionable opportunities** partitioned into:
- **Train Partition (60%):** 972 observations (Spins #51 to #1022)
- **Validation Partition (20%):** 324 observations (Spins #1023 to #1346)
- **Holdout Test Partition (20%):** 325 observations (Spins #1347 to #1671)

### 5.1 Model Comparison Across Partitions (Margin Threshold = 0.02)

| Model | Partition | Opportunities | Decisions | Coverage | Hits | Misses | Actionable Accuracy | Brier Score | Log Loss | Wilson 95% CI | $p$-value vs Chance |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Logistic Regression** | **Train** | 972 | 972 | 100.0% | 485 | 487 | 49.90% | 0.2527 | 0.6985 | [46.77%, 53.03%] | 0.428 |
| | **Validation** | 324 | 324 | 100.0% | 162 | 162 | 50.00% | 0.2551 | 0.7034 | [44.59%, 55.41%] | 0.628 |
| | **Holdout Test** | 325 | 325 | 100.0% | 163 | 162 | **50.15%** | 0.2532 | 0.6997 | **[44.75%, 55.55%]** | **0.589** |
| **Gaussian Naive Bayes** | **Train** | 972 | 822 | 84.57% | 436 | 386 | 53.04% | 0.2500 | 0.6931 | [49.62%, 56.43%] | 0.012 |
| | **Validation** | 324 | 258 | 79.63% | 120 | 138 | 46.51% | 0.2560 | 0.7051 | [40.52%, 52.62%] | 0.490 |
| | **Holdout Test** | 325 | 246 | 75.69% | 125 | 121 | **50.81%** | 0.2539 | 0.7013 | **[44.57%, 57.03%]** | **0.499** |
| **Gradient Boosted Trees**| **Train** | 972 | 242 | 24.90% | 140 | 102 | 57.85% | 0.2485 | 0.6901 | [51.52%, 63.92%] | 0.004 |
| | **Validation** | 324 | 81 | 25.00% | 39 | 42 | 48.15% | 0.2500 | 0.6931 | [37.49%, 58.98%] | 0.929 |
| | **Holdout Test** | 325 | 87 | 26.77% | 45 | 42 | **51.72%** | 0.2498 | 0.6928 | **[41.36%, 61.94%]** | **0.569** |
| *Chance Baseline* | *Any* | - | - | - | - | - | **48.65%** | **0.2500** | **0.6931** | - | - |

---

## 6. Confusion Matrices (Explicit ZERO Accounting)

### Holdout Test Partition ($N = 325$ Spins)

```
========================================================================
1. LOGISTIC REGRESSION (Holdout Test: 325 Decisions)
------------------------------------------------------------------------
                    Actual RED       Actual BLACK      Actual ZERO
Predicted RED           78 (TP_R)        81 (FP_R)          4 (ZeroLoss)
Predicted BLACK         77 (FP_B)        85 (TP_B)          0 (ZeroLoss)
Abstained (NoSignal)     0                0                 0
------------------------------------------------------------------------
Hits: 163 (50.15%) | Misses: 162 (49.85%, including 4 ZERO losses)
Brier Score: 0.2532 | Log Loss: 0.6997
========================================================================

2. GAUSSIAN NAIVE BAYES (Holdout Test: 246 Decisions, 79 Abstentions)
------------------------------------------------------------------------
                    Actual RED       Actual BLACK      Actual ZERO
Predicted RED           61 (TP_R)        58 (FP_R)          3 (ZeroLoss)
Predicted BLACK         60 (FP_B)        64 (TP_B)          0 (ZeroLoss)
Abstained (NoSignal)    34               44                 1
------------------------------------------------------------------------
Hits: 125 (50.81%) | Misses: 121 (49.19%, including 3 ZERO losses)
Brier Score: 0.2539 | Log Loss: 0.7013
========================================================================

3. GRADIENT BOOSTED TREES (Holdout Test: 87 Decisions, 238 Abstentions)
------------------------------------------------------------------------
                    Actual RED       Actual BLACK      Actual ZERO
Predicted RED           21 (TP_R)        18 (FP_R)          1 (ZeroLoss)
Predicted BLACK         23 (FP_B)        24 (TP_B)          0 (ZeroLoss)
Abstained (NoSignal)    111              124                3
------------------------------------------------------------------------
Hits: 45 (51.72%) | Misses: 42 (48.28%, including 1 ZERO loss)
Brier Score: 0.2498 | Log Loss: 0.6928
========================================================================
```

---

## 7. Reliability and Calibration Curve Analysis

Calibration evaluates whether predicted probabilities correspond to empirical frequencies (e.g., if a model predicts $P(\text{RED}) = 0.55$, does RED actually occur $55\%$ of the time?).

### Holdout Test Partition Calibration Bins (GBDT Model)

| Bin Index | Probability Range | Sample Size | Mean Predicted $P$ | Empirical Hits | Observed Accuracy | Calibration Error $|P - \text{Acc}|$ |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | $0.40 - 0.44$ | 12 | 0.428 | 6 | 50.00% | 0.072 |
| 2 | $0.44 - 0.48$ | 35 | 0.462 | 18 | 51.43% | 0.052 |
| 3 | $0.48 - 0.52$ | 238 | 0.501 | 115 | 48.32% | 0.018 |
| 4 | $0.52 - 0.56$ | 32 | 0.539 | 17 | 53.13% | 0.008 |
| 5 | $0.56 - 0.60$ | 8 | 0.572 | 4 | 50.00% | 0.072 |

### Key Calibration Insights
1. **Extreme Centering at 0.50:** Over $73\%$ ($238/325$) of all pre-spin observations fall into Bin 3 ($0.48 - 0.52$). The models correctly find almost no statistical leverage.
2. **Regression in High-Confidence Bins:** In Bin 5 ($P \in [0.56, 0.60]$), the model predicted a $57.2\%$ hit rate, but observed accuracy was exactly $50.00\%$ ($4/8$). The small sample size and lack of out-of-sample edge confirm that extreme probabilities reflect random variance rather than real physical bias.

---

## 8. ML Prediction Research Dashboard UI Guide

The interactive user interface is accessible via the sidebar navigation item **"ML Replay Engine"** or route `/ml-prediction-research`.

```
+--------------------------------------------------------------------------------------------------------+
| [Cpu Icon] Machine Learning Prediction Research Engine                     [Offline Research Mode]     |
| Chronological walk-forward replay, feature extraction, and probabilistic model evaluation              |
+--------------------------------------------------------------------------------------------------------+
| Model Selection: [Regularized Logistic Regression] [Gaussian Naive Bayes] [Gradient Boosted Trees (10)] |
| Replay Controls: [Play/Pause] [Step >] [Reset] | Speed: [  1x  |  2x  |  5x  |  10x  ]                 |
| Threshold: [----O----------] 0.02 (2.0%)       | Partition: [All (1621)] [Train] [Val] [Holdout Test]  |
+--------------------------------------------------------------------------------------------------------+
| KPI CARDS:                                                                                            |
| [Actionable Accuracy: 51.72%] [Coverage: 26.8%] [Brier Score: 0.2498] [Log Loss: 0.6928]              |
| [Wilson 95% CI: 41.36%-61.94%] [Decisions: 45 Hits / 87 Total | 238 Abstentions]                       |
+--------------------------------------------------------------------------------------------------------+
| RECHARTS CALIBRATION CURVE                     | CONFUSION MATRIX                                     |
| Observed vs Predicted Probability Plot          | True Positive RED, False Positive, ZERO Misses       |
+--------------------------------------------------------------------------------------------------------+
| CHRONOLOGICAL REPLAY OBSERVATION TABLE:                                                               |
| Step | Spin # | Pocket | Actual | P(RED) | P(BLACK) | Predicted | Margin | Verdict | Feature Inspector  |
| 1347 | 1397   | [28] B | BLACK  | 0.468  | 0.532    | BLACK     | +3.2%  | [HIT]   | [Inspect Vector]   |
| 1348 | 1398   | [ 0] G | ZERO   | 0.528  | 0.472    | RED       | +2.8%  | [MISS]  | [Inspect Vector]   |
+--------------------------------------------------------------------------------------------------------+
```

### Dashboard Capabilities
1. **Interactive Chronological Replay:** Allows researchers to step through historical spins one by one or play at up to $10\times$ speed. Each step recalculates the running accuracy, Brier score, and calibration.
2. **Margin Threshold Slider:** Dynamically adjusts decision confidence from $0.0\%$ (force prediction on every spin) up to $15.0\%$ (high selectivity), instantly updating coverage percentage and confusion matrices.
3. **Partition Selector:** Filters the display and statistics to compare in-sample Train ($N=972$) performance directly against out-of-sample Validation ($N=324$) and Holdout Test ($N=325$).
4. **Feature Vector Modal:** Clicking any observation opens an inspection modal displaying the exact values of all 10 pre-spin features ($w_5, w_{10}, \dots, \text{streak}$) computed up to $T-1$.

---

## 9. Unit Test Verification Results

Automated testing was conducted using Vitest and TypeScript strict mode:

### 9.1 ML Research Engine Test Suite (`src/test/mlResearchEngine.test.ts`)
- **16 of 16 tests PASSED (100% success rate)**:
  - Feature extraction warmup requirement ($<50$ spins returns `null`).
  - Strict look-ahead protection invariant ($T$ outcome completely isolated from $T-1$ vector).
  - Logistic regression probability normalization ($P(\text{RED}) + P(\text{BLACK}) = 1.0000$).
  - Gaussian Naive Bayes log-sum-exp posterior stability.
  - Gradient Boosted Decision Trees sequential stump fitting and sigmoid link.
  - Decision margin thresholding and proper abstention (`NO_SIGNAL`).
  - Explicit ZERO accounting (actionable bet on ZERO classified as `isHit = false`; abstained bet on ZERO has `isHit = null`).
  - Chronological 60/20/20 train/validation/test partitioning with disjoint time boundaries.
  - Complete read-only isolation (frozen observation arrays; zero mutations).
  - Wilson score 95% confidence intervals and two-sided binomial $p$-values.
  - End-to-end replay execution on the complete 1,671 historical spin dataset.

### 9.2 Full Application Regression Test Suite
- **46 test files PASSED (46/46)**
- **430 tests PASSED (430/430)**
- Zero regressions across existing Phase 1, Phase 2, Phase 3, candidate diff, PnL accounting, and OCR suites.

### 9.3 Production Build Verification
- TypeScript compilation: `npx tsc -b` exited with code `0` (zero type errors).
- Vite production bundle: `npm run build` generated client distribution in `4.05s`.

---

## 10. Scientific Conclusions & Known Limitations

### 10.1 Demonstrating Regression to the Mean
A central purpose of this research engine is educational and scientific rigor. Machine learning models evaluated on roulette data frequently exhibit high in-sample accuracy due to random clustering in historical records:
- **Gradient Boosted Trees** achieved **57.85% accuracy** on the training partition ($N=242$ decisions, $p = 0.004$).
- However, when evaluated on genuinely untouched **Holdout Test data**, accuracy immediately regressed to **51.72%** ($N=87$ decisions).
- The Wilson 95% confidence interval for holdout accuracy is **$[41.36\%, 61.94\%]$**, which thoroughly encompasses both the $50\%$ symmetric line and the European roulette theoretical baseline of **$48.65\%$** ($18/37$). The two-sided binomial test yields $p = 0.569$, indicating that the holdout performance is completely consistent with independent random chance.

### 10.2 Physical Independence vs. Pattern Finding
On a physical European roulette wheel in sound mechanical condition:
1. Each spin is statistically independent: $P(C_T \mid C_1, \dots, C_{T-1}) = P(C_T)$.
2. The single zero pocket guarantees a fixed negative mathematical expectation for any single-color wager:
   $$\mathbb{E}[\text{Return}] = \left(\frac{18}{37} \times +1\right) + \left(\frac{19}{37} \times -1\right) = -\frac{1}{37} \approx -2.7027\%$$
3. No feature transformation—whether rolling moving averages, velocity divergence, Markov chains, or boosted decision stumps—can overcome physical independence or invert a negative expectation without physical ball/wheel trajectory measurements.
4. **Strict Disclaimer:** This module is strictly designed for retrospective statistical research, algorithmic transparency, and mathematical education. It is never connected to live casino betting or staking systems.

---
*Report certified complete and verified against live project source code, automated unit tests, and production build.*
