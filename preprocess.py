import os
import pandas as pd

RAW_FILE = "Data/Raw/environmental_measurements.csv"
OUTPUT_FILE = "Data/Processed/cleaned_measurements.csv"


def preprocess():
    df = pd.read_csv(RAW_FILE)

    time_col = [c for c in df.columns if "date" in c.lower() or "time" in c.lower()][0]
    val_col = [c for c in df.columns if "val" in c.lower()][0]

    df = df.rename(columns={time_col: "timestamp", val_col: "value"})
    df["timestamp"] = pd.to_datetime(df["timestamp"], errors="coerce", utc=True)
    df["value"] = pd.to_numeric(df["value"], errors="coerce")

    df = df.dropna(subset=["timestamp", "value", "location_id", "parameter"])
    df = df[df["value"] >= 0]

    group_keys = [c for c in ["location_id", "location_name", "sensor_id", "parameter"] if c in df.columns]
    df = df.sort_values(group_keys + ["timestamp"]).drop_duplicates(subset=group_keys + ["timestamp"])

    upper_bounds = df.groupby(group_keys)["value"].transform(lambda s: s.quantile(0.999))
    df = df[df["value"] <= upper_bounds].copy()

    df["timestamp"] = df["timestamp"].dt.floor("h")
    agg_dict = {"value": "mean"}
    extra_cols = [c for c in df.columns if c not in group_keys + ["timestamp", "value"]]
    for c in extra_cols:
        agg_dict[c] = "first"

    df_hourly = df.groupby(group_keys + ["timestamp"], as_index=False).agg(agg_dict)

    df_hourly["hour"] = df_hourly["timestamp"].dt.hour
    df_hourly["dayofweek"] = df_hourly["timestamp"].dt.dayofweek
    df_hourly["month"] = df_hourly["timestamp"].dt.month

    os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)
    df_hourly.to_csv(OUTPUT_FILE, index=False)
    print(f"Saved {len(df_hourly)} cleaned rows to {OUTPUT_FILE}")


if __name__ == "__main__":
    preprocess()