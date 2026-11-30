import json
import pandas as pd

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

p2_evals = pd.DataFrame(raw['origin5174']['tables']['colorP2Evaluations'])
p3_evals = pd.DataFrame(raw['origin5174']['tables']['colorP3Evaluations'])

p2_r3 = p2_evals[p2_evals['validationRunId'] == 'val_color_p2_1792433231006_v1gvne'].sort_values('spinNumber').reset_index(drop=True)
p3_r4 = p3_evals[p3_evals['validationRunId'] == 'val_color_p3_1792738252944_t5unhi'].sort_values('spinNumber').reset_index(drop=True)

# Find the slice in P2 that aligns with P3 Run 4
p2_slice = p2_r3.iloc[367-225:367].reset_index(drop=True)
print("P2 slice count:", len(p2_slice), "P3 count:", len(p3_r4))
print("P2 slice first 5 pockets:", list(p2_slice['actualPocket'].head(5)))
print("P3 Run 4 first 5 pockets:", list(p3_r4['actualPocket'].head(5)))
matches = (p2_slice['actualPocket'] == p3_r4['actualPocket']).sum()
print(f"Match between P2 slice (143..367) and P3 Run 4 (1..225): {matches} / 225")

# Check time difference between corresponding spins
time_diffs = (p3_r4['settledAt'] - p2_slice['settledAt'])
print(f"Time diffs (ms): min={time_diffs.min()}, max={time_diffs.max()}, mean={time_diffs.mean():.1f}")
