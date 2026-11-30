import json
import numpy as np
import pandas as pd

# Load extracted evaluations and cycles
with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

evals = raw['origin5174']['tables']['colorP3Evaluations']
cycles = raw['origin5174']['tables']['colorP3PredictionCycles']
cycles_map = {c['id']: c for c in cycles}

df = pd.DataFrame(evals).sort_values('settledAt').reset_index(drop=True)
N = len(df)
print(f"Loaded {N} total settled Phase 3 evaluations.")

# Add cycle true continuous pRed and pBlack
cycle_p_reds = []
cycle_p_blacks = []
for _, row in df.iterrows():
    cid = row.get('predictionCycleId')
    cycle_obj = cycles_map.get(cid, {})
    p3out = cycle_obj.get('phase3Output', {})
    if isinstance(p3out, dict) and 'pRed' in p3out:
        p_r = p3out['pRed']
        p_b = p3out.get('pBlack', 1.0 - p_r)
    else:
        pred = row.get('phase3Prediction')
        prob = row.get('phase3Probability', 0.5)
        if pred == 'RED':
            p_r = prob
            p_b = 1.0 - prob
        elif pred == 'BLACK':
            p_r = 1.0 - prob
            p_b = prob
        else:
            p_r = 0.5
            p_b = 0.5
    cycle_p_reds.append(p_r)
    cycle_p_blacks.append(p_b)

df['cycle_pRed'] = cycle_p_reds
df['cycle_pBlack'] = cycle_p_blacks

# ==============================================================================
# 1. DECISION-LEVEL CONFIDENCE CALIBRATION (Actionable Predictions, N=472)
# ==============================================================================
# phase3Probability represents confidence in the favored direction c_i in [0.50, 1.00]
# Target is is_hit in {0, 1}. GREEN outcomes are accounted for as MISS (is_hit = 0).
actionable = df[df['phase3Prediction'].isin(['RED', 'BLACK'])].copy()
N_act = len(actionable)
hits = int((actionable['phase3Result'] == 'HIT').sum())
misses = int((actionable['phase3Result'] == 'MISS').sum())
green_misses = int(((actionable['phase3Result'] == 'MISS') & (actionable['actualColor'].isin(['ZERO', 'GREEN']))).sum())
acc = hits / N_act

print(f"\n1. Decision-Level Confidence Calibration:")
print(f"   Total Actionable: {N_act}")
print(f"   Hits: {hits}, Misses: {misses} (including {green_misses} green losses)")
print(f"   Overall Accuracy: {acc*100:.2f}%")

bins = [
    (0.50, 0.54, '50% - 54%'),
    (0.54, 0.58, '54% - 58%'),
    (0.58, 0.62, '58% - 62%'),
    (0.62, 0.66, '62% - 66%'),
    (0.66, 0.70, '66% - 70%'),
    (0.70, 1.00, '70%+'),
]

cal_rows = []
for low, high, label in bins:
    if high == 1.00:
        sub = actionable[(actionable['phase3Probability'] >= low) & (actionable['phase3Probability'] <= high)]
    else:
        sub = actionable[(actionable['phase3Probability'] >= low) & (actionable['phase3Probability'] < high)]
    
    count = int(len(sub))
    if count > 0:
        sub_hits = int((sub['phase3Result'] == 'HIT').sum())
        sub_miss = int((sub['phase3Result'] == 'MISS').sum())
        exp_acc = float(sub['phase3Probability'].mean())
        obs_acc = float(sub_hits / count)
        bias = float(exp_acc - obs_acc)
        cal_rows.append({
            'bin': label,
            'count': count,
            'hits': sub_hits,
            'misses': sub_miss,
            'expectedAccuracy': f"{exp_acc*100:.2f}%",
            'observedAccuracy': f"{obs_acc*100:.2f}%",
            'overconfidence_pp': f"{bias*100:+.2f} pp",
            'exp_acc_val': float(round(exp_acc, 4)),
            'obs_acc_val': float(round(obs_acc, 4))
        })
    else:
        cal_rows.append({
            'bin': label,
            'count': 0,
            'hits': 0,
            'misses': 0,
            'expectedAccuracy': "0.00%",
            'observedAccuracy': "0.00%",
            'overconfidence_pp': "0.00 pp",
            'exp_acc_val': 0.0,
            'obs_acc_val': 0.0
        })

y_true_hit = (actionable['phase3Result'] == 'HIT').astype(int).values
conf_pred = actionable['phase3Probability'].values
brier_confidence = float(np.mean((conf_pred - y_true_hit)**2))
brier_ref_50 = float(np.mean((0.50 - y_true_hit)**2))
brier_ref_fair = float(np.mean(((18.0/37.0) - y_true_hit)**2))

eps = 1e-15
conf_clipped = np.clip(conf_pred, eps, 1 - eps)
log_loss_conf = float(-np.mean(y_true_hit * np.log(conf_clipped) + (1 - y_true_hit) * np.log(1 - conf_clipped)))
log_loss_ref = float(-np.log(0.5))

print(f"   Confidence Brier Score (Phase 3):        {brier_confidence:.4f}")
print(f"   Confidence Brier Score (Uninformative 0.50): {brier_ref_50:.4f}")
print(f"   Confidence Log Loss:                     {log_loss_conf:.4f}")

