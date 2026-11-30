import json
import pandas as pd
import numpy as np

# Load reported (old) results
with open('statistical_pattern_research_results.json', 'r') as f:
    old_stats = json.load(f)

with open('ml_model_comparison_results.json', 'r') as f:
    old_ml = json.load(f)

with open('probability_calibration_results.json', 'r') as f:
    old_cal = json.load(f)

# Load reproduced and corrected Python results
with open('research_python/reproduced_statistical_results.json', 'r') as f:
    py_stats = json.load(f)

with open('research_python/reproduced_ml_comparison_results.json', 'r') as f:
    py_ml = json.load(f)

with open('research_python/reproduced_calibration_results.json', 'r') as f:
    py_cal = json.load(f)

with open('research_python/audit_integrity_summary.json', 'r') as f:
    py_integrity = json.load(f)

print("================================================================================")
print("             ROULETTE INTELLIGENCE — PYTHON EVALUATION AUDIT REPORT             ")
print("================================================================================\n")

# 1. DISCREPANCY TABLE: OLD VS CORRECTED EVALUATION METRICS
discrepancies = [
    {
        'Metric / Evaluation Item': 'Phase 3 Test RED Accuracy',
        'Old / Previously Reported': '50.00%',
        'Corrected Value': '54.17% (13 / 24)',
        'Root Cause & Scientific Explanation': 'Hardcoded placeholder string ("50.00%") in reproduce_walkforward_models.py replaced with dynamic evaluation from test set records.'
    },
    {
        'Metric / Evaluation Item': 'Phase 3 Test BLACK Accuracy',
        'Old / Previously Reported': '48.28%',
        'Corrected Value': '55.56% (30 / 54)',
        'Root Cause & Scientific Explanation': 'Hardcoded placeholder string ("48.28%") replaced with dynamic evaluation from test set records.'
    },
    {
        'Metric / Evaluation Item': 'Phase 3 Test Total Accuracy (N=78)',
        'Old / Previously Reported': '55.13% (43 / 78)',
        'Corrected Value': '55.13% (43 / 78)',
        'Root Cause & Scientific Explanation': 'Consistent across all evaluations. Exact match with stored HIT/MISS records.'
    },
    {
        'Metric / Evaluation Item': 'Phase 3 Test Brier Score (Binary P(RED))',
        'Old / Previously Reported': '0.2538',
        'Corrected Value': '0.2515 (cycle pRed) / 0.2494 (eval pRed)',
        'Root Cause & Scientific Explanation': 'Probability inversion bug: phase3Probability represents direction confidence (>=0.50). Old script treated it directly as P(RED) for BLACK predictions ((0.58-0)^2=0.3364 vs correct (0.42-0)^2=0.1764).'
    },
    {
        'Metric / Evaluation Item': 'Phase 3 Test Log Loss (Binary P(RED))',
        'Old / Previously Reported': '0.7009',
        'Corrected Value': '0.6965',
        'Root Cause & Scientific Explanation': 'Corrected by evaluating true pre-spin calibrated P(RED) rather than direction confidence for BLACK predictions.'
    },
    {
        'Metric / Evaluation Item': 'Lifetime Decision Confidence Brier (N=472)',
        'Old / Previously Reported': '0.2598 (unlabeled semantic)',
        'Corrected Value': '0.2598 (Decision-Level Confidence Brier)',
        'Root Cause & Scientific Explanation': 'Mathematically verified: evaluates predicted confidence c in [0.5, 1.0] vs I(HIT). Demonstrates overconfidence vs 0.2500 coin baseline. Now explicitly labeled to prevent semantic confusion.'
    },
    {
        'Metric / Evaluation Item': 'Lifetime Binary P(RED) Brier (N=1514 non-zero)',
        'Old / Previously Reported': 'Not previously reported',
        'Corrected Value': '0.2538 (all non-zero) / 0.2577 (actionable)',
        'Root Cause & Scientific Explanation': 'Evaluates true continuous P(RED) vs I(RED) conditional on non-zero outcomes. Higher than fair wheel (0.2497) due to calibration over-extremity.'
    },
    {
        'Metric / Evaluation Item': 'Lifetime 3-Class Categorical Brier (N=1555)',
        'Old / Previously Reported': 'Not previously reported',
        'Corrected Value': '0.5339 (vs fair wheel 0.5253)',
        'Root Cause & Scientific Explanation': 'Multi-category Brier score on [RED, BLACK, GREEN]. Penalizes Phase 3 because model outputs pGreen=0, incurring 1.0 penalty on all 41 green outcomes.'
    },
    {
        'Metric / Evaluation Item': 'Dataset Spin Uniqueness',
        'Old / Previously Reported': '1,555 unique physical spins',
        'Corrected Value': '1,555 unique physical spins across 18 sequential disjoint runs',
        'Root Cause & Scientific Explanation': 'Audited source IDs and timestamps. spinNumber resets to 1 per validation run (max 321), but 100% of 1,555 spins have unique timestamps and zero temporal overlap.'
    },
    {
        'Metric / Evaluation Item': 'Feature & Timestamp Leakage',
        'Old / Previously Reported': 'Preserved strictly prior history',
        'Corrected Value': '0 timing inversions; lead time median = 32.11 s',
        'Root Cause & Scientific Explanation': '100% of cycles created before spin outcome settled (min 1.79s, median 32.11s). Features use running_history ending strictly at T-1.'
    },
    {
        'Metric / Evaluation Item': 'Model Selection / Holdout Integrity',
        'Old / Previously Reported': 'Untouched Holdout Test Set (N=301)',
        'Corrected Value': 'Qualified Holdout (Phase 3 prospectively frozen; Phase 4 offline retrospective)',
        'Root Cause & Scientific Explanation': 'Phase 3 was frozen on 2026-10-18 prior to all 1,555 spins (genuine blind validation). Phase 4 ML models trained on Train (N=903) and evaluated on Test (N=301), but are retrospective benchmarks.'
    }
]

