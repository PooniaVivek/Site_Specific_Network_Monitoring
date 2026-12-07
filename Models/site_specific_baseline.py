import os
import pandas as pd
import numpy as np

INPUT_FILE = "Data/Processed/global_predictions.csv"
OUTPUT_PREDS = "Data/Processed/site_specific_predictions.csv"
SITE_BANDS_FILE = "Data/Processed/site_alert_bands.csv"


def run_site_specific_baseline(z_threshold=3.0, min_hourly_samples=10):
    df = pd.read_csv(INPUT_FILE)
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)

    train_df = df[df["is_test"] == 0].copy()

    site_stats = (
        train_df.groupby(["location_id", "location_name", "parameter"])["value"]
        .agg(
            site_median="median",
            site_mad=lambda x: np.median(np.abs(x - np.median(x))) * 1.4826 + 1e-8,
            site_p95=lambda x: np.percentile(x, 95),
            site_count="count",
        )
        .reset_index()
    )

    hourly_stats = (
        train_df.groupby(["location_id", "parameter", "hour"])["value"]
        .agg(
            hourly_median="median",
            hourly_mad=lambda x: np.median(np.abs(x - np.median(x))) * 1.4826 + 1e-8,
            hourly_p95=lambda x: np.percentile(x, 95),
            hourly_count="count",
        )
        .reset_index()
    )

    bands = hourly_stats.merge(site_stats, on=["location_id", "parameter"], how="right")
    use_hourly = bands["hourly_count"].fillna(0) >= min_hourly_samples

    bands["baseline_center"] = np.where(use_hourly, bands["hourly_median"], bands["site_median"])
    bands["baseline_scale"] = np.where(use_hourly, bands["hourly_mad"], bands["site_mad"])
    bands["local_upper_band"] = bands["baseline_center"] + z_threshold * bands["baseline_scale"]
    bands["local_lower_band"] = np.maximum(0, bands["baseline_center"] - z_threshold * bands["baseline_scale"])

    merged = df.merge(
        bands[
            [
                "location_id",
                "parameter",
                "hour",
                "baseline_center",
                "baseline_scale",
                "local_upper_band",
                "local_lower_band",
            ]
        ],
        on=["location_id", "parameter", "hour"],
        how="left",
    )

    fallback = merged["baseline_center"].isna()
    if fallback.any():
        merged = merged.merge(
            site_stats[["location_id", "parameter", "site_median", "site_mad"]],
            on=["location_id", "parameter"],
            how="left",
        )
        merged["baseline_center"] = merged["baseline_center"].fillna(merged["site_median"])
        merged["baseline_scale"] = merged["baseline_scale"].fillna(merged["site_mad"])
        merged["local_upper_band"] = merged["baseline_center"] + z_threshold * merged["baseline_scale"]
        merged["local_lower_band"] = np.maximum(0, merged["baseline_center"] - z_threshold * merged["baseline_scale"])
        merged = merged.drop(columns=["site_median", "site_mad"])

    merged["local_score"] = (merged["value"] - merged["baseline_center"]) / merged["baseline_scale"]
    merged["local_alarm"] = (merged["value"] > merged["local_upper_band"]).astype(int)

    os.makedirs(os.path.dirname(OUTPUT_PREDS), exist_ok=True)
    merged.to_csv(OUTPUT_PREDS, index=False)
    bands.to_csv(SITE_BANDS_FILE, index=False)

    test_df = merged[merged["is_test"] == 1]
    print(f"Site-specific predictions saved to {OUTPUT_PREDS}")
    print(f"Total global alarms (test): {test_df['global_alarm'].sum()}")
    print(f"Total local alarms (test):  {test_df['local_alarm'].sum()}")


if __name__ == "__main__":
    run_site_specific_baseline()