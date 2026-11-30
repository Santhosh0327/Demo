import json
import pandas as pd
import numpy as np

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

evals = raw['origin5174']['tables']['colorP3Evaluations']
df = pd.DataFrame(evals).sort_values('settledAt').reset_index(drop=True)

deltas = df['settledAt'].diff().dropna() / 1000 # in seconds

print("Delta between consecutive evaluations across all 1,555 records:")
print(f"Median delta: {deltas.median():.2f} seconds")
print(f"Mean delta: {deltas.mean():.2f} seconds")
print(f"Min delta: {deltas.min():.2f} seconds")
print(f"Deltas < 1.0 second: {(deltas < 1.0).sum()}")
print(f"Deltas < 3.0 seconds: {(deltas < 3.0).sum()}")

# Check identical timestamps
print(f"Duplicate settledAt timestamps: {df['settledAt'].duplicated().sum()}")
