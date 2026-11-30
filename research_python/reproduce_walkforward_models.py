import json
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import GaussianNB
from sklearn.ensemble import GradientBoostingClassifier

# Load chronological evaluations and cycles
with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

evals = raw['origin5174']['tables']['colorP3Evaluations']
cycles = raw['origin5174']['tables']['colorP3PredictionCycles']
cycles_map = {c['id']: c for c in cycles}

df = pd.DataFrame(evals).sort_values('settledAt').reset_index(drop=True)
N = len(df)

print(f"Extracting features across N = {N} spins for Python ML benchmark...")

# Feature extraction using strictly history ending at T-1
def extract_features(history):
    n = len(history)
    if n < 50:
        return None
    
    def get_share(w):
        sub = [c for c in history[-w:] if c in ('RED', 'BLACK')]
        if len(sub) == 0:
            return 0.5
        return sum(1 for c in sub if c == 'RED') / len(sub)
    
    w5 = get_share(5)
    w10 = get_share(10)
    w20 = get_share(20)
    w30 = get_share(30)
    w50 = get_share(50)
    
    # Transitions (1st order Markov)
    rr = rb = br = bb = 0
    for i in range(n - 1):
        c1, c2 = history[i], history[i+1]
        if c1 == 'RED' and c2 == 'RED': rr += 1
        elif c1 == 'RED' and c2 == 'BLACK': rb += 1
        elif c1 == 'BLACK' and c2 == 'RED': br += 1
        elif c1 == 'BLACK' and c2 == 'BLACK': bb += 1
    
    last = history[-1]
    p_red_trans = 0.5
    if last == 'RED':
        p_red_trans = (rr + 1.0) / (rr + rb + 2.0)
    elif last == 'BLACK':
        p_red_trans = (br + 1.0) / (br + bb + 2.0)
        
    # 2nd order Markov
    rrr = rrb = brr = brb = rbr = rbb = bbr = bbb = 0
    for i in range(n - 2):
        ctx = (history[i], history[i+1])
        nxt = history[i+2]
        if ctx == ('RED', 'RED') and nxt == 'RED': rrr += 1
        elif ctx == ('RED', 'RED') and nxt == 'BLACK': rrb += 1
        elif ctx == ('BLACK', 'RED') and nxt == 'RED': brr += 1
        elif ctx == ('BLACK', 'RED') and nxt == 'BLACK': brb += 1
        elif ctx == ('RED', 'BLACK') and nxt == 'RED': rbr += 1
        elif ctx == ('RED', 'BLACK') and nxt == 'BLACK': rbb += 1
        elif ctx == ('BLACK', 'BLACK') and nxt == 'RED': bbr += 1
        elif ctx == ('BLACK', 'BLACK') and nxt == 'BLACK': bbb += 1
        
    p_red_markov2 = 0.5
    if n >= 2:
        last2 = (history[-2], history[-1])
        if last2 == ('RED', 'RED'): p_red_markov2 = (rrr + 1.0) / (rrr + rrb + 2.0)
        elif last2 == ('BLACK', 'RED'): p_red_markov2 = (brr + 1.0) / (brr + brb + 2.0)
        elif last2 == ('RED', 'BLACK'): p_red_markov2 = (rbr + 1.0) / (rbr + rbb + 2.0)
        elif last2 == ('BLACK', 'BLACK'): p_red_markov2 = (bbr + 1.0) / (bbr + bbb + 2.0)
        
    # Streak length
    streak_len = 0
    for i in range(n - 1, -1, -1):
        if history[i] == last:
            streak_len += 1
        else:
            break
    streak_val = streak_len if last == 'RED' else -streak_len
    
    return {
        'w5': w5 - 0.5,
        'w10': w10 - 0.5,
        'w20': w20 - 0.5,
        'w30': w30 - 0.5,
        'w50': w50 - 0.5,
        'divergence': w10 - w50,
        'trans': p_red_trans - 0.5,
        'markov2': p_red_markov2 - 0.5,
        'streak': streak_val / 10.0,
        'lastIsRed': 1.0 if last == 'RED' else 0.0
    }

records = []
running_history = []

for i in range(N):
    row = df.iloc[i]
    feat = extract_features(running_history)
    if feat is not None:
        cid = row.get('predictionCycleId')
        cycle_obj = cycles_map.get(cid, {})
        p3out = cycle_obj.get('phase3Output', {})
        if isinstance(p3out, dict) and 'pRed' in p3out:
            cycle_p_red = p3out['pRed']
        else:
            pred = row.get('phase3Prediction')
            prob = row.get('phase3Probability', 0.5)
            if pred == 'RED':
                cycle_p_red = prob
            elif pred == 'BLACK':
                cycle_p_red = 1.0 - prob
            else:
                cycle_p_red = 0.5

        records.append({
            'index': i,
            'settledAt': row['settledAt'],
            'actualColor': row['actualColor'],
            'phase3Prediction': row['phase3Prediction'],
            'phase3Result': row['phase3Result'],
            'phase3Probability': row.get('phase3Probability', 0.5), # direction confidence
            'cycle_pRed': cycle_p_red,                              # true continuous P(RED)
            **feat
        })
    running_history.append(row['actualColor'])

