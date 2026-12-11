"""Publish and verify the owner's requested edition on @MikhailNikname."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlencode, urlsplit
from urllib.error import URLError
from urllib.request import urlopen

from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload
from archive_release import EDITIONS, check_edition

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import api

CHANNEL_ID = "UClRqXH-ow5WtTR8WXqZwE6w"


def write_proof(edition, record):
    path = edition / "results/youtube.json"
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def recover_session(receipt, request, creds, byte_count):
    from google.auth.transport.requests import AuthorizedSession
    uri = receipt.get("session")
    if not uri:
        raise RuntimeError("A previous attempt has an uncertain outcome. Inspect the channel before retrying.")
    target = urlsplit(uri)
    if (target.scheme != "https" or not (target.hostname or "").endswith(".googleapis.com") or
            target.username or target.password or target.port not in (None, 443)):
        raise RuntimeError("Unexpected resumable session endpoint")
    headers = {"Content-Length": "0", "Content-Range": f"bytes */{byte_count}"}
    with AuthorizedSession(creds) as transport:
        with transport.put(uri, headers=headers, data=b"", allow_redirects=False, timeout=(15, 90)) as response:
            if response.status_code in (200, 201):
                return response.json()
            if response.status_code != 308:
                raise RuntimeError(f"Resumable session status HTTP {response.status_code}. No second upload started.")
            received = response.headers.get("Range")
            match = re.fullmatch(r"bytes=0-(\d+)", received or "")
            if received and not match:
                raise RuntimeError("Invalid upload byte range")
            offset = int(match.group(1)) + 1 if match else 0
            if not 0 <= offset <= byte_count:
                raise RuntimeError("Upload offset exceeds the MP4")
            request.resumable_uri = uri
            request.resumable_progress = offset
            print("Resuming at byte", offset, flush=True)
    return None


def public_info(url, title, channel_title):
    try:
        with urlopen("https://www.youtube.com/oembed?" + urlencode({"url": url, "format": "json"}), timeout=30) as response:
            public = json.load(response)
    except (URLError, TimeoutError):
        return {}
    if public["title"] != title or public["author_name"] != channel_title:
        raise RuntimeError("Public oEmbed title or author differs from the owner API")
    return {"publicTitle": public["title"], "publicAuthor": public["author_name"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--edition", "--rows", choices=EDITIONS, required=True)
    parser.add_argument("movie", type=Path)
    args = parser.parse_args()
    edition, name = EDITIONS[args.edition]
    report = json.loads((edition / "results/render.json").read_text(encoding="utf-8-sig"))
    movie = args.movie.resolve(strict=True)
    check_edition(args.edition, report)
    if movie.name != name:
        raise ValueError("Unexpected movie name for this edition")
    with movie.open("rb") as stream:
        sha = hashlib.file_digest(stream, "sha256").hexdigest()
    if report["sha256"] != sha or movie.stat().st_size != report["bytes"]:
        raise ValueError("The MP4 differs from the render report")
    title = (edition / "title.txt").read_text(encoding="utf-8").strip()
    description = (edition / "description.txt").read_text(encoding="utf-8").strip()
    api.select_channel("mikhail")
    if api.CHANNEL != CHANNEL_ID:
        raise ValueError("Expected the owner's primary channel")
    creds, refreshed = api._load_credentials()
    youtube = api._service(creds)
    api.verify_channel(youtube)
    if refreshed:
        api.save("token", json.loads(creds.to_json()))

    key = "upload-" + sha
    receipt = api.load(key)
    if receipt and receipt.get("channel") != CHANNEL_ID:
        raise RuntimeError("Receipt belongs to a different channel")
    if not receipt or not receipt.get("id"):
        body = {"snippet": {"title": title, "description": description, "categoryId": "28",
                            "defaultLanguage": "ru"},
                "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False}}
        media = MediaFileUpload(str(movie), mimetype="video/mp4", chunksize=8 * 1024 * 1024, resumable=True)
        request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)
        result = None
        if receipt:
            result = recover_session(receipt, request, creds, report["bytes"])
        else:
            receipt = {"state": "started", "channel": CHANNEL_ID, "sha256": sha}
            api.save(key, receipt)
        while result is None:
            try:
                progress, result = request.next_chunk(num_retries=5)
            finally:
                if request.resumable_uri and request.resumable_uri != receipt.get("session"):
                    receipt["session"] = request.resumable_uri
                    api.save(key, receipt)
            if progress:
                print(f"Uploaded {progress.progress():.0%}", flush=True)
        if result.get("snippet", {}).get("channelId") != CHANNEL_ID or not result.get("id"):
            raise RuntimeError("Upload returned an unexpected channel or missing video ID")
        receipt.update(state="complete", id=result["id"])
        receipt.pop("session", None)
        api.save(key, receipt)
    if not receipt.get("id") or receipt.get("channel") != CHANNEL_ID:
        raise RuntimeError("An upload already started. Inspect the channel before retrying.")

    video_id = receipt["id"]
    url = "https://youtu.be/" + video_id
    print("Checking delivery:", url, flush=True)
    public = {}
    while True:
        result = youtube.videos().list(id=video_id, part="snippet,status,contentDetails,processingDetails").execute(num_retries=5)
        items = result.get("items", [])
        if len(items) != 1 or items[0]["snippet"]["channelId"] != CHANNEL_ID:
            raise RuntimeError("Cannot verify this video on the requested channel")
        video = items[0]
        privacy = video["status"]["privacyStatus"]
        upload = video["status"]["uploadStatus"]
        processing = video.get("processingDetails", {}).get("processingStatus")
        if privacy == "public" and not public:
            public = public_info(url, title, video["snippet"]["channelTitle"])
            if public:
                print("Public URL verified:", url, flush=True)
        record = {"verifiedAt": datetime.now(timezone.utc).isoformat(), "id": video_id, "url": url,
                  "channelId": CHANNEL_ID, "title": video["snippet"]["title"], "privacy": privacy,
                  "uploadStatus": upload, "processingStatus": processing, "duration": video["contentDetails"]["duration"],
                  "file": movie.name, "sha256": sha, "bytes": report["bytes"], **public}
        write_proof(edition, record)
        print(privacy, upload, processing, flush=True)
        if upload in ("failed", "rejected", "deleted") or processing in ("failed", "terminated"):
            raise RuntimeError("YouTube could not process the uploaded video")
        if upload == "processed" and processing in (None, "succeeded"):
            if privacy != "public" or video["snippet"]["title"] != title:
                raise RuntimeError("Video processed but its visibility or title needs attention")
            if public:
                break
        time.sleep(40)


if __name__ == "__main__":
    try:
        main()
    except HttpError as err:
        reasons = []
        try:
            for item in json.loads(err.content).get("error", {}).get("errors", []):
                if re.fullmatch(r"[a-zA-Z0-9_]+", item.get("reason", "")):
                    reasons.append(item["reason"])
        except (ValueError, TypeError, AttributeError):
            pass
        print("YouTube API HTTP", err.resp.status, *reasons, file=sys.stderr)
        sys.exit(1)
    except Exception as err:
        # Third-party errors can contain private request URLs.
        print(str(err) if isinstance(err, (ValueError, RuntimeError)) else type(err).__name__, file=sys.stderr)
        sys.exit(1)