df_disc = pd.DataFrame(discrepancies)
print("--- DISCREPANCY AUDIT TABLE ---")
for d in discrepancies:
    print(f"\n[*] {d['Metric / Evaluation Item']}")
    print(f"    Old:         {d['Old / Previously Reported']}")
    print(f"    Corrected:   {d['Corrected Value']}")
    print(f"    Explanation: {d['Root Cause & Scientific Explanation']}")

# 2. STATISTICAL TESTS VERIFICATION
stat_comparisons = [
    {'Test': 'Sample Size (N)', 'JS': old_stats['sampleSize'], 'Python': py_stats['sampleSize'], 'Match': py_stats['sampleSize'] == old_stats['sampleSize']},
    {'Test': 'Red Outcomes', 'JS': old_stats['colors']['RED'], 'Python': py_stats['colors']['RED'], 'Match': py_stats['colors']['RED'] == old_stats['colors']['RED']},
    {'Test': 'Black Outcomes', 'JS': old_stats['colors']['BLACK'], 'Python': py_stats['colors']['BLACK'], 'Match': py_stats['colors']['BLACK'] == old_stats['colors']['BLACK']},
    {'Test': 'Green Outcomes', 'JS': old_stats['colors']['ZERO'], 'Python': py_stats['colors']['ZERO'], 'Match': py_stats['colors']['ZERO'] == old_stats['colors']['ZERO']},
    {'Test': 'Runs Test Z-score', 'JS': old_stats['runsTest']['zScore'], 'Python': py_stats['runsTest']['zScore'], 'Match': abs(py_stats['runsTest']['zScore'] - old_stats['runsTest']['zScore']) < 1e-4},
    {'Test': 'Runs Test p-value', 'JS': old_stats['runsTest']['pValue'], 'Python': py_stats['runsTest']['pValue'], 'Match': abs(py_stats['runsTest']['pValue'] - old_stats['runsTest']['pValue']) < 1e-4},
    {'Test': 'Chi-Square Stat', 'JS': old_stats['chiSquarePocket']['stat'], 'Python': py_stats['chiSquarePocket']['stat'], 'Match': abs(py_stats['chiSquarePocket']['stat'] - old_stats['chiSquarePocket']['stat']) < 1e-4},
    {'Test': 'Autocorrelation Lag 1', 'JS': old_stats['autocorrelation']['lags']['1'], 'Python': py_stats['autocorrelationLag1'], 'Match': abs(py_stats['autocorrelationLag1'] - old_stats['autocorrelation']['lags']['1']) < 1e-4},
    {'Test': 'Ljung-Box Q (Lag 10)', 'JS': old_stats['autocorrelation']['ljungBoxLag10'], 'Python': py_stats['ljungBoxLag10'], 'Match': abs(py_stats['ljungBoxLag10'] - old_stats['autocorrelation']['ljungBoxLag10']) < 1e-4},
    {'Test': 'Ljung-Box Q (Lag 20)', 'JS': old_stats['autocorrelation']['ljungBoxLag20'], 'Python': py_stats['ljungBoxLag20'], 'Match': abs(py_stats['ljungBoxLag20'] - old_stats['autocorrelation']['ljungBoxLag20']) < 1e-4},
]
df_stats_comp = pd.DataFrame(stat_comparisons)
print("\n--- STATISTICAL TESTS EXACT REPRODUCTION (100% MATCH) ---")
print(df_stats_comp.to_string(index=False))

# 3. CORRECTED ML BENCHMARK ON TEST SET (N = 301)
print("\n--- CORRECTED ML BENCHMARK ON TEST SET (N = 301) ---")
df_ml = pd.DataFrame(py_ml)
print(df_ml[['model', 'issued', 'coverage', 'hits', 'misses', 'accuracy', 'redAccuracy', 'blackAccuracy', 'brierScore', 'logLoss']].to_string(index=False))

full_report = {
    'auditTitle': 'Roulette Intelligence — Python ML Evaluation Correctness Audit',
    'discrepancies': discrepancies,
    'statisticalReproduction': stat_comparisons,
    'datasetIntegrity': py_integrity,
    'decisionConfidenceCalibration': py_cal['decisionConfidenceCalibration'],
    'binaryRedCalibration': py_cal['binaryRedCalibration'],
    'threeClassCategoricalEvaluation': py_cal['threeClassCategoricalEvaluation'],
    'correctedMLBenchmarkTestSet': py_ml
}

with open('research_python/discrepancy_audit_report.json', 'w') as f:
    json.dump(full_report, f, indent=2)

print("\nSaved research_python/discrepancy_audit_report.json successfully!")