df_features = pd.DataFrame(records)
print(f"Constructed feature matrix: {len(df_features)} samples (after 50-spin warmup).")

# Splits: 60% train, 20% validation, 20% untouched test
train_size = int(len(df_features) * 0.60)
val_size = int(len(df_features) * 0.20)
test_size = len(df_features) - train_size - val_size

train_df = df_features.iloc[:train_size].reset_index(drop=True)
val_df = df_features.iloc[train_size:train_size + val_size].reset_index(drop=True)
test_df = df_features.iloc[train_size + val_size:].reset_index(drop=True)

print(f"Splits: Train = {len(train_df)}, Val = {len(val_df)}, Test (Holdout) = {len(test_df)}")

# Verify holdout boundary
test_start_t = pd.to_datetime(test_df['settledAt'].min(), unit='ms')
test_end_t = pd.to_datetime(test_df['settledAt'].max(), unit='ms')
train_end_t = pd.to_datetime(train_df['settledAt'].max(), unit='ms')
val_end_t = pd.to_datetime(val_df['settledAt'].max(), unit='ms')

print(f"Train Date Range: up to {train_end_t}")
print(f"Val Date Range:   up to {val_end_t}")
print(f"Test Date Range:  from {test_start_t} to {test_end_t}")
print(f"Strict chronological boundary preserved: {val_end_t < test_start_t}")

feature_cols = ['w5', 'w10', 'w20', 'w30', 'w50', 'divergence', 'trans', 'markov2', 'streak', 'lastIsRed']

# Filter train to binary colors for supervised learning
train_binary = train_df[train_df['actualColor'].isin(['RED', 'BLACK'])].copy()
X_train = train_binary[feature_cols].values
y_train = (train_binary['actualColor'] == 'RED').astype(int).values

# 1. Fit Regularized Logistic Regression (L2 penalty)
lr_model = LogisticRegression(C=1.0, penalty='l2', solver='lbfgs', max_iter=500)
lr_model.fit(X_train, y_train)

# 2. Fit Gaussian Naive Bayes
nb_model = GaussianNB()
nb_model.fit(X_train, y_train)

# 3. Fit Gradient Boosted Trees
gbm_model = GradientBoostingClassifier(n_estimators=10, max_depth=1, learning_rate=0.1, random_state=42)
gbm_model.fit(X_train, y_train)

# Evaluation Function
def evaluate_predictor(name, p_red_series, eval_data, margin_threshold=0.02):
    opps = len(eval_data)
    issued = hits = misses = no_signal = 0
    red_hits = red_issued = 0
    black_hits = black_issued = 0
    brier_vals = []
    logloss_vals = []
    
    for idx, row in eval_data.iterrows():
        p_r = p_red_series[idx]
        act = row['actualColor']
        target = 1 if act == 'RED' else (0 if act == 'BLACK' else None)
        
        # Binary P(RED) evaluation conditional on non-zero outcomes
        if target is not None:
            brier_vals.append((p_r - target)**2)
            safe_p = max(1e-6, min(1 - 1e-6, p_r))
            logloss_vals.append(-(target * np.log(safe_p) + (1 - target) * np.log(1 - safe_p)))
            
        margin = abs(p_r - 0.5)
        pred = 'NO_SIGNAL'
        if margin >= margin_threshold:
            pred = 'RED' if p_r > 0.5 else 'BLACK'
            
        if pred in ('RED', 'BLACK'):
            issued += 1
            if act in ('ZERO', 'GREEN'):
                misses += 1
            elif pred == act:
                hits += 1
                if pred == 'RED': red_hits += 1
                else: black_hits += 1
            else:
                misses += 1
                
            if pred == 'RED': red_issued += 1
            else: black_issued += 1
        else:
            no_signal += 1
            
    acc = hits / issued if issued > 0 else 0.0
    cov = issued / opps if opps > 0 else 0.0
    red_acc = red_hits / red_issued if red_issued > 0 else None
    black_acc = black_hits / black_issued if black_issued > 0 else None
    
    return {
        'model': name,
        'opps': opps,
        'issued': issued,
        'noSignal': no_signal,
        'coverage': f"{cov*100:.2f}%",
        'hits': hits,
        'misses': misses,
        'accuracy': f"{acc*100:.2f}%" if issued > 0 else "N/A",
        'redAccuracy': f"{red_acc*100:.2f}%" if red_acc is not None else "N/A",
        'blackAccuracy': f"{black_acc*100:.2f}%" if black_acc is not None else "N/A",
        'brierScore': float(round(np.mean(brier_vals), 4)) if brier_vals else 0.25,
        'logLoss': float(round(np.mean(logloss_vals), 4)) if logloss_vals else 0.6931
    }

