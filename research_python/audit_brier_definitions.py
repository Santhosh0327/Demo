import json
import pandas as pd
import numpy as np

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    tables = json.load(f)['origin5174']['tables']

evals_df = pd.DataFrame(tables['colorP3Evaluations'])
cycles_df = pd.DataFrame(tables['colorP3PredictionCycles'])

# Merge evals and cycles to get true pRed and pBlack from cycle phase3Output
cycles_clean = cycles_df[['id', 'createdAt', 'phase3Output']].copy()
merged = pd.merge(evals_df, cycles_clean, left_on='predictionCycleId', right_on='id', suffixes=('', '_cycle'))
merged = merged.sort_values('settledAt').reset_index(drop=True)

# Extract cycle true pRed, pBlack, and confidence
p_red_list = []
p_black_list = []
conf_list = []

for _, r in merged.iterrows():
    p3out = r['phase3Output']
    if isinstance(p3out, dict):
        p_red = p3out.get('pRed', 0.5)
        p_black = p3out.get('pBlack', 0.5)
        conf = p3out.get('estimatedProbability', 0.5)
    else:
        # Fallback to evaluation record
        pred = r['phase3Prediction']
        prob = r['phase3Probability']
        if pred == 'RED':
            p_red = prob
            p_black = 1.0 - prob
            conf = prob
        elif pred == 'BLACK':
            p_red = 1.0 - prob
            p_black = prob
            conf = prob
        else:
            p_red = 0.5
            p_black = 0.5
            conf = 0.5
    p_red_list.append(p_red)
    p_black_list.append(p_black)
    conf_list.append(conf)

merged['true_pRed'] = p_red_list
merged['true_pBlack'] = p_black_list
merged['true_conf'] = conf_list

print(f"Merged records: {len(merged)}")
print(f"Sample true_pRed: {merged['true_pRed'].head().tolist()}")
print(f"Sample true_pBlack: {merged['true_pBlack'].head().tolist()}")
print(f"Sample phase3Prediction: {merged['phase3Prediction'].head().tolist()}")
print(f"Sample phase3Probability: {merged['phase3Probability'].head().tolist()}")

# Check all actionable records
actionable = merged[merged['phase3Prediction'].isin(['RED', 'BLACK'])].copy()
print(f"\nActionable count: {len(actionable)}")

# 1. Confidence Calibration (Decision-Level Brier Score):
# Brier Score = mean((confidence - is_hit)^2)
y_hit = (actionable['phase3Result'] == 'HIT').astype(int).values
conf_vals = actionable['phase3Probability'].values

bs_confidence = np.mean((conf_vals - y_hit)**2)
print(f"1. Confidence Brier Score (evaluated on issued predictions): {bs_confidence:.4f}")

# 2. Binary P(RED) Brier Score (conditional on non-zero outcomes):
actionable_nonzero = actionable[actionable['actualColor'].isin(['RED', 'BLACK'])].copy()
y_red_act = (actionable_nonzero['actualColor'] == 'RED').astype(int).values
p_red_act = actionable_nonzero['true_pRed'].values

bs_binary_red_actionable = np.mean((p_red_act - y_red_act)**2)
print(f"2. Binary P(RED) Brier Score on Actionable Non-Zero spins (N={len(actionable_nonzero)}): {bs_binary_red_actionable:.4f}")

# 3. Binary P(RED) Brier Score across ALL 1,514 non-zero spins:
all_nonzero = merged[merged['actualColor'].isin(['RED', 'BLACK'])].copy()
y_red_all = (all_nonzero['actualColor'] == 'RED').astype(int).values
p_red_all = all_nonzero['true_pRed'].values

bs_binary_red_all = np.mean((p_red_all - y_red_all)**2)
print(f"3. Binary P(RED) Brier Score across ALL non-zero spins (N={len(all_nonzero)}): {bs_binary_red_all:.4f}")

# 4. Three-Class Brier Score across ALL 1,555 spins:
# Classes: RED, BLACK, ZERO
# P = [pRed, pBlack, 0.0] or normalized with zero prior
y_r = (merged['actualColor'] == 'RED').astype(int).values
y_b = (merged['actualColor'] == 'BLACK').astype(int).values
y_z = (merged['actualColor'].isin(['ZERO', 'GREEN'])).astype(int).values

p_r = merged['true_pRed'].values
p_b = merged['true_pBlack'].values
p_z = np.zeros(len(merged))

bs_3class_unnormalized = np.mean((p_r - y_r)**2 + (p_b - y_b)**2 + (p_z - y_z)**2)
print(f"4. Three-Class Multi-Category Brier Score across ALL 1,555 spins (implicit pZero=0): {bs_3class_unnormalized:.4f}")

# Fair roulette baseline for 3-class:
p_r_fair = 18.0 / 37.0
p_b_fair = 18.0 / 37.0
p_z_fair = 1.0 / 37.0
bs_3class_fair = np.mean((p_r_fair - y_r)**2 + (p_b_fair - y_b)**2 + (p_z_fair - y_z)**2)
print(f"   Three-Class Fair Wheel Brier Score Baseline: {bs_3class_fair:.4f}")
