"""Verify archived GitHub Release assets against their local SHA-256."""
import argparse
import importlib.util
import json
from pathlib import Path

recipes = Path(__file__).resolve().parent.parent / "romb-orange-xor-4096-2026-12-06"
spec = importlib.util.spec_from_file_location("archive_recipes", recipes / "archive.py")
recipes = importlib.util.module_from_spec(spec)
spec.loader.exec_module(recipes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("work", type=Path)
    args = parser.parse_args()
    results = []
    for role in ("youtube", "master"):
        proof = json.loads((args.work / f"{role}-proof.json").read_text(encoding="utf-8"))
        source = args.work / proof["file"]
        if source.stat().st_size != proof["bytes"] or recipes.digest_file(source) != proof["sha256"]:
            raise RuntimeError(f"Verified source changed: {source.name}")
        split = proof["bytes"] >= recipes.ASSET_LIMIT
        parts = recipes.split_file(source, args.work / "archive-parts", proof["bytes"]) if split else [(source, proof["sha256"])]
        result = {**proof, "parts": []}
        for part, checksum in parts:
            result["parts"].append(recipes.upload_asset(args.tag, part, checksum))
            print("Verified", part.name, flush=True)
        if split:
            index = args.work / (source.name + ".parts.json")
            index.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
            result["manifest"] = recipes.upload_asset(args.tag, index, recipes.digest_file(index))
        results.append(result)
    preview = args.work / "frame-0050-4k.png"
    results.append(recipes.upload_asset(args.tag, preview, recipes.digest_file(preview)))
    (args.work / "archive-proof.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
