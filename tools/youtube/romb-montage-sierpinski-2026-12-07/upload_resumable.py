"""YouTube durable resumable upload v0.001. Does nothing until explicitly run.

Uses api.py channel verification and DPAPI storage; session URLs never reach logs.
Protocol: https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol
Unlike HttpRequest.next_chunk(), initiation is separated from the first chunk so
the Location is durably saved before any video bytes are sent. No private SDK
fields or implicit retry of an uncertain initiating POST are required.
"""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import api


class SafeStop(RuntimeError):
    """Only locally authored, credential-free messages may use this class."""


class RetryUpload(Exception):
    def __init__(self, status=None, delay=0):
        self.status, self.delay = status, delay


def now():
    return datetime.now(timezone.utc).isoformat()


def metadata_hash(body):
    return hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def safe_uri(uri):
    parsed = urlsplit(uri)
    host = parsed.hostname or ""
    if (parsed.scheme != "https" or parsed.username or parsed.password or
            parsed.port not in (None, 443) or
            not (host == "googleapis.com" or host.endswith(".googleapis.com"))):
        raise SafeStop("Unexpected resumable endpoint; stopped without sending video data.")
    return uri


@contextmanager
def single_writer(name):
    """An OS lock is released even after process termination; no stale PID locks."""
    path = api.profile_path(name).with_suffix(".lock")
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a+b") as lock:
        if lock.seek(0, 2) == 0:
            lock.write(b"0")
            lock.flush()
        lock.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise SafeStop("Another process owns this upload; no second uploader was started.") from None
        try:
            yield
        finally:
            lock.seek(0)
            if os.name == "nt":
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(lock.fileno(), fcntl.LOCK_UN)


