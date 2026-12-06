"""Archive a verified movie in an existing GitHub release, splitting large files."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
from urllib.parse import quote

REPO = "MIkhailNkmnme/Binary-Drum-Machine"
ASSET_LIMIT = 2 * 1024 ** 3
PART_SIZE = 1024 ** 3
BLOCK_SIZE = 8 * 1024 ** 2


def api(suffix):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{suffix}"]))


def digest_file(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def matching_release(tag):
    releases = api("releases?per_page=50")
    return next(release for release in releases if release["tag_name"] == tag)


def upload_asset(tag, path, expected):
    for attempt in range(3):
        assets = api(f"releases/{matching_release(tag)['id']}/assets?per_page=100")
        asset = next((asset for asset in assets if asset["name"] == path.name), None)
        if asset:
            if asset["size"] != path.stat().st_size or asset["digest"] != "sha256:" + expected:
                raise RuntimeError(f"Existing asset differs: {path.name}")
            download_url = f"https://github.com/{REPO}/releases/download/{quote(tag, safe='')}/{quote(path.name)}"
            return {"file": path.name, "bytes": asset["size"], "digest": asset["digest"],
                    "url": download_url}
        if attempt == 2:
            break
        subprocess.run(["gh", "release", "upload", tag, "--repo", REPO, str(path)], check=False)
    raise RuntimeError(f"Asset upload was not verified: {path.name}")


def split_file(file, parts_dir, size):
    parts_dir.mkdir(exist_ok=True)
    with file.open("rb") as source:
        for number, offset in enumerate(range(0, size, PART_SIZE), 1):
            part = parts_dir / f"{file.name}.part{number:03d}"
            remaining = min(PART_SIZE, size - offset)
            checksum = hashlib.sha256()
            with part.open("wb") as target:
                while remaining:
                    block = source.read(min(BLOCK_SIZE, remaining))
                    if not block:
                        raise RuntimeError("Verified movie ended during archive creation.")
                    target.write(block)
                    checksum.update(block)
                    remaining -= len(block)
            yield part, checksum.hexdigest()


def archive(tag, folder, role):
    check = folder / ("verified-master.json" if role == "master" else "verified-manifest.json")
    data = json.loads(check.read_text(encoding="utf-8"))
    proof = data if role == "master" else data["youtube"]
    if role == "master" and not proof.get("pixelVerification"):
        raise RuntimeError("The RGB frames haven't been verified.")
    if role == "youtube" and proof.get("fullDecode") != "success":
        raise RuntimeError("The upload copy hasn't been verified.")
    file = folder / proof["file"]
    size = file.stat().st_size
    digest = digest_file(file)
    if size != proof["bytes"] or digest != proof["sha256"]:
        raise RuntimeError("Verified movie changed before archiving.")
    multipart = size >= ASSET_LIMIT
    parts = split_file(file, folder / "archive-parts", size) if multipart else [(file, digest)]
    result = {"file": file.name, "bytes": size, "digest": "sha256:" + digest,
              "multipart": multipart, "parts": []}
    for part, part_digest in parts:
        asset = upload_asset(tag, part, part_digest)
        print(f"Verified {part.name}", flush=True)
        result["parts"].append(asset)
    if multipart:
        index = folder / (file.name + ".parts.json")
        index.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
        result["manifest"] = upload_asset(tag, index, digest_file(index))
    (folder / f"{role}-release-proof.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("folder", type=Path)
    parser.add_argument("role", choices=("master", "youtube"))
    args = parser.parse_args()
    archive(args.tag, args.folder, args.role)
