import json
import pandas as pd

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

p3_evals = pd.DataFrame(raw['origin5174']['tables']['colorP3Evaluations'])

print(f"Total P3 evals: {len(p3_evals)}")

# Check duplicate settledAt timestamps within P3
print(f"Duplicate settledAt in P3: {p3_evals['settledAt'].duplicated().sum()}")

# Check if any run time ranges overlap within P3
runs = []
for rid, g in p3_evals.groupby('validationRunId'):
    runs.append({
        'runId': rid,
        'minT': g['settledAt'].min(),
        'maxT': g['settledAt'].max(),
        'count': len(g)
    })
df_r = pd.DataFrame(runs).sort_values('minT').reset_index(drop=True)

overlaps = []
for i in range(len(df_r) - 1):
    if df_r.loc[i+1, 'minT'] < df_r.loc[i, 'maxT']:
        overlaps.append((df_r.loc[i, 'runId'], df_r.loc[i+1, 'runId']))

print(f"Overlap between any Phase-3 runs: {len(overlaps)}")

# Check whether the spin numbers or pocket sequences between any two P3 runs are identical
# (e.g. if the user re-imported the same 50 spins)
pockets_per_run = {}
for rid, g in p3_evals.groupby('validationRunId'):
    pockets_per_run[rid] = list(g.sort_values('spinNumber')['actualPocket'])

duplicate_runs = []
run_ids = list(pockets_per_run.keys())
for i in range(len(run_ids)):
    for j in range(i + 1, len(run_ids)):
        r1, r2 = run_ids[i], run_ids[j]
        seq1, seq2 = pockets_per_run[r1], pockets_per_run[r2]
        if seq1 == seq2:
            duplicate_runs.append((r1, r2, len(seq1)))
        elif len(seq1) > 10 and len(seq2) > 10:
            # check if seq1 is a prefix of seq2 or vice versa
            if seq1[:10] == seq2[:10]:
                duplicate_runs.append((r1, r2, 'prefix_10_match'))

print(f"Identical or overlapping pocket sequences between P3 runs: {duplicate_runs}")
