import requests
import pandas as pd
import os
import time

from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv

# ==========================================
# 1. LOAD API KEY
# ==========================================

load_dotenv()

API_KEY = os.getenv("OPENAQ_API_KEY")

if not API_KEY:
    raise ValueError("OpenAQ API key not found!")

HEADERS = {
    "X-API-Key": API_KEY
}


# ==========================================
# 2. CONFIGURATION
# ==========================================

BASE_URL = "https://api.openaq.org/v3/sensors"

INPUT_FILE = "Data/Processed/selected_sensors.csv"

OUTPUT_DIR = "Data/Raw"

OUTPUT_FILE = os.path.join(
    OUTPUT_DIR,
    "environmental_measurements.csv"
)

LIMIT = 1000

# Last 12 months in UTC
END_DATE = datetime.now(timezone.utc)

START_DATE = END_DATE - timedelta(days=365)

DATE_FROM = START_DATE.strftime("%Y-%m-%dT%H:%M:%SZ")
DATE_TO = END_DATE.strftime("%Y-%m-%dT%H:%M:%SZ")


# ==========================================
# 3. DOWNLOAD MEASUREMENTS
# ==========================================

def download_sensor_data(sensor_id):

    url = f"{BASE_URL}/{sensor_id}/hours"

    all_records = []

    page = 1

    while True:

        params = {
            "datetime_from": DATE_FROM,
            "datetime_to": DATE_TO,
            "limit": LIMIT,
            "page": page
        }

        for attempt in range(3):

            try:

                response = requests.get(
                    url,
                    headers=HEADERS,
                    params=params,
                    timeout=60
                )

                if response.status_code == 429:
                    time.sleep(5 * (attempt + 1))
                    continue

                response.raise_for_status()

                data = response.json()

                break

            except requests.RequestException as error:

                print(
                    f"Sensor {sensor_id}, attempt "
                    f"{attempt + 1}: {error}"
                )

                if attempt == 2:
                    return all_records

                time.sleep(3 * (attempt + 1))

        else:
            return all_records

        measurements = data.get("results", [])

        if not measurements:
            break

        for item in measurements:

            period = item.get("period") or {}
            datetime_info = period.get("datetimeFrom") or {}

            all_records.append({

                "sensor_id": sensor_id,

                "timestamp": datetime_info.get("utc"),

                "value": item.get("value")

            })

        if len(measurements) < LIMIT:
            break

        page += 1

        time.sleep(0.2)

    return all_records


# ==========================================
# 4. MAIN DATA COLLECTION
# ==========================================

def main():

    print("\nLoading selected sensors...")

    sensors = pd.read_csv(INPUT_FILE)

    # Remove duplicate sensor IDs
    sensors = sensors.drop_duplicates(
        subset=["sensor_id"]
    )

    print("Total selected sensors:", len(sensors))

    print("Downloading measurements...")
    print("From:", DATE_FROM)
    print("To:", DATE_TO)

    all_data = []

    failed_sensors = []

    for index, sensor in sensors.iterrows():

        sensor_id = int(sensor["sensor_id"])

        print(
            f"\nProcessing sensor "
            f"{index + 1}/{len(sensors)}: {sensor_id}"
        )

        records = download_sensor_data(sensor_id)

        if not records:
            failed_sensors.append(sensor_id)
            print("No measurements retrieved.")
            continue

        # Attach station and parameter information
        for record in records:

            record["location_id"] = sensor["location_id"]

            record["location_name"] = sensor["location_name"]

            record["parameter"] = sensor["parameter"]

            record["units"] = sensor["units"]

        all_data.extend(records)

        print("Measurements retrieved:", len(records))

        time.sleep(0.3)

    # ======================================
    # 5. CREATE DATAFRAME
    # ======================================

    if not all_data:

        print("\nNo measurements were downloaded.")

        return

    df = pd.DataFrame(all_data)

    df["timestamp"] = pd.to_datetime(
        df["timestamp"],
        utc=True,
        errors="coerce"
    )

    df["value"] = pd.to_numeric(
        df["value"],
        errors="coerce"
    )

    df = df.dropna(
        subset=["timestamp", "value"]
    )

    df = df.sort_values(
        ["location_id", "timestamp"]
    )

    df = df.drop_duplicates(
        subset=["sensor_id", "timestamp"]
    )

    # ======================================
    # 6. SAVE DATASET
    # ======================================

    os.makedirs(OUTPUT_DIR, exist_ok=True)

    df.to_csv(
        OUTPUT_FILE,
        index=False
    )

    print("\n================================")
    print("DATA DOWNLOAD COMPLETED")
    print("================================")

    print("Total measurements:", len(df))

    print("Total stations:", df["location_id"].nunique())

    print("Total sensors:", df["sensor_id"].nunique())

    print("\nMeasurements by parameter:")

    print(df["parameter"].value_counts())

    print("\nFailed sensor IDs:", failed_sensors)

    print("\nDataset saved at:")
    print(OUTPUT_FILE)


# ==========================================
# 7. EXECUTION
# ==========================================

if __name__ == "__main__":

    main()