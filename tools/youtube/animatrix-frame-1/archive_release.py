"""Package the two frame-1 MP4s and verify their public GitHub Release bytes."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
from urllib.request import Request, urlopen


CHUNK = 4 * 1024 * 1024
PART_LIMIT = 1_900_000_000
EDITION = Path(__file__).resolve().parent
TAG = "animatrix-frame-1-20261211"
BASE = "https://github.com/MIkhailNkmnme/Binary-Drum-Machine/releases/download/" + TAG + "/"


def file_hash(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def prepare(builds, output):
    output.mkdir(parents=True, exist_ok=True)
    entries = []
    for rows in (512, 1024):
        directory = builds / f"animatrix-N{rows}"
        repo_dir = EDITION if rows == 512 else EDITION.with_name("animatrix-frame-1-1024")
        cycle = json.loads((repo_dir / "results/cycle.json").read_text(encoding="utf-8-sig"))
        report = json.loads((directory / "render.json").read_text(encoding="utf-8-sig"))
        last = cycle["video"]["last"]
        name = f"animatrix-frame-1{'-1024' if rows == 1024 else ''}-passes-1-{last}-4k.mp4"
        movie = directory / name
        if (report["file"] != name or report["sourceSHA256"] != cycle["nativeField"]["sha256"] or
                report["cycle"] != cycle["cycle"] or report["nativeWidth"] != rows * 2 - 1 or
                report["frames"] != last or report["fps"] != 3 or report["audioStreams"] != 0 or
                (report["width"], report["height"]) != (4096, 2160) or
                movie.stat().st_size != report["bytes"] or file_hash(movie) != report["sha256"]):
            raise ValueError(f"Archive differs from N{rows} source or render report")
        local_report = repo_dir / "results/render.json"
        if local_report.exists():
            local = json.loads(local_report.read_text(encoding="utf-8-sig"))
            if report["witnesses"] != local["witnesses"]:
                raise ValueError(f"N{rows} native frame hashes differ from the local render")
            report["localVideoSha256"] = local["sha256"]
        parts = []
        if report["bytes"] < 2**31:
            shutil.move(movie, output / name)
            parts.append({"name": name, "bytes": report["bytes"], "sha256": report["sha256"]})
        else:
            with movie.open("rb") as source:
                while source.tell() < report["bytes"]:
                    part_name = f"{name}.part-{len(parts) + 1:03d}"
                    digest, size = hashlib.sha256(), 0
                    with (output / part_name).open("wb") as part:
                        while size < PART_LIMIT:
                            data = source.read(min(CHUNK, PART_LIMIT - size))
                            if not data:
                                break
                            part.write(data)
                            digest.update(data)
                            size += len(data)
                    parts.append({"name": part_name, "bytes": size, "sha256": digest.hexdigest()})
            movie.unlink()
        entries.append({"rows": rows, "video": report, "parts": parts})
    (output / "manifest.json").write_text(json.dumps({"tag": TAG, "editions": entries},
                                          ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def verify(output):
    manifest = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
    for entry in manifest["editions"]:
        combined = hashlib.sha256()
        for part in entry["parts"]:
            digest, size = hashlib.sha256(), 0
            request = Request(BASE + part["name"], headers={"User-Agent": "Zerkalius-Release-Delivery"})
            with urlopen(request, timeout=240) as response:
                while data := response.read(CHUNK):
                    digest.update(data)
                    combined.update(data)
                    size += len(data)
            if size != part["bytes"] or digest.hexdigest() != part["sha256"]:
                raise ValueError("Public asset mismatch: " + part["name"])
        if combined.hexdigest() != entry["video"]["sha256"]:
            raise ValueError("Joined public MP4 differs from the archive")
        print(entry["video"]["file"], combined.hexdigest(), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["prepare", "verify"])
    parser.add_argument("--builds", type=Path, default=Path("builds"))
    parser.add_argument("--output", type=Path, default=Path("release"))
    args = parser.parse_args()
    if args.action == "prepare":
        prepare(args.builds, args.output)
    else:
        verify(args.output)
