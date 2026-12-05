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
TAG = "fractal-rhombs-9128-music-2026-12-05"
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
                           "name": "Три ромба · Центральный XOR · 0–9128",
                           "body": "Заказ владельца 5 декабря 2026. Три ромба с центральным XOR; поле построено по XNOR. "
                                   "Все 9129 состояний, 250/33 кадра/с, 20:05.028. "
                                   "Процедурная музыка из битов, без внешних аудиозаписей. "
                                   "Исходная сцена, способ построения, рендер, синтез и проверки: "
                                   "https://github.com/" + REPOSITORY + "/tree/main/tools/youtube/fractal-rhombs-9128-2026-12-05",
                           "draft": False, "prerelease": False})
    assets = request("/releases/" + str(release["id"]) + "/assets")
    def upload(source, name, offset, size, expected_digest):
        asset = next((item for item in assets if item["name"] == name), None)
        if asset:
            if asset.get("size") != size or asset.get("digest") != "sha256:" + expected_digest:
                raise RuntimeError("An existing archive asset differs; do not replace it silently.")
            return asset
        target = urllib.parse.urlsplit(release["upload_url"].split("{", 1)[0])
        if target.hostname != "uploads.github.com" or target.scheme != "https":
            raise RuntimeError("Unexpected GitHub upload host.")
        connection = http.client.HTTPSConnection(target.hostname, timeout=180)
        path = target.path + "?" + urllib.parse.urlencode({"name": name})
        connection.putrequest("POST", path)
        connection.putheader("Authorization", "Bearer " + token)
        connection.putheader("User-Agent", "Zerkalius-film-archive")
        connection.putheader("Content-Type", "application/octet-stream")
        connection.putheader("Content-Length", str(size))
        connection.endheaders()
        sent, reported = 0, -1
        with source.open("rb") as stream:
            stream.seek(offset)
            while sent < size:
                chunk = stream.read(min(2 * 1024 * 1024, size - sent))
                if not chunk:
                    raise RuntimeError("Archive source ended prematurely.")
                connection.send(chunk)
                sent += len(chunk)
                progress = int(sent / size * 10)
                if progress != reported:
                    print(name, progress * 10, "%", flush=True)
                    reported = progress
        response = connection.getresponse()
        asset = json.loads(response.read())
        connection.close()
        if response.status != 201:
            raise RuntimeError("GitHub rejected the archive upload: HTTP " + str(response.status))
        if asset.get("size") != size or asset.get("digest") != "sha256:" + expected_digest:
            raise RuntimeError("GitHub has not confirmed the archive digest.")
        return asset

    # GitHub limits each release asset to 2 GiB. Preserve the exact MP4 bytes in
    # ordered raw parts when necessary; joining parts restores the verified file.
    limit = 1900 * 1024 * 1024
    file_size = file.stat().st_size
    multipart = file_size > limit
    plans = []
    with file.open("rb") as stream:
        for number, offset in enumerate(range(0, file_size, limit), start=1):
            size = min(limit, file_size - offset)
            if multipart:
                part_hash = hashlib.sha256()
                remaining = size
                while remaining:
                    block = stream.read(min(2 * 1024 * 1024, remaining))
                    if not block:
                        raise RuntimeError("Archive source ended while hashing.")
                    part_hash.update(block)
                    remaining -= len(block)
                part_digest = part_hash.hexdigest()
            else:
                part_digest = digest
            name = file.name + f".part{number:03d}" if multipart else file.name
            plans.append((name, offset, size, part_digest))
    uploaded = []
    for name, offset, size, part_digest in plans:
        asset = upload(file, name, offset, size, part_digest)
        uploaded.append({"assetId": asset["id"], "file": name, "bytes": size,
                         "digest": asset["digest"], "download": asset["browser_download_url"]})
    proof = {"release": release["html_url"], "file": file.name, "bytes": file_size,
             "digest": "sha256:" + digest, "multipart": multipart, "parts": uploaded}
    if multipart:
        manifest = folder / "archive-manifest.json"
        manifest.write_text(json.dumps(proof, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        manifest_digest = hashlib.sha256(manifest.read_bytes()).hexdigest()
        asset = upload(manifest, manifest.name, 0, manifest.stat().st_size, manifest_digest)
        proof["manifest"] = asset["browser_download_url"]
    else:
        proof["download"] = uploaded[0]["download"]
    (folder / "release-proof.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(proof), flush=True)


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]).resolve())
    except Exception as error:
        print("Archive failed:", type(error).__name__, file=sys.stderr)
        sys.exit(1)
