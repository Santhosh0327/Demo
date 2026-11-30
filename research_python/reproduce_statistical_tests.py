import json
import numpy as np
import pandas as pd
from scipy import stats

# Load data
with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

evals = raw['origin5174']['tables']['colorP3Evaluations']
df = pd.DataFrame(evals).sort_values('settledAt').reset_index(drop=True)

N = len(df)
print(f"Loaded N = {N} chronological spins for Python statistical verification.")

# 1. Colors & Pockets
red_pockets = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
black_pockets = {2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35}

pockets = df['actualPocket'].astype(int).values
colors = df['actualColor'].values

n_red = (colors == 'RED').sum()
n_black = (colors == 'BLACK').sum()
n_zero = (colors == 'ZERO').sum() + (colors == 'GREEN').sum()

print("\n--- 1. COLOR COUNTS & PERCENTAGES ---")
print(f"RED:   {n_red} ({n_red/N*100:.2f}%) [Theoretical: 48.65%]")
print(f"BLACK: {n_black} ({n_black/N*100:.2f}%) [Theoretical: 48.65%]")
print(f"ZERO:  {n_zero} ({n_zero/N*100:.2f}%) [Theoretical: 2.70%]")

# 2. 1st-Order Markov Transitions
print("\n--- 2. MARKOV TRANSITIONS ---")
trans = {'RED': {'RED': 0, 'BLACK': 0, 'ZERO': 0},
         'BLACK': {'RED': 0, 'BLACK': 0, 'ZERO': 0},
         'ZERO': {'RED': 0, 'BLACK': 0, 'ZERO': 0}}

for i in range(N - 1):
    c1 = 'ZERO' if colors[i] in ('ZERO', 'GREEN') else colors[i]
    c2 = 'ZERO' if colors[i+1] in ('ZERO', 'GREEN') else colors[i+1]
    trans[c1][c2] += 1

for c in ['RED', 'BLACK', 'ZERO']:
    tot = sum(trans[c].values())
    p_red = trans[c]['RED'] / tot if tot > 0 else 0
    p_black = trans[c]['BLACK'] / tot if tot > 0 else 0
    p_zero = trans[c]['ZERO'] / tot if tot > 0 else 0
    print(f"After {c:<5} (N={tot:>4}): -> RED: {trans[c]['RED']:>3} ({p_red*100:.2f}%), -> BLACK: {trans[c]['BLACK']:>3} ({p_black*100:.2f}%), -> ZERO: {trans[c]['ZERO']:>2} ({p_zero*100:.2f}%)")

# 3. Wald-Wolfowitz Runs Test on Binary Red/Black
print("\n--- 3. WALD-WOLFOWITZ RUNS TEST ---")
binary_colors = [c for c in colors if c in ('RED', 'BLACK')]
n_total_bin = len(binary_colors)
n1 = sum(1 for c in binary_colors if c == 'RED')
n2 = sum(1 for c in binary_colors if c == 'BLACK')

runs = 1
for i in range(1, n_total_bin):
    if binary_colors[i] != binary_colors[i-1]:
        runs += 1

mu_r = 1 + (2 * n1 * n2) / n_total_bin
var_r = (2 * n1 * n2 * (2 * n1 * n2 - n_total_bin)) / (n_total_bin**2 * (n_total_bin - 1))
std_r = np.sqrt(var_r)
z_score = (runs - mu_r) / std_r
p_value_runs = 2 * (1 - stats.norm.cdf(abs(z_score)))

print(f"Total binary spins: {n_total_bin}")
print(f"Observed runs: {runs}")
print(f"Expected runs: {mu_r:.2f} +/- {std_r:.2f}")
print(f"Z-statistic:   {z_score:.4f}")
print(f"p-value:       {p_value_runs:.4f} -> {'RANDOM (Fail to reject H0)' if p_value_runs > 0.05 else 'NON-RANDOM'}")

# 4. Chi-Square Goodness-of-Fit on 37 Pockets
print("\n--- 4. CHI-SQUARE TEST ON 37 POCKETS ---")
observed_counts = np.bincount(pockets, minlength=37)[:37]
expected_counts = np.full(37, N / 37.0)
chi2_stat, chi2_p = stats.chisquare(observed_counts, expected_counts)

print(f"Chi-square statistic: {chi2_stat:.4f} (df=36)")
print(f"p-value:              {chi2_p:.4f} -> {'UNIFORM RANDOM (Fail to reject H0)' if chi2_p > 0.05 else 'NON-UNIFORM'}")

