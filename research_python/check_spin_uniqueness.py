import json
import pandas as pd
from datetime import datetime

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

data = raw.get('origin5174', {})
evals = data.get('tables', {}).get('colorP3Evaluations', [])
runs = data.get('tables', {}).get('colorP3ValidationRuns', [])
spins = data.get('tables', {}).get('spins', [])

print(f"Total raw evals: {len(evals)}")
print(f"Total raw runs: {len(runs)}")
print(f"Total current session spins in DB: {len(spins)}")

df_evals = pd.DataFrame(evals)
df_runs = pd.DataFrame(runs)

print("\n--- RUN TIMELINES AND FIRST 5 POCKETS ---")
for idx, r in df_runs.iterrows():
    run_id = r['id']
    run_evals = df_evals[df_evals['validationRunId'] == run_id].sort_values('spinNumber')
    count = len(run_evals)
    if count > 0:
        first_t = datetime.fromtimestamp(run_evals['settledAt'].min() / 1000).isoformat()
        last_t = datetime.fromtimestamp(run_evals['settledAt'].max() / 1000).isoformat()
        first_pockets = list(run_evals['actualPocket'].head(5))
        start_hist = r.get('startingHistoryLength')
        print(f"Run {idx+1} [{run_id[:28]}]: N={count}, startHist={start_hist}, range=[{first_t} to {last_t}], first5={first_pockets}")
    else:
        print(f"Run {idx+1} [{run_id[:28]}]: N=0")
