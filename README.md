# Site-Specific Baselines for a Resilient Environmental Monitoring Network

![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![Streamlit](https://img.shields.io/badge/Dashboard-Streamlit-FF4B4B)
![Data](https://img.shields.io/badge/Data-OpenAQ%20v3-0A7B83)
![SIH](https://img.shields.io/badge/SIH%202026-SIH26178-orange)
![False Alarms](https://img.shields.io/badge/False%20Alarms-%E2%88%9283.55%25-brightgreen)


**Live Demo:** [site-specific-network-monitoring.vercel.app](https://site-specific-network-monitoring.vercel.app/)

**Smart India Hackathon 2026 — Problem Statement ID: SIH26178 (Qualcomm Inc)**

An AI-driven environmental anomaly detection pipeline and monitoring dashboard built on OpenAQ v3 sensor telemetry from Indian monitoring stations. Instead of relying on a single static global threshold, which floods operators with false alarms from naturally active urban and industrial sites, this system learns each station's **local diurnal baseline** using robust statistics (Median and Median Absolute Deviation) and scores *localized departures* from normal behaviour.

---

## Table of Contents

1. [Why This Matters](#why-this-matters)
2. [Key Results](#key-results)
3. [How It Works](#how-it-works)
4. [System Architecture](#system-architecture)
5. [Project Structure](#project-structure)
6. [Getting Started](#getting-started)
7. [Running the Pipeline](#running-the-pipeline)
8. [Dashboard](#dashboard)
9. [Evaluation Methodology](#evaluation-methodology)
10. [Output Files Reference](#output-files-reference)
11. [Design Decisions](#design-decisions)
12. [Limitations & Future Work](#limitations--future-work)
13. [Troubleshooting](#troubleshooting)
14. [Acknowledgements & License](#acknowledgements--license)

---

## Why This Matters

Environmental monitoring networks span very different locations: a roadside station in a dense city, an industrial-belt sensor, and a rural background site all have fundamentally different "normal" pollution levels and daily rhythms.

A **single global threshold** treats them all the same:

- **Naturally active sites** (traffic, industry, rush-hour peaks) trigger constant false alarms.
- **Clean sites** can experience a genuine anomaly that stays *below* the global threshold and goes unnoticed.
- **Operators suffer alert fatigue**, which erodes trust in the whole network.

This project replaces "is this value high?" with a better question: **"is this value unusual for *this* station at *this* hour?"**

---

## Key Results

Evaluated on historical OpenAQ v3 Indian air-quality monitoring telemetry at an **80% matched true-event detection rate**:

| Detector | Total False Alarms (Test Split) | False Alarm Reduction |
| :--- | :---: | :---: |
| **Single Global Threshold (Baseline)** | 130,087 | — |
| **Site-Specific Diurnal Baseline (Ours)** | **21,399** | **83.55%** |

> Both detectors are compared at the **same detection rate** (80% of true events matched), so the reduction in false alarms is not obtained by missing real events.

Exact figures are regenerated in `Data/Processed/evaluation_summary.json` every time `Models/evaluate.py` is run.

---

## How It Works

For every **(station, sensor, hour-of-day)** combination, the system builds a robust baseline from historical data:

| Quantity | Meaning |
| :--- | :--- |
| `median(site, hour)` | The typical value at that station for that hour of day |
| `MAD(site, hour)` | Median Absolute Deviation, a robust measure of normal spread |

A new reading `x` is scored with a **robust (modified) z-score**:

```text
score = 0.6745 * (x - median) / MAD
```

A reading is flagged as an anomaly when its score exceeds an alert threshold tuned on the validation split.

**Why Median/MAD instead of Mean/Std?**
Pollution data is heavy-tailed and full of spikes. A single smoke event can inflate the mean and standard deviation, which *hides* future anomalies. Median and MAD have a high breakdown point (up to 50% contamination), so the baseline stays stable even when the history itself contains events.

**Why diurnal?**
Pollution follows a daily cycle (morning/evening traffic peaks, night-time inversion). A flat per-site baseline would still raise predictable false alarms every rush hour; conditioning on hour-of-day removes that.

---

## System Architecture

```mermaid
flowchart LR
    A[OpenAQ v3 API] --> B[download_locations.py]
    B --> C[download_sensors.py]
    C --> D[select_stations.py]
    D --> E[download_dataset.py]
    E --> F[preprocess.py]
    F --> G[(cleaned_measurements.csv)]
    G --> H[Models/global_baseline.py]
    G --> I[Models/site_specific_baseline.py]
    H --> J[Models/evaluate.py]
    I --> J
    J --> K[(evaluation_summary.json<br/>per_site_evaluation.csv)]
    I --> L[(site_alert_bands.csv)]
    K --> M[App/dashboard.py]
    L --> M
```

**Stages**

1. **Ingestion**: station metadata, sensor discovery, and historical measurements from OpenAQ v3.
2. **Selection**: keep only active stations and sensors with sufficient data coverage.
3. **Preprocessing**: cleaning, outlier clipping, and hourly aggregation.
4. **Modelling**: global-threshold baseline vs. site-specific diurnal Median/MAD detector.
5. **Evaluation**: matched true-event detection, Precision@K, and per-site alert burden.
6. **Visualization**: interactive Streamlit + Plotly dashboard.

---

## Project Structure

```text
Site_specification_Network_Monitoring/
├── App/
│   └── dashboard.py                  # Streamlit + Plotly monitoring dashboard
├── Data/
│   ├── Raw/
│   │   ├── environmental_measurements.csv
│   │   ├── indian_locations.csv
│   │   └── indian_sensors.csv
│   └── Processed/
│       ├── selected_stations.csv
│       ├── selected_sensors.csv
│       ├── cleaned_measurements.csv
│       ├── global_predictions.csv
│       ├── site_specific_predictions.csv
│       ├── site_alert_bands.csv
│       ├── per_site_evaluation.csv
│       └── evaluation_summary.json
├── Models/
│   ├── global_baseline.py            # Single global threshold detector
│   ├── global_baseline_params.json
│   ├── site_specific_baseline.py     # Diurnal per-site Median/MAD detector
│   └── evaluate.py                   # Matched detection, Precision@K & per-site burden
├── Notebooks/
│   └── 01_Data_Inspection.ipynb      # Exploratory Data Analysis (EDA)
├── download_locations.py             # OpenAQ v3 Indian station metadata ingestion
├── download_sensors.py               # OpenAQ v3 sensor discovery
├── select_stations.py                # Active station & sensor filtering
├── download_dataset.py               # Historical measurements ingestion
├── preprocess.py                     # Cleaning, outlier clipping & hourly aggregation
├── test_api.py                       # OpenAQ API connectivity verification
├── requirements.txt
└── README.md
```

---

## Getting Started

### Prerequisites

- Python 3.10 or newer
- An **OpenAQ v3 API key** (free): register at [explore.openaq.org](https://explore.openaq.org)
- ~ a few GB of free disk space for raw measurements (depends on the date range you download)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/Site_specification_Network_Monitoring.git
cd Site_specification_Network_Monitoring

# 2. Create and activate a virtual environment
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt
```

### Configure the API key

OpenAQ v3 requires an API key sent in the `X-API-Key` header. Set it as an environment variable rather than hard-coding it:

```bash
# macOS / Linux
export OPENAQ_API_KEY="your_key_here"

# Windows (PowerShell)
$env:OPENAQ_API_KEY = "your_key_here"
```

Verify connectivity:

```bash
python test_api.py
```

> **Never commit your API key.** Add `.env` and any key files to `.gitignore`.

---

## Running the Pipeline

Run the scripts from the project root **in this order**:

| Step | Command | Output |
| :---: | :--- | :--- |
| 1 | `python download_locations.py` | `Data/Raw/indian_locations.csv` |
| 2 | `python download_sensors.py` | `Data/Raw/indian_sensors.csv` |
| 3 | `python select_stations.py` | `Data/Processed/selected_stations.csv`, `selected_sensors.csv` |
| 4 | `python download_dataset.py` | `Data/Raw/environmental_measurements.csv` |
| 5 | `python preprocess.py` | `Data/Processed/cleaned_measurements.csv` |
| 6 | `python Models/global_baseline.py` | `global_predictions.csv`, `global_baseline_params.json` |
| 7 | `python Models/site_specific_baseline.py` | `site_specific_predictions.csv`, `site_alert_bands.csv` |
| 8 | `python Models/evaluate.py` | `per_site_evaluation.csv`, `evaluation_summary.json` |
| 9 | `streamlit run App/dashboard.py` | Interactive dashboard |

**Shortcut for steps 1-8 (macOS/Linux):**

```bash
for s in download_locations download_sensors select_stations download_dataset preprocess; do python $s.py; done
python Models/global_baseline.py && python Models/site_specific_baseline.py && python Models/evaluate.py
```

> The raw and processed CSVs are included in the repository layout so you can skip steps 1-5 and go straight to modelling if you do not want to re-download data.

---

## Dashboard

Launch with:

```bash
streamlit run App/dashboard.py
```

The dashboard (Streamlit + Plotly) lets operators:

- Select a station and parameter and view the time series against its **site-specific alert band**
- Compare **global-threshold alerts vs. site-specific alerts** for the same period
- Inspect each site's **diurnal baseline profile** (median and spread by hour of day)
- Review **per-site alert burden** and evaluation metrics from the processed outputs

It reads from `Data/Processed/`, so run the pipeline (or keep the shipped processed files) before launching.

---

## Evaluation Methodology

The two detectors are compared fairly using a **chronological train / validation / test split** (no shuffling, so no future leakage into the baseline).

| Metric | Description |
| :--- | :--- |
| **Matched true-event detection rate** | Share of ground-truth anomalous events that have at least one alert matched to them. Both detectors are tuned to the same target (**80%**). |
| **Total false alarms** | Alerts on the test split that do not match any true event, compared at equal detection rate. |
| **False alarm reduction** | `(global − site_specific) / global`, which gives **83.55%** here (130,087 → 21,399). |
| **Precision@K** | Precision among the top-K highest-scoring alerts, showing how well the ranking surfaces real events. |
| **Per-site burden** | Alerts per site, showing whether the alarm load is spread evenly or concentrated on a few "noisy" stations. |

Full numbers: `Data/Processed/evaluation_summary.json` and `Data/Processed/per_site_evaluation.csv`.

---

## Output Files Reference

| File | Description |
| :--- | :--- |
| `selected_stations.csv` / `selected_sensors.csv` | Active stations and sensors that passed coverage filters |
| `cleaned_measurements.csv` | Clipped, hourly-aggregated measurements used for modelling |
| `global_predictions.csv` | Per-reading flags from the single global threshold |
| `site_specific_predictions.csv` | Per-reading scores and flags from the diurnal Median/MAD detector |
| `site_alert_bands.csv` | Per-site, per-hour baseline (median) and alert bounds used by the dashboard |
| `per_site_evaluation.csv` | Detection and false-alarm metrics for each site |
| `evaluation_summary.json` | Headline comparison metrics for both detectors |
| `global_baseline_params.json` | Fitted global threshold parameters |

---

## Design Decisions

- **Robust statistics over Gaussian assumptions**: pollution is skewed and spiky; Median/MAD resists contamination.
- **Hour-of-day conditioning**: removes predictable rush-hour and night-time alerts.
- **Per-site learning**: no manual per-station tuning; the baseline is learned from each station's own history, so the approach scales as stations are added.
- **Interpretable by design**: every alert has a human-readable explanation ("X is N robust deviations above the typical value for this site at this hour"), which suits operator trust and auditability.
- **Lightweight compute**: only grouped medians and MADs are required, so the approach is cheap enough for edge or near-sensor deployment, which fits the resilient-network theme.
- **Resilience to sparse data**: sites with too little history for a reliable hourly baseline can fall back to coarser statistics.

---

## Limitations & Future Work

- **Seasonality**: the baseline is diurnal only; adding day-of-week and seasonal (monsoon / winter inversion / crop-burning) components would sharpen it further.
- **Ground-truth labels**: "true events" are derived from the data rather than independently verified incident reports; validating against externally confirmed events would strengthen the claims.
- **Cold start**: newly added stations need a warm-up period to build a baseline.
- **Multivariate context**: combining pollutants (PM2.5, PM10, NO₂, etc.) and meteorology could separate genuine events from weather-driven shifts.
- **Sensor faults vs. real events**: distinguishing sensor drift or failure from true pollution episodes would improve network resilience.
- **Streaming deployment**: online baseline updates and real-time alert delivery.

---

## Troubleshooting

| Problem | Fix |
| :--- | :--- |
| `401 Unauthorized` from OpenAQ | Check that `OPENAQ_API_KEY` is set in the same terminal session. |
| `429 Too Many Requests` | You hit the API rate limit; wait and re-run, or add delays between requests in the download scripts. |
| Dashboard shows no data | Make sure `Data/Processed/` contains the output files (run steps 5-8). |
| `ModuleNotFoundError` | Activate the virtual environment and run `pip install -r requirements.txt`. |
| Very slow download | Reduce the date range or number of selected stations in `select_stations.py`. |

---

## Acknowledgements & License

- Air-quality data courtesy of **[OpenAQ](https://openaq.org)** (v3 API); please follow OpenAQ's data-use and attribution terms.
- Built for **Smart India Hackathon 2026**, Problem Statement **SIH26178**, proposed by **Qualcomm Inc**.

License: add a `LICENSE` file (e.g., MIT) and state it here.

---

<p align="center"><i>Learn what "normal" looks like for every site, and alert only when it truly isn't.</i></p>