# Compute probabilities for test set
X_test = test_df[feature_cols].values
p_lr_test = lr_model.predict_proba(X_test)[:, 1]
p_nb_test = nb_model.predict_proba(X_test)[:, 1]
p_gbm_test = gbm_model.predict_proba(X_test)[:, 1]
p_markov1_test = test_df['trans'].values + 0.5
p_markov2_test = test_df['markov2'].values + 0.5
p_majority50_test = test_df['w50'].values + 0.5

# Phase 3 live records on test set
p3_issued = p3_hits = p3_misses = p3_nosig = 0
p3_red_issued = p3_red_hits = 0
p3_black_issued = p3_black_hits = 0
p3_brier = []
p3_logloss = []

for _, row in test_df.iterrows():
    pred = row['phase3Prediction']
    res = row['phase3Result']
    # Use true calibrated P(RED) generated before the spin
    p_r = row['cycle_pRed']
    act = row['actualColor']
    target = 1 if act == 'RED' else (0 if act == 'BLACK' else None)
    
    if target is not None:
        p3_brier.append((p_r - target)**2)
        safe_p = max(1e-6, min(1 - 1e-6, p_r))
        p3_logloss.append(-(target * np.log(safe_p) + (1 - target) * np.log(1 - safe_p)))
        
    if pred in ('RED', 'BLACK'):
        p3_issued += 1
        if pred == 'RED':
            p3_red_issued += 1
            if res == 'HIT':
                p3_red_hits += 1
                p3_hits += 1
            else:
                p3_misses += 1
        elif pred == 'BLACK':
            p3_black_issued += 1
            if res == 'HIT':
                p3_black_hits += 1
                p3_hits += 1
            else:
                p3_misses += 1
    else:
        p3_nosig += 1

p3_acc = p3_hits / p3_issued if p3_issued > 0 else 0.0
p3_red_acc = p3_red_hits / p3_red_issued if p3_red_issued > 0 else 0.0
p3_black_acc = p3_black_hits / p3_black_issued if p3_black_issued > 0 else 0.0

results_table = [
    {
        'model': 'Phase 3 (Calibrated Ensemble V3)',
        'opps': len(test_df),
        'issued': p3_issued,
        'noSignal': p3_nosig,
        'coverage': f"{p3_issued / len(test_df)*100:.2f}%",
        'hits': p3_hits,
        'misses': p3_misses,
        'accuracy': f"{p3_acc * 100:.2f}%" if p3_issued > 0 else "N/A",
        'redAccuracy': f"{p3_red_acc * 100:.2f}%" if p3_red_issued > 0 else "N/A",
        'blackAccuracy': f"{p3_black_acc * 100:.2f}%" if p3_black_issued > 0 else "N/A",
        'brierScore': float(round(np.mean(p3_brier), 4)),
        'logLoss': float(round(np.mean(p3_logloss), 4))
    },
    evaluate_predictor('Phase 4: Regularized Logistic Regression (L2)', p_lr_test, test_df, 0.02),
    evaluate_predictor('Phase 4: Gaussian Naive Bayes', p_nb_test, test_df, 0.02),
    evaluate_predictor('Phase 4: Gradient Boosted Trees (10 Stumps)', p_gbm_test, test_df, 0.02),
    evaluate_predictor('Phase 4: 1st-Order Markov Only', p_markov1_test, test_df, 0.02),
    evaluate_predictor('Phase 4: 2nd-Order Markov Only', p_markov2_test, test_df, 0.02),
    evaluate_predictor('Baseline: Constant RED', np.full(len(test_df), 0.99), test_df, 0.02),
    evaluate_predictor('Baseline: Constant BLACK', np.full(len(test_df), 0.01), test_df, 0.02),
    evaluate_predictor('Baseline: Fair Wheel (18/37)', np.full(len(test_df), 18.0 / 37.0), test_df, 0.02),
    evaluate_predictor('Baseline: Rolling 50 Majority', p_majority50_test, test_df, 0.02)
]

print("\n=== PYTHON WALK-FORWARD BENCHMARK ON UNTOUCHED TEST SET (N = 301) ===")
df_res = pd.DataFrame(results_table)
print(df_res[['model', 'issued', 'coverage', 'hits', 'misses', 'accuracy', 'redAccuracy', 'blackAccuracy', 'brierScore', 'logLoss']].to_string(index=False))

with open('research_python/reproduced_ml_comparison_results.json', 'w') as f:
    json.dump(results_table, f, indent=2)

print("\nSaved research_python/reproduced_ml_comparison_results.json successfully!")
