import requests
import pandas as pd
import os
import time

from dotenv import load_dotenv

# Load API key
load_dotenv()

API_KEY = os.getenv("OPENAQ_API_KEY")

if not API_KEY:
    raise ValueError("API key not found!")

# OpenAQ configuration
BASE_URL = "https://api.openaq.org/v3/locations"

HEADERS = {
    "X-API-Key": API_KEY
}


# Fetch sensors for one location
def get_sensors(location_id):

    url = f"{BASE_URL}/{location_id}/sensors"

    try:
        response = requests.get(
            url,
            headers=HEADERS,
            timeout=30
        )

        response.raise_for_status()

        return response.json().get("results", [])

    except requests.RequestException as error:

        print(f"Error for location {location_id}: {error}")

        return []


# Extract sensor information
def process_sensors(locations):

    all_sensors = []

    for index, location in locations.iterrows():

        location_id = location["location_id"]
        location_name = location["location_name"]

        print(
            f"Processing {index + 1}/{len(locations)}: "
            f"{location_name}"
        )

        sensors = get_sensors(location_id)

        for sensor in sensors:

            parameter = sensor.get("parameter", {})

            record = {

                "location_id": location_id,

                "location_name": location_name,

                "sensor_id": sensor.get("id"),

                "sensor_name": sensor.get("name"),

                "parameter": parameter.get("name"),

                "units": parameter.get("units"),

                "display_name": parameter.get("displayName"),

                "first_reading": (
                    sensor.get("datetimeFirst") or {}
                ).get("utc"),

                "last_reading": (
                    sensor.get("datetimeLast") or {}
                ).get("utc")

            }

            all_sensors.append(record)

        # Avoid sending requests too quickly
        time.sleep(0.15)

    return pd.DataFrame(all_sensors)


# Main execution
if __name__ == "__main__":

    print("\nLoading monitoring locations...")

    locations = pd.read_csv(
        "Data/Raw/indian_locations.csv"
    )

    print("Total locations:", len(locations))

    print("\nFetching sensor information...\n")

    sensor_df = process_sensors(locations)

    os.makedirs("Data/Raw", exist_ok=True)

    output_path = "Data/Raw/indian_sensors.csv"

    sensor_df.to_csv(
        output_path,
        index=False
    )

    print("\nSensor extraction completed!")

    print("Total sensors:", len(sensor_df))

    print("Saved:", output_path)

    print("\nAvailable parameters:")

    if not sensor_df.empty:

        print(
            sensor_df["parameter"]
            .value_counts()
        )

        print("\nFirst 10 sensors:")

        print(
            sensor_df.head(10).to_string(index=False)
        )

    else:

        print("No sensors found.")