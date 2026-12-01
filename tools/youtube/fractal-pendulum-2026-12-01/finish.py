"""v0.002: verify the requested movie and publish its lossless master."""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import subprocess
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[3]
SOURCE = Path(__file__).resolve().parent
REPO = "MIkhailNkmnme/Binary-Drum-Machine"


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def credential():
    result = subprocess.run(
        ["git", "credential", "fill"], cwd=ROOT,
        input="protocol=https\nhost=github.com\n\n", capture_output=True,
        text=True, check=True, env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
    fields = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
    if not fields.get("password"):
        raise RuntimeError("GitHub publishing credential is unavailable")
    return "Bearer " + fields["password"]


def api(route, auth, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    request = urllib.request.Request("https://api.github.com/repos/" + REPO + route, data=data,
                                     headers={"Authorization": auth, "Accept": "application/vnd.github+json",
                                              "User-Agent": "Zerkalius-video-publication"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def release(file, manifest):
    if file.stat().st_size >= 2 * 1024 ** 3:
        raise RuntimeError("Master exceeds the GitHub Release asset size limit")
    auth = credential()
    tag = "fractal-pendulum-4096-2026-12-01"
    try:
        item = api("/releases/tags/" + tag, auth)
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        item = api("/releases", auth, {
            "tag_name": tag, "target_commitish": manifest["sourceCommit"],
            "name": "Fractal Pendulum · Level 3 · 4096 frames · 5 fps",
            "body": "4096 exact computed frames 0–4095, 5 fps, 819.2 seconds, 4094×2048. "
                    "PNG RGB in MOV, lossless, integer 2× scaling, no audio. "
                    "Source: tools/youtube/fractal-pendulum-2026-12-01. "
                    "Hub: https://1001100.online/?preset=fractal",
            "draft": False, "prerelease": False})
    for asset in item.get("assets", []):
        if asset["name"] == file.name:
            if asset["size"] != file.stat().st_size:
                raise RuntimeError("An existing release asset has a different size")
            return {"release": item["html_url"], "download": asset["browser_download_url"]}
    url = urllib.parse.urlsplit(item["upload_url"].split("{")[0] + "?" + urllib.parse.urlencode({"name": file.name}))
    if url.scheme != "https" or url.hostname != "uploads.github.com":
        raise RuntimeError("Unexpected GitHub asset upload destination")
    connection = http.client.HTTPSConnection(url.hostname, timeout=60)
    connection.putrequest("POST", url.path + "?" + url.query)
    for name, value in {"Authorization": auth, "User-Agent": "Zerkalius-video-publication",
                        "Content-Type": "video/quicktime", "Content-Length": str(file.stat().st_size)}.items():
        connection.putheader(name, value)
    connection.endheaders()
    sent = 0
    with file.open("rb") as stream:
        for chunk in iter(lambda: stream.read(4 * 1024 * 1024), b""):
            connection.send(chunk)
            sent += len(chunk)
            if sent % (64 * 1024 * 1024) == 0:
                print(json.dumps({"releaseUploadBytes": sent, "total": file.stat().st_size}), flush=True)
    response = connection.getresponse()
    payload = json.loads(response.read())
    connection.close()
    if response.status != 201:
        raise RuntimeError("Release upload failed with HTTP " + str(response.status))
    return {"release": item["html_url"], "download": payload["browser_download_url"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movie", type=Path)
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    file = args.movie.resolve()
    manifest = json.loads((file.parent / "render-manifest.json").read_text(encoding="utf-8"))
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt", "-of", "json", str(file)]))
    stream = probe["streams"][0]
    if (len(probe["streams"]) != 1 or stream["codec_name"] != "png" or
            [stream["width"], stream["height"]] != [4094, 2048] or
            stream["r_frame_rate"] != "5/1" or int(stream["nb_frames"]) != 4096 or
            abs(float(probe["format"]["duration"]) - 819.2) > .001):
        raise RuntimeError("Movie metadata does not match the requested output")
    print("Decoding all 4096 frames of the lossless master", flush=True)
    subprocess.run(["ffmpeg", "-v", "error", "-err_detect", "explode", "-i", str(file),
                    "-map", "0:v:0", "-f", "null", "-"], check=True)
    verified = []
    for sample in manifest["samples"]:
        if sample["frame"] not in [0, 1205, 4095]:
            continue
        rgba = subprocess.check_output([
            "ffmpeg", "-v", "error", "-ss", str(sample["frame"] / 5), "-i", str(file),
            "-vf", "scale=2047:1024:flags=neighbor", "-frames:v", "1", "-pix_fmt", "rgba", "-f", "rawvideo", "-"])
        if hashlib.sha256(rgba).hexdigest() != sample["rgbaSha256"]:
            raise RuntimeError("Decoded source pixels differ at frame " + str(sample["frame"]))
        verified.append(sample["frame"])
    with file.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    manifest.update(sha256=digest, probe=probe, fullDecode=True, exactSourceFrames=verified,
                    sourceCommit=subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip())
    # Do not publish local absolute paths as part of the public recipe.
    manifest["ffmpegArguments"][-1] = file.name
    write_json(file.parent / "verified-manifest.json", manifest)
    write_json(SOURCE / "manifest.json", manifest)
    print(json.dumps({"verified": True, "sha256": digest, "bytes": file.stat().st_size}), flush=True)
    if args.publish:
        manifest["publication"] = release(file, manifest)
        write_json(file.parent / "verified-manifest.json", manifest)
        write_json(SOURCE / "manifest.json", manifest)
        print(json.dumps(manifest["publication"]), flush=True)


if __name__ == "__main__":
    main()
