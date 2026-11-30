import json
import pandas as pd

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

evals = raw['origin5174']['tables']['colorP3Evaluations']
df = pd.DataFrame(evals).sort_values('settledAt').reset_index(drop=True)

# Check timestamp overlap between runs
overlaps = []
for i in range(len(df) - 1):
    curr_r = df.loc[i, 'validationRunId']
    next_r = df.loc[i+1, 'validationRunId']
    curr_t = df.loc[i, 'settledAt']
    next_t = df.loc[i+1, 'settledAt']
    if next_t < curr_t:
        overlaps.append((i, curr_r, next_r, curr_t, next_t))

print(f"Total chronological ordering violations: {len(overlaps)}")

# Check if any run starts before a previous run finishes
runs_summary = []
for rid, group in df.groupby('validationRunId', sort=False):
    runs_summary.append({
        'runId': rid,
        'minT': group['settledAt'].min(),
        'maxT': group['settledAt'].max(),
        'count': len(group)
    })

runs_df = pd.DataFrame(runs_summary).sort_values('minT').reset_index(drop=True)
run_overlaps = []
for i in range(len(runs_df) - 1):
    if runs_df.loc[i+1, 'minT'] < runs_df.loc[i, 'maxT']:
        run_overlaps.append((runs_df.loc[i, 'runId'], runs_df.loc[i+1, 'runId']))

print(f"Total inter-run time window overlaps: {len(run_overlaps)}")
if run_overlaps:
    print("Overlaps:", run_overlaps)
else:
    print("ALL 18 evaluated runs are strictly disjoint in time!")
