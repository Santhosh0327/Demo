import json
import pandas as pd

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

p2_evals = pd.DataFrame(raw['origin5174']['tables']['colorP2Evaluations'])
p3_evals = pd.DataFrame(raw['origin5174']['tables']['colorP3Evaluations'])

p2_r3 = p2_evals[p2_evals['validationRunId'] == 'val_color_p2_1792433231006_v1gvne'].sort_values('spinNumber').reset_index(drop=True)

print("P2 Run 3 spin 136 settledAt:", pd.to_datetime(p2_r3.loc[135, 'settledAt'], unit='ms'))
print("P2 Run 3 spin 137 settledAt:", pd.to_datetime(p2_r3.loc[136, 'settledAt'], unit='ms'))
print("P2 Run 3 spin 138 settledAt:", pd.to_datetime(p2_r3.loc[137, 'settledAt'], unit='ms'))
print("P2 Run 3 spin 367 settledAt:", pd.to_datetime(p2_r3.loc[366, 'settledAt'], unit='ms'))

p3_r4 = p3_evals[p3_evals['validationRunId'] == 'val_color_p3_1792738252944_t5unhi'].sort_values('spinNumber').reset_index(drop=True)
print("\nP3 Run 4 spin 1 settledAt:", pd.to_datetime(p3_r4.loc[0, 'settledAt'], unit='ms'))
print("P3 Run 4 spin 225 settledAt:", pd.to_datetime(p3_r4.loc[224, 'settledAt'], unit='ms'))
