import json
import pandas as pd
import plotly.graph_objects as go
import plotly.express as px
import streamlit as st

st.set_page_config(page_title="Site-Specific Environmental Monitoring", layout="wide")


@st.cache_data
def load_data():
    preds = pd.read_csv("Data/Processed/site_specific_predictions.csv")
    preds["timestamp"] = pd.to_datetime(preds["timestamp"], utc=True)
    per_site = pd.read_csv("Data/Processed/per_site_evaluation.csv")
    with open("Data/Processed/evaluation_summary.json") as f:
        summary = json.load(f)
    return preds, per_site, summary


preds, per_site, summary = load_data()

st.title("Site-Specific Baselines for Resilient Environmental Monitoring")

col1, col2, col3, col4 = st.columns(4)
burden = summary["matched_detection_alarm_burden"]
col1.metric("Global Alarms (Matched DR)", burden["global_total_alarms"])
col2.metric(
    "Local Alarms (Matched DR)",
    burden["local_total_alarms"],
    f"-{burden['alarm_burden_reduction_pct']}% burden",
    delta_color="inverse",
)
col3.metric("Global Precision@100", summary["precision_at_k"]["P@100"]["global"])
col4.metric("Local Precision@100", summary["precision_at_k"]["P@100"]["local"])

st.divider()

sidebar = st.sidebar
sidebar.header("Site & Parameter Selection")

parameters = sorted(preds["parameter"].dropna().unique())
selected_param = sidebar.selectbox("Parameter", parameters)

param_df = preds[preds["parameter"] == selected_param]
sites = sorted(param_df["location_name"].dropna().unique())
selected_site = sidebar.selectbox("Monitoring Site", sites)
split_view = sidebar.radio("Data Split", ["Test Set Only", "All Historical Data"], index=0)

site_df = param_df[param_df["location_name"] == selected_site].sort_values("timestamp")
if split_view == "Test Set Only":
    site_df = site_df[site_df["is_test"] == 1]

if len(site_df) > 0:
    max_days = max(1, int((site_df["timestamp"].max() - site_df["timestamp"].min()).days))
    window_days = sidebar.slider("Chart Display Window (Last N Days)", 1, max_days, min(14, max_days))
    cutoff_ts = site_df["timestamp"].max() - pd.Timedelta(days=window_days)
    site_df = site_df[site_df["timestamp"] >= cutoff_ts]

st.subheader(f"Per-Site Dynamic Alert Band vs. Global Threshold — {selected_site} ({selected_param})")

fig = go.Figure()

fig.add_trace(
    go.Scatter(
        x=site_df["timestamp"],
        y=site_df["local_upper_band"],
        mode="lines",
        line=dict(width=0),
        showlegend=False,
        hoverinfo="skip",
    )
)

fig.add_trace(
    go.Scatter(
        x=site_df["timestamp"],
        y=site_df["local_lower_band"],
        mode="lines",
        line=dict(width=0),
        fill="tonexty",
        fillcolor="rgba(46, 204, 113, 0.18)",
        name="Site Normal Band",
    )
)

fig.add_trace(
    go.Scatter(
        x=site_df["timestamp"],
        y=site_df["baseline_center"],
        mode="lines",
        line=dict(color="#27ae60", width=1.5, dash="dot"),
        name="Site Expected Baseline",
    )
)

fig.add_trace(
    go.Scatter(
        x=site_df["timestamp"],
        y=site_df["value"],
        mode="lines",
        line=dict(color="#2c3e50", width=1.8),
        name="Observed Reading",
    )
)

if len(site_df) > 0:
    global_thresh = site_df["global_threshold"].iloc[0]
    fig.add_hline(
        y=global_thresh,
        line_dash="dash",
        line_color="#e74c3c",
        annotation_text=f"Global Threshold ({global_thresh:.2f})",
    )

local_anomalies = site_df[site_df["local_alarm"] == 1]
fig.add_trace(
    go.Scatter(
        x=local_anomalies["timestamp"],
        y=local_anomalies["value"],
        mode="markers",
        marker=dict(color="#d35400", size=8, symbol="circle"),
        name="Local Departure Alarm",
    )
)

fig.update_layout(height=450, xaxis_title="Timestamp (UTC)", yaxis_title=selected_param, hovermode="x unified")
st.plotly_chart(fig, use_container_width=True)

st.subheader("Per-Site False Alarm Burden: Global vs. Site-Specific Baseline")

site_eval_param = per_site[per_site["parameter"] == selected_param].sort_values(
    "global_false_alarms", ascending=False
)

melted = site_eval_param.melt(
    id_vars=["location_name"],
    value_vars=["global_false_alarms", "local_false_alarms"],
    var_name="Detector",
    value_name="False Alarms",
)

bar_fig = px.bar(
    melted,
    x="location_name",
    y="False Alarms",
    color="Detector",
    barmode="group",
    color_discrete_map={"global_false_alarms": "#e74c3c", "local_false_alarms": "#2ecc71"},
)
bar_fig.update_layout(height=400, xaxis_title="Monitoring Site", xaxis_tickangle=-40)
st.plotly_chart(bar_fig, use_container_width=True)

st.subheader("Site-Level Evaluation Table")
st.dataframe(site_eval_param, use_container_width=True)