# 5. Autocorrelation Function (ACF) up to Lag 20
print("\n--- 5. AUTOCORRELATION & LJUNG-BOX TEST ---")
binary_numeric = np.array([1 if c == 'RED' else -1 for c in binary_colors])
mean_val = np.mean(binary_numeric)
var_val = np.var(binary_numeric)

acf_results = {}
cum_q = 0
ljung_box = {}

for lag in range(1, 21):
    cov = np.mean((binary_numeric[:-lag] - mean_val) * (binary_numeric[lag:] - mean_val))
    r_k = cov / var_val
    acf_results[lag] = r_k
    cum_q += (r_k**2) / (n_total_bin - lag)
    q_stat = n_total_bin * (n_total_bin + 2) * cum_q
    ljung_box[lag] = (q_stat, 1 - stats.chi2.cdf(q_stat, df=lag))

print(f"95% Bartlett noise band: +/- {1.96 / np.sqrt(n_total_bin):.4f}")
print("Lag 1-5 ACF: ", {k: round(acf_results[k], 4) for k in range(1, 6)})
print(f"Ljung-Box at Lag 10: Q = {ljung_box[10][0]:.4f}, p-value = {ljung_box[10][1]:.4f}")
print(f"Ljung-Box at Lag 20: Q = {ljung_box[20][0]:.4f}, p-value = {ljung_box[20][1]:.4f}")

# 6. Physical Wheel Sectors
print("\n--- 6. PHYSICAL WHEEL SECTOR DISTRIBUTION ---")
voisins_set = {22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25}
tiers_set = {27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33}
orphelins_set = {1, 20, 14, 31, 9, 17, 34, 6}

n_voisins = sum(1 for p in pockets if p in voisins_set)
n_tiers = sum(1 for p in pockets if p in tiers_set)
n_orphelins = sum(1 for p in pockets if p in orphelins_set)

print(f"Voisins du Zero (17 pockets): {n_voisins:>4} ({n_voisins/N*100:.2f}%) [Exp: {17/37*100:.2f}%]")
print(f"Tiers du Cylindre (12 pockets): {n_tiers:>4} ({n_tiers/N*100:.2f}%) [Exp: {12/37*100:.2f}%]")
print(f"Orphelins (8 pockets):        {n_orphelins:>4} ({n_orphelins/N*100:.2f}%) [Exp: {8/37*100:.2f}%]")

chi2_sector, p_sector = stats.chisquare([n_voisins, n_tiers, n_orphelins], [N*17/37, N*12/37, N*8/37])
print(f"Sector Chi-square: {chi2_sector:.4f}, p-value: {p_sector:.4f}")

# 7. Rolling Feature Correlation with Next Spin
print("\n--- 7. ROLLING FEATURE CORRELATION WITH NEXT SPIN ---")
corrs = {}
for w in [10, 20, 50]:
    r_shares = []
    next_y = []
    for i in range(w, N):
        slice_colors = [c for c in colors[i-w:i] if c in ('RED', 'BLACK')]
        if len(slice_colors) > 0 and colors[i] in ('RED', 'BLACK'):
            r_shares.append(sum(1 for c in slice_colors if c == 'RED') / len(slice_colors))
            next_y.append(1 if colors[i] == 'RED' else 0)
    r_val, p_val = stats.pearsonr(r_shares, next_y)
    corrs[w] = (r_val, p_val)
    print(f"Rolling {w}-spin Red ratio vs next outcome: r = {r_val:+.4f}, p-value = {p_val:.4f}")

# 8. Save Python results for comparison
python_results = {
    'sampleSize': int(N),
    'colors': {'RED': int(n_red), 'BLACK': int(n_black), 'ZERO': int(n_zero)},
    'runsTest': {'zScore': float(round(z_score, 4)), 'pValue': float(round(p_value_runs, 4))},
    'chiSquarePocket': {'stat': float(round(chi2_stat, 4)), 'pValue': float(round(chi2_p, 4))},
    'autocorrelationLag1': float(round(acf_results[1], 4)),
    'ljungBoxLag10': float(round(ljung_box[10][0], 4)),
    'ljungBoxLag20': float(round(ljung_box[20][0], 4)),
    'sectors': {'voisins': int(n_voisins), 'tiers': int(n_tiers), 'orphelins': int(n_orphelins)},
    'rollingCorrelationW10': float(round(corrs[10][0], 4)),
    'rollingCorrelationW20': float(round(corrs[20][0], 4)),
    'rollingCorrelationW50': float(round(corrs[50][0], 4))
}

with open('research_python/reproduced_statistical_results.json', 'w') as f:
    json.dump(python_results, f, indent=2)

print("\nSaved research_python/reproduced_statistical_results.json successfully!")