def retry_after(response):
    value = response.headers.get("Retry-After", "0")
    try:
        return max(0, int(value))
    except ValueError:
        try:
            return max(0, (parsedate_to_datetime(value) - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError, OverflowError):
            return 0


def allow_replacement(youtube, previous, video_id, title):
    # This explicit flag is only for the separately reviewed legacy upload that
    # has NO saved session URL. It cannot bypass a durable session's uncertainty.
    if not previous or previous.get("state") != "started" or previous.get("id") or not video_id:
        raise SafeStop("Legacy receipt has no resumable URL. Review that upload separately; no new video was created.")
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
        raise SafeStop("Invalid abandoned video ID.")
    items = youtube.videos().list(id=video_id,
        part="snippet,status,contentDetails,processingDetails").execute(num_retries=0).get("items", [])
    if len(items) != 1:
        raise SafeStop("Cannot verify the abandoned upload. No replacement was started.")
    old = items[0]
    if (old.get("snippet", {}).get("channelId") != api.CHANNEL or
            old.get("snippet", {}).get("title") != title or
            old.get("status", {}).get("privacyStatus") != "private" or
            old.get("status", {}).get("uploadStatus") not in ("uploaded", "failed", "rejected") or
            old.get("contentDetails", {}).get("duration") not in ("P0D", "PT0S", "PT0M0S") or
            old.get("processingDetails", {}).get("processingStatus") == "succeeded"):
        raise SafeStop("The legacy video must first be separately confirmed incomplete and made private. No replacement was started.")


def upload(args):
    import requests
    from google.auth.transport.requests import AuthorizedSession
    from googleapiclient.errors import HttpError

    api.select_channel("binary")
    api.require_automation_channel()
    video = args.file.resolve(strict=True)
    title = args.title.read_text(encoding="utf-8-sig").strip()
    description = args.description.read_text(encoding="utf-8-sig").strip()
    if not 1 <= len(title) <= 100 or len(description.encode()) > 5000:
        raise SafeStop("Invalid title or description length.")
    with video.open("rb") as stream:
        verified_stat = os.fstat(stream.fileno())
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
        after_hash = os.fstat(stream.fileno())
    if (after_hash.st_size != verified_stat.st_size or
            after_hash.st_mtime_ns != verified_stat.st_mtime_ns):
        raise SafeStop("Video changed while hashing; no upload was started.")
    size = verified_stat.st_size
    if size < 1:
        raise SafeStop("The video is empty.")
    body = {"snippet": {"title": title, "description": description, "categoryId": "28"},
            "status": {"privacyStatus": args.privacy, "selfDeclaredMadeForKids": False}}
    receipt_name, state_name = "upload-" + digest, "resumable-upload-" + digest
    with single_writer(state_name):
        previous, state = api.load(receipt_name), api.load(state_name)
        if previous and previous.get("id"):
            if previous.get("channel") != api.CHANNEL:
                raise SafeStop("Receipt channel mismatch.")
            print("Already uploaded: https://youtu.be/" + previous["id"], flush=True)
            return
        if state:
            if (state.get("sha256") != digest or state.get("size") != size or
                    state.get("channel") != api.CHANNEL or state.get("metadata_sha256") != metadata_hash(body)):
                raise SafeStop("File, channel or metadata differs from the saved session. Resume with its original parameters.")
            if state.get("id"):
                api.save(receipt_name, {"id":state["id"], "sha256":digest, "channel":api.CHANNEL,
                                       "privacy":state.get("privacy")})
                print("Already uploaded: https://youtu.be/" + state["id"], flush=True)
                return
            if not state.get("session_uri"):
                raise SafeStop("The initiating POST has an uncertain outcome and no saved URL. Review YouTube; do not create another upload.")
            safe_uri(state["session_uri"])
        creds = api.credentials()
        youtube = api.service(creds)
        api.verify_channel(youtube)
        if not state and previous:
            if previous.get("sha256") != digest or previous.get("channel") != api.CHANNEL:
                raise SafeStop("Legacy receipt does not match this file/channel.")
            allow_replacement(youtube, previous, args.replace_abandoned, title)

        def persist():
            state["updated_at"] = now()
            api.save(state_name, state)

        def transport():
            # requests' adapters have no automatic network/status retries. OAuth
            # may refresh after a definitive 401; media errors are handled below.
            session = AuthorizedSession(creds)
            adapter = requests.adapters.HTTPAdapter(max_retries=0)
            session.mount("https://", adapter)
            return session

        session = transport()
        try:
            if not state:
                state = {"version":"0.001", "sha256":digest, "size":size, "channel":api.CHANNEL,
                         "metadata_sha256":metadata_hash(body), "chunk_bytes":args.chunk_kib * 1024,
                         "offset":0, "phase":"initiating", "created_at":now(),
                         "replaced_abandoned_video":args.replace_abandoned}
                persist()  # Crash before/inside POST remains an explicit uncertain state.
                api.save(receipt_name, {"state":"resumable", "sha256":digest, "channel":api.CHANNEL,
                                       "session_store":state_name, "replaced_abandoned_video":args.replace_abandoned})
                payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
                try:
                    response = session.post("https://www.googleapis.com/upload/youtube/v3/videos",
                        params={"uploadType":"resumable", "part":"snippet,status"}, data=payload,
                        headers={"Content-Type":"application/json; charset=UTF-8", "Content-Length":str(len(payload)),
                                 "X-Upload-Content-Type":"video/mp4", "X-Upload-Content-Length":str(size)},
                        timeout=(10, 60), allow_redirects=False)
                    if response.status_code != 200 or not response.headers.get("Location"):
                        state["last_http_status"] = response.status_code
                        raise SafeStop("Initiation returned no usable session. It will NOT be repeated automatically.")
                    state["session_uri"] = safe_uri(response.headers["Location"])
                    state["phase"] = "uploading"
                    persist()  # BEFORE any PUT carrying media bytes.
                except BaseException:
                    # If DPAPI save failed, stop without sending video bytes.
                    # The previously saved 'initiating' guard prevents a duplicate.
                    raise
                finally:
                    if "response" in locals():
                        response.close()
                print("Resumable session saved securely; media upload starts.", flush=True)

            def receive(response):
                status = response.status_code
                if status in (200, 201):
                    try:
                        result = response.json()
                    except ValueError:
                        raise RetryUpload(status) from None
                    video_id = result.get("id", "")
                    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
                        raise SafeStop("Completion response has no video ID. Keep this session; do not create another upload.")
                    if result.get("snippet", {}).get("channelId", api.CHANNEL) != api.CHANNEL:
                        raise SafeStop("Completion channel mismatch; manual review required.")
                    state.update(phase="complete", id=video_id, offset=size,
                                 privacy=result.get("status", {}).get("privacyStatus"))
                    persist()
                    api.save(receipt_name, {"id":video_id, "sha256":digest, "channel":api.CHANNEL,
                                           "privacy":state.get("privacy"), "replaced_abandoned_video":state.get("replaced_abandoned_video")})
                    return True
                if status == 308:
                    value = response.headers.get("Range")
                    match = re.fullmatch(r"bytes=0-(\d+)", value or "")
                    if value and not match:
                        raise SafeStop("Unexpected server byte range. Session preserved for review.")
                    offset = int(match[1]) + 1 if match else 0
                    if not 0 <= offset <= size:
                        raise SafeStop("Server offset is outside the file. Session preserved.")
                    if response.headers.get("Location"):
                        state["session_uri"] = safe_uri(response.headers["Location"])
                    state.update(offset=offset, phase="uploading", last_http_status=status)
                    persist()
                    return False
                if status in (408, 429, 500, 502, 503, 504):
                    raise RetryUpload(status, retry_after(response))
                if status == 403:
                    try:
                        reasons = {item.get("reason") for item in response.json().get("error", {}).get("errors", [])}
                    except ValueError:
                        reasons = set()
                    if reasons & {"rateLimitExceeded", "userRateLimitExceeded"}:
                        raise RetryUpload(status, retry_after(response))
                state.update(phase="needs_review", last_http_status=status)
                persist()
                raise SafeStop("Upload stopped at HTTP %d. Saved session retained; no new video will be created automatically." % status)

            failures, query_offset = 0, True
            with video.open("rb") as stream:
                while not state.get("id"):
                    response = None
                    queried = query_offset
                    before = state["offset"]
                    try:
                        current = os.fstat(stream.fileno())
                        if (current.st_size != size or current.st_mtime_ns != verified_stat.st_mtime_ns or
                                current.st_ino != verified_stat.st_ino):
                            raise SafeStop("Video changed during upload; stopped without replacing the session.")
                        if query_offset or before == size:
                            response = session.put(state["session_uri"], data=b"",
                                headers={"Content-Length":"0", "Content-Range":"bytes */%d" % size},
                                timeout=(10, 60), allow_redirects=False)
                        else:
                            stream.seek(before)
                            chunk = stream.read(min(state["chunk_bytes"], size - before))
                            if not chunk:
                                raise SafeStop("Could not read the next video chunk.")
                            response = session.put(state["session_uri"], data=chunk,
                                headers={"Content-Type":"video/mp4", "Content-Length":str(len(chunk)),
                                         "Content-Range":"bytes %d-%d/%d" % (before, before + len(chunk) - 1, size)},
                                timeout=(10, 60), allow_redirects=False)
                        if receive(response):
                            break
                        if state["offset"] == size or (not queried and state["offset"] <= before):
                            raise RetryUpload(308, retry_after(response))
                        query_offset = False
                        if state["offset"] > before:
                            failures = 0
                        print("Confirmed %d/%d bytes (%.2f%%)%s" %
                              (state["offset"], size, state["offset"] / size * 100, " after status query" if queried else ""), flush=True)
                    except (RetryUpload, requests.exceptions.RequestException, ConnectionResetError,
                            TimeoutError, OSError, http.client.HTTPException, HttpError) as error:
                        if isinstance(error, HttpError) and error.resp.status not in (408, 429, 500, 502, 503, 504):
                            raise SafeStop("Non-transient API failure. Session retained; no new upload created.") from None
                        failures += 1
                        state.update(phase="retry_pending", last_error_type=type(error).__name__)
                        persist()
                        if failures > args.max_retries:
                            raise SafeStop("Retry limit reached. Run the same command later to query and resume this exact session.") from None
                        delay = max(getattr(error, "delay", 0), min(2 ** min(failures, 5), 30))
                        print("Interrupted (%s); querying server offset after %.0fs, retry %d/%d." %
                              (type(error).__name__, delay, failures, args.max_retries), flush=True)
                        session.close()
                        time.sleep(delay)
                        session = transport()
                        query_offset = True
                    finally:
                        if response is not None:
                            response.close()
            print("Uploaded: https://youtu.be/" + state["id"], flush=True)
            print("Returned visibility:", state.get("privacy") or "unknown", flush=True)
        finally:
            session.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", choices=["binary"], required=True)
    parser.add_argument("--file", type=Path, required=True)
    parser.add_argument("--title", type=Path, required=True)
    parser.add_argument("--description", type=Path, required=True)
    parser.add_argument("--privacy", choices=["public", "unlisted", "private"], required=True)
    parser.add_argument("--chunk-kib", type=int, choices=[512, 1024], default=512)
    parser.add_argument("--max-retries", type=int, default=12)
    parser.add_argument("--replace-abandoned", metavar="VIDEO_ID",
                        help="Explicitly replace a separately reviewed, private, incomplete legacy video lacking a session URL.")
    args = parser.parse_args()
    if not 0 <= args.max_retries <= 30:
        raise SafeStop("max-retries must be between 0 and 30.")
    upload(args)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("Stopped. Saved session is retained; the same command resumes it.")
    except Exception as error:
        # Transport exceptions can contain the credential-bearing upload URL.
        print("Upload stopped:", type(error).__name__, file=sys.stderr)
        if isinstance(error, SafeStop):
            print(str(error), file=sys.stderr)
        sys.exit(1)
