import requests
import os
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("OPENAQ_API_KEY")

url = "https://api.openaq.org/v3/locations/8118"

headers = {
    "X-API-Key": API_KEY
}

response = requests.get(url, headers=headers)

print("Status Code:", response.status_code)

if response.status_code == 200:
    print("API Connected Successfully!")

    data = response.json()

    for location in data["results"]:
        print("Location:", location["name"])
        print("Country:", location["country"]["name"])

else:
    print("API Connection Failed")
    print(response.text)