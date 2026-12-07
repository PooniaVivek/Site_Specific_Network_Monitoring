import os
import json
import pandas as pd
import numpy as np

INPUT_FILE = "Data/Processed/site_specific_predictions.csv"
SUMMARY_OUT = "Data/Processed/evaluation_summary.json"
PER_SITE_OUT = "Data/Processed/per_site_evaluation.csv"


def precision_at_k(df_test, score_col, label_col, k):
    k = min(k, len(df_test))
    if k == 0:
        return 0.0
    top_k = df_test.nlargest(k, score_col)
    return float(top_k[label_col].mean())


def evaluate_models(target_detection_rate=0.80, k_values=(50, 100, 250)):
    df = pd.read_csv(INPUT_FILE)
    test_df = df[df["is_test"] == 1].copy()

    site_q98 = (
        df[df["is_test"] == 0]
        .groupby(["location_id", "parameter"])["value"]
        .quantile(0.98)
        .reset_index()
        .rename(columns={"value": "true_event_thresh"})
    )
    test_df = test_df.merge(site_q98, on=["location_id", "parameter"], how="left")
    test_df["is_true_event"] = (test_df["value"] > test_df["true_event_thresh"]).astype(int)

    total_events = int(test_df["is_true_event"].sum())
    target_hits = max(1, int(np.ceil(total_events * target_detection_rate)))

    def alarms_for_matched_detection(score_col):
        sorted_df = test_df.sort_values(score_col, ascending=False).reset_index(drop=True)
        cum_hits = sorted_df["is_true_event"].cumsum()
        reached = sorted_df.index[cum_hits >= target_hits]
        if len(reached) == 0:
            return len(sorted_df), float(sorted_df[score_col].min())
        cutoff_idx = int(reached[0])
        return cutoff_idx + 1, float(sorted_df.loc[cutoff_idx, score_col])

    global_alarms_matched, global_cutoff = alarms_for_matched_detection("global_score")
    local_alarms_matched, local_cutoff = alarms_for_matched_detection("local_score")

    test_df["global_matched_alarm"] = (test_df["global_score"] >= global_cutoff).astype(int)
    test_df["local_matched_alarm"] = (test_df["local_score"] >= local_cutoff).astype(int)

    test_df["global_false_alarm"] = ((test_df["global_matched_alarm"] == 1) & (test_df["is_true_event"] == 0)).astype(int)
    test_df["local_false_alarm"] = ((test_df["local_matched_alarm"] == 1) & (test_df["is_true_event"] == 0)).astype(int)

    per_site = (
        test_df.groupby(["location_id", "location_name", "parameter"])
        .agg(
            total_readings=("value", "count"),
            true_events=("is_true_event", "sum"),
            global_alarms=("global_matched_alarm", "sum"),
            local_alarms=("local_matched_alarm", "sum"),
            global_false_alarms=("global_false_alarm", "sum"),
            local_false_alarms=("local_false_alarm", "sum"),
            mean_value=("value", "mean"),
        )
        .reset_index()
    )
    per_site["false_alarm_reduction"] = per_site["global_false_alarms"] - per_site["local_false_alarms"]

    p_at_k = {}
    for k in k_values:
        p_at_k[f"P@{k}"] = {
            "global": round(precision_at_k(test_df, "global_score", "is_true_event", k), 4),
            "local": round(precision_at_k(test_df, "local_score", "is_true_event", k), 4),
        }

    reduction_pct = (
        round((1 - (local_alarms_matched / global_alarms_matched)) * 100, 2)
        if global_alarms_matched > 0
        else 0.0
    )

    summary = {
        "test_samples": len(test_df),
        "total_localized_events": total_events,
        "target_detection_rate": target_detection_rate,
        "matched_detection_alarm_burden": {
            "global_total_alarms": global_alarms_matched,
            "local_total_alarms": local_alarms_matched,
            "alarm_burden_reduction_pct": reduction_pct,
        },
        "precision_at_k": p_at_k,
        "total_false_alarms": {
            "global": int(test_df["global_false_alarm"].sum()),
            "local": int(test_df["local_false_alarm"].sum()),
        },
    }

    os.makedirs(os.path.dirname(SUMMARY_OUT), exist_ok=True)
    with open(SUMMARY_OUT, "w") as f:
        json.dump(summary, f, indent=2)
    per_site.to_csv(PER_SITE_OUT, index=False)

    print(json.dumps(summary, indent=2))
    print(f"\nPer-site evaluation saved to {PER_SITE_OUT}")


if __name__ == "__main__":
    evaluate_models()