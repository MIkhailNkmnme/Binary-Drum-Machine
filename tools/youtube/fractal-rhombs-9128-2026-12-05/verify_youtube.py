"""Read-only verification of this requested reserve-channel upload."""
import importlib.util
import json
from pathlib import Path
import sys
import time

api_file = Path(__file__).resolve().parents[1] / "api.py"
spec = importlib.util.spec_from_file_location("zerkalius_youtube", api_file)
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)
api.select_channel("binary")
service = api.service()
api.verify_channel(service)
identifier, destination = sys.argv[1:]
deadline = time.monotonic() + 3600
while True:
    response = service.videos().list(part="snippet,status,processingDetails,contentDetails,fileDetails", id=identifier).execute()
    items = response.get("items", [])
    if not items:
        raise RuntimeError("Uploaded video is absent from the authenticated channel.")
    item = items[0]
    data = {"id": identifier, "url": "https://youtu.be/" + identifier,
            "channelId": item["snippet"]["channelId"], "title": item["snippet"]["title"],
            "privacy": item["status"]["privacyStatus"],
            "uploadStatus": item["status"]["uploadStatus"],
            "processingStatus": item.get("processingDetails", {}).get("processingStatus"),
            "duration": item.get("contentDetails", {}).get("duration"),
            "fileName": item.get("fileDetails", {}).get("fileName"),
            "fileSize": item.get("fileDetails", {}).get("fileSize"),
            "videoStreams": item.get("fileDetails", {}).get("videoStreams"),
            "checkedUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    Path(destination).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(data, ensure_ascii=False), flush=True)
    if data["processingStatus"] == "succeeded":
        break
    if data["processingStatus"] in ("failed", "terminated") or time.monotonic() > deadline:
        raise RuntimeError("YouTube processing did not succeed within the waiting interval.")
    time.sleep(30)
