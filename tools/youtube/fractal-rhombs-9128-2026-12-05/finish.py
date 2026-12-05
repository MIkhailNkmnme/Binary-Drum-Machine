"""Finish this one requested film, verify it and publish on the authorised reserve channel."""
import argparse
import ctypes
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
API = HERE.parent / "api.py"
CHANNEL = "UCfSuKG2l-kwR5faL9TsStyg"


def main(folder, render_pid):
    status_path = folder / "production-status.json"
    stage = "waiting-for-render"

    def status(name, **values):
        nonlocal stage
        stage = name
        data = {"stage": stage, "pipelinePid": os.getpid(), "utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), **values}
        status_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(data, ensure_ascii=False), flush=True)

    def command(args, log_name):
        with (folder / log_name).open("w", encoding="utf-8") as log:
            subprocess.run([str(value) for value in args], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=True, creationflags=subprocess.CREATE_NO_WINDOW)

    # Release this temporary system-sleep inhibition on every exit path.
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.SetThreadExecutionState.argtypes = [ctypes.c_uint]
    kernel.SetThreadExecutionState.restype = ctypes.c_uint
    kernel.OpenProcess.argtypes = [ctypes.c_uint, ctypes.c_int, ctypes.c_uint]
    kernel.OpenProcess.restype = ctypes.c_void_p
    kernel.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint]
    kernel.CloseHandle.argtypes = [ctypes.c_void_p]
    kernel.SetThreadExecutionState(0x80000001)
    handle = kernel.OpenProcess(0x00100000, False, render_pid)
    try:
        status("waiting-for-render", renderPid=render_pid)
        manifest_path = folder / "render-manifest.json"
        deadline = time.monotonic() + 6 * 3600
        while not manifest_path.exists():
            if handle and kernel.WaitForSingleObject(handle, 0) == 0:
                raise RuntimeError("Renderer exited without completing its manifest.")
            if time.monotonic() > deadline:
                raise RuntimeError("Render deadline exceeded.")
            time.sleep(10)
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest["firstFrame"] != 0 or manifest["lastFrame"] != 9128 or manifest["frames"] != 9129:
            raise RuntimeError("Wrong requested frame interval.")
        native = folder / manifest["file"]
        wav = folder / "fractal-rhombs-level5-score.wav"
        video = folder / "fractal-rhombs-level5-0000-9128-with-music.mp4"
        output_scale = int(json.loads((folder / "queue-effective.json").read_text(encoding="utf-8"))["outputScale"])
        expected_width, expected_height = manifest["nativeWidth"] * output_scale, manifest["nativeHeight"] * output_scale
        status("synthesising-music")
        command([sys.executable, HERE / "score.py", folder / "score-features.json", wav], "score.log")
        status("encoding-mp4", width=expected_width, height=expected_height, frames=9129, durationSeconds=1205.028)
        command(["ffmpeg", "-hide_banner", "-n", "-i", native, "-i", wav,
                 "-map", "0:v:0", "-map", "1:a:0", "-vf", f"scale=iw*{output_scale}:ih*{output_scale}:flags=neighbor:out_color_matrix=bt709,format=yuv420p",
                 "-r", "250/33", "-fps_mode", "cfr", "-c:v", "libx264", "-preset", "fast", "-crf", "14",
                 "-threads", "2", "-g", "16", "-keyint_min", "16", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                 "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
                 "-t", "1205.028", "-movflags", "+faststart", "-metadata", "title=" + (HERE / "youtube-title.txt").read_text(encoding="utf-8").strip(),
                 "-stats_period", "10", "-progress", folder / "encode-progress.txt", video], "encode.log")
        status("verifying-local-video")
        probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(video)], text=True, creationflags=subprocess.CREATE_NO_WINDOW))
        v = next(item for item in probe["streams"] if item["codec_type"] == "video")
        a = next(item for item in probe["streams"] if item["codec_type"] == "audio")
        if (int(v["nb_frames"]) != 9129 or (v["width"], v["height"]) != (expected_width, expected_height)
                or v["avg_frame_rate"] != "250/33" or a["channels"] != 2
                or abs(float(probe["format"]["duration"]) - 1205.028) > 0.1):
            raise RuntimeError("Encoded media does not match the requested interval or timing.")
        command(["ffmpeg", "-v", "error", "-xerror", "-i", video, "-f", "null", "-"], "full-decode.log")
        with video.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        proof = {"file": video.name, "bytes": video.stat().st_size, "sha256": digest,
                 "frames": int(v["nb_frames"]), "firstFrame": 0, "lastFrame": 9128,
                 "width": v["width"], "height": v["height"], "fps": v["avg_frame_rate"],
                 "durationSeconds": float(probe["format"]["duration"]), "audioCodec": a["codec_name"],
                 "audioSampleRate": a["sample_rate"], "audioChannels": a["channels"], "fullDecode": "success"}
        (folder / "verified-manifest.json").write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
        status("waiting-for-first-youtube", **proof)
        previous_status = folder.parent / "fractal-9128-2026-12-05/production-status.json"
        previous_deadline = time.monotonic() + 6 * 3600
        while True:
            if previous_status.exists():
                try:
                    previous = json.loads(previous_status.read_text(encoding="utf-8"))
                    if previous.get("stage") == "complete":
                        break
                except json.JSONDecodeError:
                    pass
            if time.monotonic() > previous_deadline:
                raise RuntimeError("First film publication is not yet confirmed; second upload not attempted.")
            time.sleep(15)
        status("uploading-to-youtube", channel=CHANNEL, **proof)
        python_api = Path(os.environ["LOCALAPPDATA"]) / "Zerkalius/youtube-api-runtime/Scripts/python.exe"
        args = [python_api, "-u", API, "upload", "--channel", "binary", "--file", video,
                "--title", HERE / "youtube-title.txt", "--description", HERE / "youtube-description.txt", "--privacy", "public"]
        result = subprocess.run([str(value) for value in args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", creationflags=subprocess.CREATE_NO_WINDOW)
        (folder / "upload.log").write_text(result.stdout + result.stderr, encoding="utf-8")
        result.check_returncode()
        match = re.search(r"https://youtu\.be/([A-Za-z0-9_-]{11})", result.stdout)
        if not match:
            raise RuntimeError("Upload returned no video ID; inspect the receipt before any retry.")
        identifier = match.group(1)
        status("youtube-uploaded", videoId=identifier, url="https://youtu.be/" + identifier, channel=CHANNEL, **proof)
        # Read-only verification runs in the account's installed Google API runtime.
        verifier = HERE / "verify_youtube.py"
        command([python_api, verifier, identifier, folder / "youtube-status.json"], "youtube-verification.log")
        remote = json.loads((folder / "youtube-status.json").read_text(encoding="utf-8"))
        if remote.get("privacy") != "public" or remote.get("processingStatus") != "succeeded" or remote.get("channelId") != CHANNEL:
            raise RuntimeError("YouTube has not confirmed public successful processing on the reserve channel.")
        status("complete", videoId=identifier, url="https://youtu.be/" + identifier, channel=CHANNEL, **proof)
    except Exception as error:
        status("failed", failedStage=stage, errorType=type(error).__name__)
        raise
    finally:
        if handle:
            kernel.CloseHandle(handle)
        kernel.SetThreadExecutionState(0x80000000)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--render-pid", type=int, required=True)
    args = parser.parse_args()
    main(args.folder.resolve(), args.render_pid)
