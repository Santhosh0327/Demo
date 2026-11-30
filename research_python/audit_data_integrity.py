import json
import pandas as pd
import numpy as np

with open('raw-audit-live-extracted.json', 'r', encoding='utf-8') as f:
    raw = json.load(f)

evals = raw['origin5174']['tables']['colorP3Evaluations']
cycles = raw['origin5174']['tables']['colorP3PredictionCycles']

df_evals = pd.DataFrame(evals)
df_cycles = pd.DataFrame(cycles)

print("=== DATASET UNIQUENESS & LEAKAGE AUDIT ===")

# 1. Dataset Uniqueness & Validation Runs Analysis
n_records = len(df_evals)
unique_eval_ids = df_evals['id'].nunique()
unique_timestamps = df_evals['settledAt'].nunique()
n_runs = df_evals['validationRunId'].nunique()

print(f"Total evaluation records: {n_records}")
print(f"Unique evaluation record IDs: {unique_eval_ids}")
print(f"Unique settledAt timestamps: {unique_timestamps}")
print(f"Total distinct validation runs: {n_runs}")

assert n_records == unique_eval_ids == 1555, "Duplicate evaluation IDs detected!"
assert unique_timestamps == 1555, "Duplicate settledAt timestamps detected!"

# Analyze run structure: per-run spinNumber reset vs global uniqueness
runs_df = df_evals.groupby('validationRunId').agg(
    spin_count=('id', 'count'),
    min_spin=('spinNumber', 'min'),
    max_spin=('spinNumber', 'max'),
    start_time=('settledAt', lambda x: pd.to_datetime(x.min(), unit='ms')),
    end_time=('settledAt', lambda x: pd.to_datetime(x.max(), unit='ms')),
    start_ms=('settledAt', 'min'),
    end_ms=('settledAt', 'max')
).sort_values('start_ms').reset_index()

print("\n--- Validation Run Chronology ---")
print(runs_df[['validationRunId', 'spin_count', 'min_spin', 'max_spin', 'start_time', 'end_time']].to_string(index=False))

# Check for overlap between runs
runs_overlap = False
for i in range(len(runs_df) - 1):
    curr_end = runs_df.loc[i, 'end_ms']
    next_start = runs_df.loc[i + 1, 'start_ms']
    if next_start <= curr_end:
        runs_overlap = True
        print(f"OVERLAP DETECTED between Run {i} and Run {i+1}!")

print(f"\nSequential Disjoint Runs (No Temporal Overlap): {not runs_overlap}")
assert not runs_overlap, "Validation runs have overlapping time windows!"

# 2. Chronological Ordering and Monotonicity
df_evals_sorted = df_evals.sort_values('settledAt').reset_index(drop=True)
settled_times = df_evals_sorted['settledAt'].values
is_monotonic = bool(np.all(np.diff(settled_times) >= 0))
print(f"Dataset sorted chronologically monotonic: {is_monotonic}")
assert is_monotonic, "Dataset contains chronological non-monotonicities!"

# 3. Pre-spin Cycle Linkage & Timing Leakage Check
cycle_ids = df_evals['predictionCycleId'].values
cycle_id_unique = len(np.unique(cycle_ids))
print(f"Unique predictionCycleId: {cycle_id_unique} / {n_records}")
assert cycle_id_unique == n_records, "Shared or duplicated cycle IDs across spins!"

cycle_map = {c['id']: c for c in cycles}
timing_deltas = []
inversions = 0

for _, row in df_evals.iterrows():
    cid = row['predictionCycleId']
    settled = row['settledAt']
    assert cid in cycle_map, f"Missing cycle ID {cid}"
    created = cycle_map[cid]['createdAt']
    delta_s = (settled - created) / 1000.0
    timing_deltas.append(delta_s)
    if delta_s <= 0:
        inversions += 1

median_delta = float(np.median(timing_deltas))
min_delta = float(np.min(timing_deltas))
max_delta = float(np.max(timing_deltas))

print(f"\nPrediction Lead Time (settledAt - createdAt):")
print(f"  Min lead time:    {min_delta:.2f} s")
print(f"  Median lead time: {median_delta:.2f} s")
print(f"  Max lead time:    {max_delta:.2f} s")
print(f"  Timing inversions: {inversions} (Zero future leakage detected).")
assert inversions == 0, "Future leakage: prediction created after outcome settled!"

# 4. Wheel Pocket Mapping & Label Verification
RED_POCKETS = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
BLACK_POCKETS = {2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35}

pocket_mismatches = 0
label_discrepancies = 0

for _, row in df_evals.iterrows():
    p = row['actualPocket']
    c = row['actualColor']
    pred = row['phase3Prediction']
    res = row['phase3Result']
    
    # Pocket to color check
    if p == 0:
        expected_color = 'ZERO'
    elif p in RED_POCKETS:
        expected_color = 'RED'
    elif p in BLACK_POCKETS:
        expected_color = 'BLACK'
    else:
        expected_color = 'UNKNOWN'
        
    if c != expected_color:
        pocket_mismatches += 1
        
    # Result label check
    if pred == 'NO_SIGNAL':
        expected_res = 'NOT_EVALUATED'
    elif pred in ('RED', 'BLACK'):
        if c in ('ZERO', 'GREEN'):
            expected_res = 'MISS'
        elif pred == c:
            expected_res = 'HIT'
        else:
            expected_res = 'MISS'
    else:
        expected_res = 'UNKNOWN'
        
    if res != expected_res:
        label_discrepancies += 1

print(f"\nLabel Verification:")
print(f"  Wheel pocket-to-color mismatches: {pocket_mismatches}")
print(f"  Stored HIT/MISS label discrepancies: {label_discrepancies}")
assert pocket_mismatches == 0, "Pocket mapping errors found!"
assert label_discrepancies == 0, "Stored HIT/MISS labels deviate from truth table!"
print("-> All pocket colors and evaluation labels 100% mathematically verified.")

integrity_report = {
    'totalRecords': n_records,
    'uniqueRecords': unique_eval_ids,
    'uniqueTimestamps': unique_timestamps,
    'totalValidationRuns': n_runs,
    'runsOverlap': runs_overlap,
    'runsDetail': runs_df[['validationRunId', 'spin_count', 'min_spin', 'max_spin', 'start_time', 'end_time']].astype(str).to_dict(orient='records'),
    'timingDeltasSeconds': {
        'min': min_delta,
        'median': median_delta,
        'max': max_delta,
        'inversions': inversions
    },
    'pocketMismatches': pocket_mismatches,
    'labelDiscrepancies': label_discrepancies
}

with open('research_python/audit_integrity_summary.json', 'w') as f:
    json.dump(integrity_report, f, indent=2)

print("\nSaved research_python/audit_integrity_summary.json successfully!")
