import requests
import os
import pandas as pd

from dotenv import load_dotenv

# -----------------------------------
# 1. Load API Key
# -----------------------------------

load_dotenv()

API_KEY = os.getenv("OPENAQ_API_KEY")

if not API_KEY:
    raise ValueError("OpenAQ API key not found in .env file")


# -----------------------------------
# 2. API Configuration
# -----------------------------------

BASE_URL = "https://api.openaq.org/v3/locations"

HEADERS = {
    "X-API-Key": API_KEY
}


# -----------------------------------
# 3. Fetch Indian Monitoring Locations
# -----------------------------------

def get_indian_locations():

    all_locations = []

    page = 1
    limit = 1000

    while True:

        params = {
            "iso": "IN",
            "limit": limit,
            "page": page,
            "monitor": True,
            "mobile": False
        }

        print(f"Fetching page {page}...")

        response = requests.get(
            BASE_URL,
            headers=HEADERS,
            params=params,
            timeout=30
        )

        response.raise_for_status()

        data = response.json()

        locations = data.get("results", [])

        if not locations:
            break

        all_locations.extend(locations)

        if len(locations) < limit:
            break

        page += 1

    return all_locations


# -----------------------------------
# 4. Extract Useful Information
# -----------------------------------

def process_locations(locations):

    records = []

    for location in locations:

        country = location.get("country", {})
        owner = location.get("owner", {})
        provider = location.get("provider", {})
        coordinates = location.get("coordinates") or {}

        record = {

            "location_id": location.get("id"),

            "location_name": location.get("name"),

            "city": location.get("locality"),

            "country": country.get("name"),

            "country_code": country.get("code"),

            "latitude": coordinates.get("latitude"),

            "longitude": coordinates.get("longitude"),

            "timezone": location.get("timezone"),

            "owner": owner.get("name"),

            "provider": provider.get("name"),

            "is_monitor": location.get("isMonitor"),

            "is_mobile": location.get("isMobile")

        }

        records.append(record)

    return pd.DataFrame(records)


# -----------------------------------
# 5. Main Execution
# -----------------------------------

if __name__ == "__main__":

    print("\nConnecting to OpenAQ...")

    locations = get_indian_locations()

    print(f"\nTotal locations retrieved: {len(locations)}")

    df = process_locations(locations)

    # Create output directory
    os.makedirs("Data/Raw", exist_ok=True)

    # Save CSV
    output_path = "Data/Raw/indian_locations.csv"

    df.to_csv(output_path, index=False)

    print("\nDataset saved successfully!")

    print("File:", output_path)

    print("\nFirst 10 monitoring locations:")

    print(df.head(10).to_string(index=False))

    print("\nAvailable cities:")

    print(df["city"].dropna().unique())