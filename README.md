# Site-Specific Baselines for a Resilient Environmental Monitoring Network

**Smart India Hackathon 2026 — Problem Statement ID: SIH26178 (Qualcomm Inc)**

An AI-driven environmental anomaly detection pipeline and monitoring dashboard built on OpenAQ v3 sensor telemetry across Indian monitoring stations. Instead of relying on a single static global threshold—which floods operators with false alarms from naturally active urban and industrial sites—this system learns each station's local diurnal baseline using robust statistics (Median and Median Absolute Deviation) to score localized departures accurately.

---

## Key Results

Evaluated on historical OpenAQ v3 Indian air-quality monitoring telemetry at an **80% matched true-event detection rate**:

| Detector | Total False Alarms (Test Split) | False Alarm Reduction |
| :--- | :---: | :---: |
| **Single Global Threshold (Baseline)** | 130,087 | — |
| **Site-Specific Diurnal Baseline (Ours)** | **21,399** | **83.55%** |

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