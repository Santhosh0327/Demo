import json
import pandas as pd

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

p3_evals = pd.DataFrame(raw['origin5174']['tables']['colorP3Evaluations'])
p2_evals = pd.DataFrame(raw['origin5174']['tables']['colorP2Evaluations'])

p2_r3 = p2_evals[p2_evals['validationRunId'] == 'val_color_p2_1792433231006_v1gvne'].sort_values('spinNumber').reset_index(drop=True)
p3_r3 = p3_evals[p3_evals['validationRunId'] == 'val_color_p3_1792433225907_s3betl'].sort_values('spinNumber').reset_index(drop=True)
p3_r4 = p3_evals[p3_evals['validationRunId'] == 'val_color_p3_1792738252944_t5unhi'].sort_values('spinNumber').reset_index(drop=True)

print("P2 Run 3 total spins:", len(p2_r3))
print("P3 Run 3 total spins:", len(p3_r3))
print("P3 Run 4 total spins:", len(p3_r4))

# Check if P3 Run 4 spins are the continuation of P2 Run 3 after spin 137!
p2_r3_part2 = p2_r3.iloc[137:137+len(p3_r4)].reset_index(drop=True)
print("P2 Run 3 part 2 count:", len(p2_r3_part2))
print("P3 Run 4 first 5 pockets:", list(p3_r4['actualPocket'].head(5)))
print("P2 Run 3 part 2 first 5 pockets:", list(p2_r3_part2['actualPocket'].head(5)))
match_count = (p3_r4['actualPocket'] == p2_r3_part2['actualPocket']).sum()
print(f"Match between P3 Run 4 and P2 Run 3 (spins 138-362): {match_count} / {len(p3_r4)}")
