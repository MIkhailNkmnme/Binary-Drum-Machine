"""YouTube API CLI v0.005. Authenticate both channels; automated uploads use binary."""
import argparse
import ctypes
from ctypes import wintypes
import hashlib
import json
import mimetypes
import os
from pathlib import Path
import subprocess
import sys
import time

CHANNELS = {
    "mikhail": {"id": "UClRqXH-ow5WtTR8WXqZwE6w", "title": "Mikhail Nikname", "role": "primary"},
    "binary": {"id": "UCfSuKG2l-kwR5faL9TsStyg", "title": "Binary Drum Machine (Zerkalius)", "role": "reserve"},
}
AUTOMATED_PROFILE = "binary"
PROFILE = AUTOMATED_PROFILE
CHANNEL = CHANNELS[PROFILE]["id"]
SCOPES = ["https://www.googleapis.com/auth/youtube.upload",
          "https://www.googleapis.com/auth/youtube.readonly"]
ROOT = Path(os.environ.get("APPDATA", Path.home())) / "Zerkalius" / "connections" / "youtube"


def profile_path(name):
    directory = ROOT if name == "client" else ROOT / "profiles" / PROFILE
    return directory / (name + ".dpapi")


def select_channel(profile):
    global PROFILE, CHANNEL
    PROFILE = profile
    CHANNEL = CHANNELS[profile]["id"]


def require_automation_channel():
    if PROFILE != AUTOMATED_PROFILE:
        raise RuntimeError("Mikhail Nikname is managed manually by the owner. Automated publication uses the binary reserve channel.")


class Blob(ctypes.Structure):
    _fields_ = [("size", wintypes.DWORD), ("data", ctypes.POINTER(ctypes.c_ubyte))]


def protect(data, decrypt=False):
    if os.name != "nt":
        raise RuntimeError("Credential storage is supported on Windows and Linux.")
    buf = ctypes.create_string_buffer(data)
    source = Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte)))
    target = Blob()
    crypt = ctypes.WinDLL("crypt32", use_last_error=True)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.LocalFree.argtypes = [ctypes.c_void_p]
    kernel.LocalFree.restype = ctypes.c_void_p
    func = crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    func.argtypes = [ctypes.POINTER(Blob), ctypes.c_void_p, ctypes.c_void_p,
                     ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(Blob)]
    func.restype = wintypes.BOOL
    if not func(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target)):
        raise RuntimeError("DPAPI failed; use the original Windows account.")
    try:
        return ctypes.string_at(target.data, target.size)
    finally:
        kernel.LocalFree(target.data)


def linux_keyring(operation, name, value=None):
    profile = "shared" if name == "client" else PROFILE
    command = ["secret-tool", operation]
    if operation == "store":
        command.extend(["--label", f"Zerkalius YouTube ({profile}): {name}"])
    command.extend(["service", "zerkalius-youtube", "profile", profile, "entry", name])
    try:
        result = subprocess.run(command, input=value, capture_output=True, timeout=30)
    except FileNotFoundError:
        raise RuntimeError("Install libsecret-tools and use a desktop session with Secret Service.") from None
    except subprocess.TimeoutExpired:
        raise RuntimeError("Linux keyring did not respond. Unlock the desktop keyring.") from None
    if result.returncode == 0:
        return result.stdout
    if operation == "lookup" and result.returncode == 1 and not result.stderr:
        return None
    raise RuntimeError("Cannot access the Linux keyring. Run from the desktop session and unlock its keyring.")


