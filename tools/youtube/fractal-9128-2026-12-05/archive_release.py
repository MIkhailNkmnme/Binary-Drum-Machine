"""Archive the verified requested MP4 in its project GitHub Release. No credentials printed."""
import hashlib
import http.client
import json
from pathlib import Path
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

REPOSITORY = "MIkhailNkmnme/Binary-Drum-Machine"
TAG = "fractal-9128-music-2026-12-05"
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def main(folder):
    verified = json.loads((folder / "verified-manifest.json").read_text(encoding="utf-8"))
    file = folder / verified["file"]
    if verified.get("fullDecode") != "success" or verified.get("frames") != 9129:
        raise RuntimeError("Archive only the fully decoded requested video.")
    with file.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    if digest != verified["sha256"]:
        raise RuntimeError("Verified MP4 changed.")
    process = subprocess.run(["git", "credential", "fill"], cwd=ROOT,
                             input="protocol=https\nhost=github.com\n\n", capture_output=True, text=True)
    if process.returncode:
        raise RuntimeError("Project GitHub credentials are unavailable.")
    credential = dict(line.split("=", 1) for line in process.stdout.splitlines() if "=" in line)
    token = credential.get("password")
    if not token:
        raise RuntimeError("Project GitHub credentials are unavailable.")

    def request(path, data=None):
        body = None if data is None else json.dumps(data, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request("https://api.github.com/repos/" + REPOSITORY + path, data=body,
                                     headers={"Authorization": "Bearer " + token, "User-Agent": "Zerkalius-film-archive",
                                              "Accept": "application/vnd.github+json", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=60) as response:
            return json.load(response)

    try:
        release = request("/releases/tags/" + TAG)
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        release = request("/releases", {"tag_name": TAG, "target_commitish": "main",
                           "name": "Фрактальный Маятник · 0–9128 · собственная музыка",
                           "body": "Заказ владельца 5 декабря 2026. Все 9129 состояний, 4094×2048, 250/33 кадра/с, 20:05.028. "
                                   "Процедурная музыка из битов, без внешних аудиозаписей. "
                                   "Исходная сцена, способ построения, рендер, синтез и проверки: "
                                   "https://github.com/" + REPOSITORY + "/tree/main/tools/youtube/fractal-9128-2026-12-05",
                           "draft": False, "prerelease": False})
    assets = request("/releases/" + str(release["id"]) + "/assets")
    asset = next((item for item in assets if item["name"] == file.name), None)
    if asset:
        if asset.get("size") != file.stat().st_size or asset.get("digest") != "sha256:" + digest:
            raise RuntimeError("An existing archive asset differs; do not replace it silently.")
    else:
        target = urllib.parse.urlsplit(release["upload_url"].split("{", 1)[0])
        if target.hostname != "uploads.github.com" or target.scheme != "https":
            raise RuntimeError("Unexpected GitHub upload host.")
        connection = http.client.HTTPSConnection(target.hostname, timeout=180)
        path = target.path + "?" + urllib.parse.urlencode({"name": file.name})
        connection.putrequest("POST", path)
        connection.putheader("Authorization", "Bearer " + token)
        connection.putheader("User-Agent", "Zerkalius-film-archive")
        connection.putheader("Content-Type", "video/mp4")
        connection.putheader("Content-Length", str(file.stat().st_size))
        connection.endheaders()
        sent, reported = 0, -1
        with file.open("rb") as stream:
            while chunk := stream.read(2 * 1024 * 1024):
                connection.send(chunk)
                sent += len(chunk)
                progress = int(sent / file.stat().st_size * 10)
                if progress != reported:
                    print("Archive upload", progress * 10, "%", flush=True)
                    reported = progress
        response = connection.getresponse()
        asset = json.loads(response.read())
        if response.status != 201:
            raise RuntimeError("GitHub rejected the archive upload: HTTP " + str(response.status))
        if asset.get("size") != file.stat().st_size or asset.get("digest") != "sha256:" + digest:
            raise RuntimeError("GitHub has not confirmed the archive digest.")
    proof = {"release": release["html_url"], "assetId": asset["id"], "file": asset["name"],
             "bytes": asset["size"], "digest": asset.get("digest"), "download": asset["browser_download_url"]}
    (folder / "release-proof.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(proof), flush=True)


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]).resolve())
    except Exception as error:
        print("Archive failed:", type(error).__name__, file=sys.stderr)
        sys.exit(1)
