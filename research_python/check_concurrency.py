import json
import pandas as pd

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

p3_evals = pd.DataFrame(raw['origin5174']['tables']['colorP3Evaluations'])
p2_evals = pd.DataFrame(raw['origin5174']['tables']['colorP2Evaluations'])

# Run 2 in P3 and P2
p3_r2 = p3_evals[p3_evals['validationRunId'] == 'val_color_p3_1792432531301_hnpnjm'].sort_values('spinNumber')
p2_r2 = p2_evals[p2_evals['validationRunId'] == 'val_color_p2_1792432537270_mec0mp'].sort_values('spinNumber')

print("P3 Run 2 pockets:", list(p3_r2['actualPocket']))
print("P2 Run 2 pockets:", list(p2_r2['actualPocket']))
print("Match:", list(p3_r2['actualPocket']) == list(p2_r2['actualPocket']))

# Also check Run 3: P3 s3betl vs P2 v1gvne
p3_r3 = p3_evals[p3_evals['validationRunId'] == 'val_color_p3_1792433225907_s3betl'].sort_values('spinNumber')
p2_r3 = p2_evals[p2_evals['validationRunId'] == 'val_color_p2_1792433231006_v1gvne'].sort_values('spinNumber')

print("\nP3 Run 3 count:", len(p3_r3), "P2 Run 3 count:", len(p2_r3))
print("First 10 P3 Run 3 pockets:", list(p3_r3['actualPocket'].head(10)))
print("First 10 P2 Run 3 pockets:", list(p2_r3['actualPocket'].head(10)))
print("Match first 137:", list(p3_r3['actualPocket']) == list(p2_r3['actualPocket'].head(137)))
