import pandas as pd
import os

# -----------------------------------------
# 1. Load sensor dataset
# -----------------------------------------

sensor_path = "Data/Raw/indian_sensors.csv"

sensors = pd.read_csv(sensor_path)

print("Total sensor records:", len(sensors))


# -----------------------------------------
# 2. Define important parameters
# -----------------------------------------

required_parameter = "pm25"

preferred_parameters = [
    "pm25",
    "pm10",
    "no2",
    "temperature",
    "relativehumidity"
]


# -----------------------------------------
# 3. Clean parameter names
# -----------------------------------------

sensors["parameter"] = (
    sensors["parameter"]
    .astype(str)
    .str.lower()
    .str.strip()
)

sensors = sensors.dropna(subset=["location_id", "parameter"])

# Remove duplicate sensor records
sensors = sensors.drop_duplicates(
    subset=["location_id", "sensor_id"]
)


# -----------------------------------------
# 4. Group sensors by location
# -----------------------------------------

station_parameters = (
    sensors.groupby("location_id")["parameter"]
    .apply(set)
    .reset_index()
)


# -----------------------------------------
# 5. Keep stations having PM2.5
# -----------------------------------------

station_parameters = station_parameters[
    station_parameters["parameter"].apply(
        lambda x: required_parameter in x
    )
].copy()


# -----------------------------------------
# 6. Calculate station scores
# -----------------------------------------

def calculate_score(parameters):

    return sum(
        parameter in parameters
        for parameter in preferred_parameters
    )


station_parameters["score"] = (
    station_parameters["parameter"]
    .apply(calculate_score)
)


# -----------------------------------------
# 7. Sort and select top stations
# -----------------------------------------

station_parameters = station_parameters.sort_values(
    by=["score", "location_id"],
    ascending=[False, True]
)

selected_stations = station_parameters.head(15).copy()


# -----------------------------------------
# 8. Add location information
# -----------------------------------------

locations = pd.read_csv(
    "Data/Raw/indian_locations.csv"
)

selected_stations = selected_stations.merge(
    locations,
    on="location_id",
    how="left"
)


# -----------------------------------------
# 9. Save selected stations
# -----------------------------------------

os.makedirs("Data/Processed", exist_ok=True)

selected_stations["parameters"] = (
    selected_stations["parameter"].apply(
        lambda x: ", ".join(sorted(x))
    )
)

selected_stations.to_csv(
    "Data/Processed/selected_stations.csv",
    index=False
)


# -----------------------------------------
# 10. Save their sensor records
# -----------------------------------------

selected_ids = selected_stations["location_id"]

selected_sensors = sensors[
    sensors["location_id"].isin(selected_ids)
]

selected_sensors.to_csv(
    "Data/Processed/selected_sensors.csv",
    index=False
)


# -----------------------------------------
# 11. Display results
# -----------------------------------------

print("\nStation selection completed!")

print("\nSelected stations:")

print(
    selected_stations[
        ["location_id", "location_name", "score", "parameters"]
    ].to_string(index=False)
)

print("\nTotal selected stations:", len(selected_stations))

print("\nFiles saved:")
print("Data/Processed/selected_stations.csv")
print("Data/Processed/selected_sensors.csv")