# ==============================================================================
# 2. BINARY P(RED) EVALUATION (Conditional on Non-Zero Outcomes)
# ==============================================================================
# Evaluates continuous pRed against true binary indicator I(actual == 'RED')
# Green outcomes are excluded from binary conditioning.
all_nonzero = df[df['actualColor'].isin(['RED', 'BLACK'])].copy()
y_red_all = (all_nonzero['actualColor'] == 'RED').astype(int).values
p_red_all = all_nonzero['cycle_pRed'].values
brier_binary_red_all = float(np.mean((p_red_all - y_red_all)**2))
safe_p_all = np.clip(p_red_all, eps, 1 - eps)
logloss_binary_red_all = float(-np.mean(y_red_all * np.log(safe_p_all) + (1 - y_red_all) * np.log(1 - safe_p_all)))

act_nonzero = actionable[actionable['actualColor'].isin(['RED', 'BLACK'])].copy()
y_red_act = (act_nonzero['actualColor'] == 'RED').astype(int).values
p_red_act = act_nonzero['cycle_pRed'].values
brier_binary_red_act = float(np.mean((p_red_act - y_red_act)**2))

print(f"\n2. Binary P(RED) Evaluation (Conditioned on Non-Zero Outcomes):")
print(f"   All Non-Zero Spins (N = {len(all_nonzero)}):")
print(f"     Brier Score P(RED):  {brier_binary_red_all:.4f}")
print(f"     Log Loss P(RED):     {logloss_binary_red_all:.4f}")
print(f"   Actionable Non-Zero Spins (N = {len(act_nonzero)}):")
print(f"     Brier Score P(RED):  {brier_binary_red_act:.4f}")

# ==============================================================================
# 3. THREE-CLASS (RED / BLACK / GREEN) MULTI-CATEGORY BRIER SCORE
# ==============================================================================
# Categorical Brier Score = (1/N) * sum_i sum_k (p_ik - y_ik)^2
# True state vector: [I(RED), I(BLACK), I(GREEN)]
# Phase 3 model vector: [pRed, pBlack, 0.0]
y_r = (df['actualColor'] == 'RED').astype(int).values
y_b = (df['actualColor'] == 'BLACK').astype(int).values
y_g = (df['actualColor'].isin(['ZERO', 'GREEN'])).astype(int).values

p_r = df['cycle_pRed'].values
p_b = df['cycle_pBlack'].values
p_g = np.zeros(N)

brier_3class_phase3 = float(np.mean((p_r - y_r)**2 + (p_b - y_b)**2 + (p_g - y_g)**2))
# European fair wheel reference: [18/37, 18/37, 1/37]
p_r_fair = 18.0 / 37.0
p_b_fair = 18.0 / 37.0
p_g_fair = 1.0 / 37.0
brier_3class_fair = float(np.mean((p_r_fair - y_r)**2 + (p_b_fair - y_b)**2 + (p_g_fair - y_g)**2))

print(f"\n3. Three-Class Multi-Category Brier Score across ALL {N} Spins:")
print(f"   Phase 3 Multi-Category Brier:      {brier_3class_phase3:.4f}")
print(f"   European Fair Wheel Baseline:     {brier_3class_fair:.4f}")

cal_export = {
    'auditExplanation': {
        'phase3ProbabilitySemantic': 'Confidence in favored direction (c in [0.50, 1.00]). Evaluated against binary HIT/MISS indicator in Decision Calibration.',
        'greenHandling': 'Green outcomes result in MISS (y=0) for all issued RED/BLACK predictions. Evaluated as non-event loss in decision calibration, penalized in 3-class Brier score, and conditioned out in binary non-zero Brier score.',
        'metricsDistinction': 'Script provides 3 distinct mathematical evaluations: 1) Decision Confidence Calibration (N=472), 2) Binary P(RED) Calibration (N=1514), and 3) Three-Class Categorical Calibration (N=1555).'
    },
    'decisionConfidenceCalibration': {
        'totalActionableEvaluated': int(N_act),
        'totalHits': hits,
        'totalMisses': misses,
        'greenMisses': green_misses,
        'overallAccuracy': float(round(acc, 4)),
        'brierScoreConfidence': float(round(brier_confidence, 4)),
        'brierScoreReference50': float(round(brier_ref_50, 4)),
        'brierScoreReferenceFair': float(round(brier_ref_fair, 4)),
        'logLossConfidence': float(round(log_loss_conf, 4)),
        'logLossReference': float(round(log_loss_ref, 4)),
        'calibrationBins': cal_rows
    },
    'binaryRedCalibration': {
        'allNonZeroSpins': {
            'N': int(len(all_nonzero)),
            'brierScore': float(round(brier_binary_red_all, 4)),
            'logLoss': float(round(logloss_binary_red_all, 4))
        },
        'actionableNonZeroSpins': {
            'N': int(len(act_nonzero)),
            'brierScore': float(round(brier_binary_red_act, 4))
        }
    },
    'threeClassCategoricalEvaluation': {
        'N': int(N),
        'classes': ['RED', 'BLACK', 'GREEN'],
        'brierScorePhase3': float(round(brier_3class_phase3, 4)),
        'brierScoreEuropeanFairWheel': float(round(brier_3class_fair, 4))
    }
}

with open('research_python/reproduced_calibration_results.json', 'w') as f:
    json.dump(cal_export, f, indent=2)

print("\nSaved research_python/reproduced_calibration_results.json successfully!")
