"""Check the reserve-channel receipt, YouTube processing and public oEmbed."""
import argparse
import json
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import api


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    args = parser.parse_args()
    digest = json.loads((args.work / "youtube-proof.json").read_text(encoding="utf-8"))["sha256"]
    api.select_channel("binary")
    receipt = api.load("upload-" + digest)
    if not receipt or not receipt.get("id"):
        print("No completed upload receipt yet.")
        return
    service = api.service()
    items = service.videos().list(id=receipt["id"],
        part="snippet,status,contentDetails,processingDetails,fileDetails").execute().get("items", [])
    if len(items) != 1 or items[0]["snippet"]["channelId"] != api.CHANNEL:
        raise RuntimeError("YouTube video missing or channel mismatch")
    video = items[0]
    url = "https://youtu.be/" + video["id"]
    proof = {
        "url": url, "sha256": digest, "channel": video["snippet"]["channelTitle"],
        "channelId": video["snippet"]["channelId"], "title": video["snippet"]["title"],
        "privacy": video["status"]["privacyStatus"], "uploadStatus": video["status"]["uploadStatus"],
        "processingStatus": video.get("processingDetails", {}).get("processingStatus"),
        "duration": video["contentDetails"].get("duration"),
        "sourceStreams": video.get("fileDetails", {}).get("videoStreams", []),
    }
    if proof["privacy"] == "public" and proof["processingStatus"] == "succeeded":
        try:
            query = urlencode({"url": url, "format": "json"})
            with urlopen("https://www.youtube.com/oembed?" + query, timeout=30) as response:
                public = json.load(response)
                proof["publicOEmbed"] = response.status
            proof["publicTitleMatches"] = public.get("title") == proof["title"]
            proof["publicAuthorMatches"] = public.get("author_name") == proof["channel"]
        except (HTTPError, URLError, TimeoutError) as error:
            proof["publicOEmbed"] = getattr(error, "code", None)
    (args.work / "youtube-publication.json").write_text(json.dumps(proof, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(proof, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit("YouTube verification could not complete: " + type(error).__name__)