def save(name, obj):
    payload = json.dumps(obj).encode("utf-8")
    if sys.platform.startswith("linux"):
        linux_keyring("store", name, payload)
        return
    encrypted = protect(payload)
    path = profile_path(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(encrypted)
    tmp.replace(path)


def load(name):
    if sys.platform.startswith("linux"):
        payload = linux_keyring("lookup", name)
        return None if payload is None else json.loads(payload)
    if os.name != "nt":
        raise RuntimeError("Credential storage is supported on Windows and Linux.")
    try:
        encrypted = profile_path(name).read_bytes()
    except FileNotFoundError:
        return None
    return json.loads(protect(encrypted, True))


def _load_credentials():
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    token = load("token")
    if token is None:
        raise RuntimeError(f"Google authorization is missing. Run auth --channel {PROFILE}.")
    creds = Credentials.from_authorized_user_info(token, token.get("scopes", SCOPES))
    if not creds.has_scopes(SCOPES):
        raise RuntimeError("Missing scopes. Authorize again.")
    refreshed = not creds.valid
    if refreshed:
        if not creds.refresh_token:
            raise RuntimeError("Refresh token missing. Authorize again.")
        creds.refresh(Request())
    return creds, refreshed


def credentials():
    require_automation_channel()
    creds, refreshed = _load_credentials()
    if refreshed:
        save("token", json.loads(creds.to_json()))
    return creds


def _service(creds):
    from google_auth_httplib2 import AuthorizedHttp
    from googleapiclient.discovery import build_from_document
    from googleapiclient.discovery_cache import get_static_doc
    from googleapiclient.http import build_http
    document = json.loads(get_static_doc("youtube", "v3"))
    # Official endpoint; youtube.googleapis.com is unreachable on this network.
    document["rootUrl"] = "https://www.googleapis.com/"
    # Keep HTTP 308 available as Resume Incomplete, not an HTTP redirect.
    transport = build_http()
    transport.timeout = 60
    return build_from_document(document, http=AuthorizedHttp(creds, http=transport))


def service(creds=None):
    require_automation_channel()
    return _service(creds or credentials())


def verify_channel(api):
    items = api.channels().list(part="id,snippet", mine=True).execute().get("items", [])
    if len(items) != 1 or items[0]["id"] != CHANNEL:
        raise RuntimeError(f"Wrong YouTube channel. Expected {CHANNELS[PROFILE]['title']} ({CHANNEL}). Active profile was not replaced.")
    print("Verified channel:", items[0]["snippet"]["title"], CHANNEL, flush=True)


def read_desktop_client(file):
    config = json.loads(file.read_text(encoding="utf-8-sig"))
    client = config.get("installed", {})
    if (not client.get("client_id", "").endswith(".apps.googleusercontent.com")
        or not client.get("client_secret")
        or client.get("auth_uri") != "https://accounts.google.com/o/oauth2/auth"
        or client.get("token_uri") != "https://oauth2.googleapis.com/token"):
        raise RuntimeError("Expected official Google OAuth Desktop JSON.")
    return config


def auth(open_browser=False, timeout_seconds=600, client_file=None):
    client = read_desktop_client(client_file) if client_file else load("client")
    if client is None:
        raise RuntimeError("Desktop OAuth JSON missing. Pass its local path with --client-file or use import-client.")
    from google_auth_oauthlib.flow import InstalledAppFlow
    flow = InstalledAppFlow.from_client_config(client, SCOPES, autogenerate_code_verifier=True)
    creds = flow.run_local_server(
        host="127.0.0.1", port=0, open_browser=open_browser, timeout_seconds=timeout_seconds,
        authorization_prompt_message=("Waiting for Google sign-in in the browser."
                                      if open_browser and PROFILE != AUTOMATED_PROFILE
                                      else "Open this Google authorization URL:\n{url}"),
        success_message="Authorization received. Return to Codex to verify the YouTube channel.",
        access_type="offline", prompt="consent select_account")
    if not creds.refresh_token:
        raise RuntimeError("Google did not return offline access. Authorize again.")
    if creds.granted_scopes is not None and not set(SCOPES).issubset(creds.granted_scopes):
        raise RuntimeError("Google did not grant both requested YouTube permissions. Authorize again.")
    authorized = json.loads(creds.to_json())
    if os.name == "nt" and PROFILE == AUTOMATED_PROFILE:
        save("pending-token", authorized)
    verify_channel(_service(creds))
    save("token", authorized)
    print(f"OAuth connected for {PROFILE}; encrypted credentials saved.")


def upload(args):
    require_automation_channel()
    from googleapiclient.http import MediaFileUpload
    from googleapiclient.errors import HttpError
    video = args.file.resolve(strict=True)
    title = args.title.read_text(encoding="utf-8-sig").strip()
    description = args.description.read_text(encoding="utf-8-sig").strip()
    if not 1 <= len(title) <= 100 or len(description.encode("utf-8")) > 5000:
        raise RuntimeError("Invalid title or description length.")
    with video.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    receipt = "upload-" + digest
    previous = load(receipt)
    if previous is not None:
        if previous.get("id"):
            print("Already uploaded: https://youtu.be/" + previous["id"])
            return
        raise RuntimeError("An earlier upload was interrupted. Check Studio before retrying; do not duplicate it.")
    api = service()
    verify_channel(api)
    body = {"snippet": {"title": title, "description": description, "categoryId": "28"},
            "status": {"privacyStatus": args.privacy, "selfDeclaredMadeForKids": False}}
    request = api.videos().insert(part="snippet,status", body=body,
        media_body=MediaFileUpload(str(video), mimetype=mimetypes.guess_type(video)[0] or "video/quicktime",
                                  chunksize=8 * 1024 * 1024, resumable=True))
    save(receipt, {"state": "started", "sha256": digest, "channel": CHANNEL})
    result = None
    failures = 0
    while result is None:
        try:
            progress, result = request.next_chunk(num_retries=3)
            failures = 0
            if progress:
                print(f"Uploaded {progress.progress():.0%}", flush=True)
        except HttpError as error:
            if error.resp.status not in (429, 500, 502, 503, 504) or failures >= 6:
                raise
            failures += 1
            time.sleep(min(2 ** failures, 30))
    save(receipt, {"id": result["id"], "sha256": digest, "channel": CHANNEL,
                   "privacy": result.get("status", {}).get("privacyStatus")})
    print("Uploaded: https://youtu.be/" + result["id"])
    print("Returned visibility:", result.get("status", {}).get("privacyStatus", "unknown"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    status = sub.add_parser("status")
    status.add_argument("--channel", choices=CHANNELS)
    imp = sub.add_parser("import-client")
    imp.add_argument("file", type=Path)
    auth_parser = sub.add_parser("auth")
    auth_parser.add_argument("--channel", choices=CHANNELS, required=True)
    auth_parser.add_argument("--client-file", type=Path, help="Use this Google OAuth Desktop JSON for this sign-in.")
    auth_parser.add_argument("--open-browser", action="store_true")
    auth_parser.add_argument("--timeout-seconds", type=int, default=600)
    up = sub.add_parser("upload")
    up.add_argument("--channel", choices=[AUTOMATED_PROFILE], required=True)
    up.add_argument("--file", type=Path, required=True)
    up.add_argument("--title", type=Path, required=True)
    up.add_argument("--description", type=Path, required=True)
    up.add_argument("--privacy", choices=["public", "unlisted", "private"], default="public")
    args = parser.parse_args()
    if getattr(args, "channel", None):
        select_channel(args.channel)
    if args.command == "status":
        print("Shared Desktop client:", load("client") is not None)
        for profile in [args.channel] if args.channel else CHANNELS:
            select_channel(profile)
            print(f"Profile: {profile} ({CHANNELS[profile]['role']})")
            authorized = load("token") is not None
            print("Google authorization:", authorized)
            if authorized:
                creds, refreshed = _load_credentials()
                verify_channel(_service(creds))
                if refreshed:
                    save("token", json.loads(creds.to_json()))
    elif args.command == "import-client":
        save("client", read_desktop_client(args.file))
        print("Desktop client imported and encrypted. Original JSON remains at its source.")
    elif args.command == "auth":
        auth(open_browser=args.open_browser, timeout_seconds=args.timeout_seconds, client_file=args.client_file)
    else:
        upload(args)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("Stopped. No credentials printed.")
    except Exception as error:
        # Third-party exception strings may include credential-bearing URLs.
        print("Operation failed:", type(error).__name__, file=sys.stderr)
        if isinstance(error, (RuntimeError, FileNotFoundError)):
            print(str(error) if isinstance(error, RuntimeError) else "Required local file is missing.", file=sys.stderr)
        sys.exit(1)
