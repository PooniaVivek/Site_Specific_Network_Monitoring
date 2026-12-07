import os
import json
import pandas as pd
import numpy as np

INPUT_FILE = "Data/Processed/cleaned_measurements.csv"
OUTPUT_PREDS = "Data/Processed/global_predictions.csv"
MODEL_META = "Models/global_baseline_params.json"


def run_global_baseline(train_ratio=0.7, quantile_thresh=0.95):
    df = pd.read_csv(INPUT_FILE)
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    df = df.sort_values(["parameter", "location_id", "timestamp"]).reset_index(drop=True)

    results = []
    params_meta = {}

    for param, group in df.groupby("parameter"):
        group = group.sort_values("timestamp").copy()
        split_idx = int(len(group) * train_ratio)
        train_df = group.iloc[:split_idx]

        global_mean = float(train_df["value"].mean())
        global_std = float(train_df["value"].std()) + 1e-8
        global_threshold = float(train_df["value"].quantile(quantile_thresh))

        group["global_mean"] = global_mean
        group["global_std"] = global_std
        group["global_threshold"] = global_threshold
        group["global_score"] = (group["value"] - global_mean) / global_std
        group["global_alarm"] = (group["value"] > global_threshold).astype(int)
        group["is_test"] = (np.arange(len(group)) >= split_idx).astype(int)

        params_meta[param] = {
            "global_mean": global_mean,
            "global_std": global_std,
            "global_threshold": global_threshold,
            "quantile": quantile_thresh,
        }
        results.append(group)

    out_df = pd.concat(results, ignore_index=True)
    os.makedirs(os.path.dirname(OUTPUT_PREDS), exist_ok=True)
    os.makedirs(os.path.dirname(MODEL_META), exist_ok=True)

    out_df.to_csv(OUTPUT_PREDS, index=False)
    with open(MODEL_META, "w") as f:
        json.dump(params_meta, f, indent=2)

    print(f"Global baseline saved to {OUTPUT_PREDS}")
    print(f"Total global alarms (test): {out_df[out_df['is_test'] == 1]['global_alarm'].sum()}")


if __name__ == "__main__":
    run_global_baseline()