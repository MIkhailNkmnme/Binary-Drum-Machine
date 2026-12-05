"""One-off continuation of the authorised video task; not a recurring automation."""
import ctypes
import json
from pathlib import Path
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUTPUT = Path.home() / "Downloads/fractal-rhombs-9128-2026-12-05"
RUNTIME = ROOT.parent / "_scratch/fractal-video-runtime-20261201"
OUTPUT.mkdir(parents=True, exist_ok=True)


def status(stage, **values):
    import os
    data = {"stage": stage, "queuePid": os.getpid(),
            "utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), **values}
    (OUTPUT / "queue-status.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(data), flush=True)


def main():
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.SetThreadExecutionState.argtypes = [ctypes.c_uint]
    kernel.SetThreadExecutionState.restype = ctypes.c_uint
    kernel.SetThreadExecutionState(0x80000001)
    try:
        initial=json.loads((HERE / "queue.json").read_text(encoding="utf-8"))
        status("queued-waiting-for-first-render", layout=initial["layoutChoice"])
        deadline = time.monotonic() + 6 * 3600
        while True:
            try:
                plan = json.loads((HERE / "queue.json").read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                time.sleep(1)
                continue
            previous = OUTPUT.parent / plan["previousFolder"] / "render-manifest.json"
            if previous.exists() and plan["layoutChoice"] in plan["allowedChoices"]:
                try:
                    previous_manifest=json.loads(previous.read_text(encoding="utf-8"))
                    if previous_manifest.get("frames")==9129 and previous_manifest.get("lastFrame")==9128:
                        break
                except json.JSONDecodeError:
                    pass
            if time.monotonic() > deadline:
                raise RuntimeError("First render or second layout has not been confirmed.")
            time.sleep(15)
        choice = plan["layoutChoice"]
        scene = json.loads((HERE / "original-scene.json").read_text(encoding="utf-8"))
        if choice != "two":
            scene["settings"]["cornerRhombBlend"] = choice
        (HERE / "scene.json").write_text(json.dumps(scene, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        engine = plan["engineForTwo"] if choice == "two" else plan["engineForThree"]
        effective = {**plan, "layoutChoice": choice, "engineCommit": engine, "state": "rendering"}
        (OUTPUT / "queue-effective.json").write_text(json.dumps(effective, indent=2) + "\n", encoding="utf-8")
        description = (HERE / "youtube-description-template.txt").read_text(encoding="utf-8")
        layout = "Два ромба из четырёх выборок, точно как в исходной ссылке." if choice == "two" else (
            "Три ромба: два исходных по краям, между ними их побитовое " + choice.upper() + ".")
        (HERE / "youtube-description.txt").write_text(description.replace("{{LAYOUT}}", layout), encoding="utf-8")
        with (OUTPUT / "render.log").open("w", encoding="utf-8") as render_log:
            renderer = subprocess.Popen(["node", str(HERE / "render.cjs"), "--runtime", str(RUNTIME),
                "--output", str(OUTPUT / "fractal-rhombs-level5-0000-9128-lossless.mkv"),
                "--fps", plan["fps"], "--scale", "1", "--engine-commit", engine],
                cwd=ROOT, stdout=render_log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW)
            with (OUTPUT / "pipeline.log").open("w", encoding="utf-8") as pipe_log, (OUTPUT / "pipeline-error.log").open("w", encoding="utf-8") as pipe_error:
                finisher = subprocess.Popen([sys.executable, "-u", str(HERE / "finish.py"), str(OUTPUT),
                    "--render-pid", str(renderer.pid)], cwd=ROOT, stdout=pipe_log, stderr=pipe_error,
                    creationflags=subprocess.CREATE_NO_WINDOW)
                status("rendering", renderPid=renderer.pid, pipelinePid=finisher.pid, layout=choice, engineCommit=engine)
                if renderer.wait() != 0:
                    raise RuntimeError("Second render failed; inspect render.log.")
                status("finishing", pipelinePid=finisher.pid, layout=choice)
                if finisher.wait() != 0:
                    raise RuntimeError("Second finishing pipeline failed; inspect its status and logs.")
        result = json.loads((OUTPUT / "production-status.json").read_text(encoding="utf-8"))
        if result.get("stage") != "complete":
            raise RuntimeError("Second YouTube publication is not confirmed.")
        status("complete", url=result["url"], layout=choice)
    except Exception as error:
        status("failed", errorType=type(error).__name__)
        raise
    finally:
        kernel.SetThreadExecutionState(0x80000000)


if __name__ == "__main__":
    main()
