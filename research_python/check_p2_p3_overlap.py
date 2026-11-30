import json
import pandas as pd

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

p3_evals = pd.DataFrame(raw['origin5174']['tables']['colorP3Evaluations'])
p2_evals = pd.DataFrame(raw['origin5174']['tables']['colorP2Evaluations'])

print(f"P3 evaluations count: {len(p3_evals)}")
print(f"P2 evaluations count: {len(p2_evals)}")

# Compare settledAt timestamps between P2 and P3
p3_times = set(p3_evals['settledAt'])
p2_times = set(p2_evals['settledAt'])

overlap_times = p3_times.intersection(p2_times)
print(f"Exact settledAt timestamp matches between P2 and P3: {len(overlap_times)}")

# Check runs in P2
print("\nP2 Runs Summary:")
for rid, g in p2_evals.groupby('validationRunId'):
    first_t = pd.to_datetime(g['settledAt'].min(), unit='ms')
    last_t = pd.to_datetime(g['settledAt'].max(), unit='ms')
    print(f"  {rid}: N={len(g)}, [{first_t} to {last_t}]")
