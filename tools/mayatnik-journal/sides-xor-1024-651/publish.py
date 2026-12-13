"""Assemble the computed segments, save the MP4 manifests and publish via Releases."""
from pathlib import Path
import hashlib
import http.client
import json
import os
import subprocess
import sys
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit

FIRST = int(os.getenv("XOR_SCENE", "651"))
if FIRST not in (651, 1093):
    raise ValueError("Unknown XOR scene")
SECOND = FIRST == 1093
LAST = FIRST + 4095 * 2
HEIGHT = 1418 if SECOND else 1056
HERE = Path(__file__).resolve().parent.parent / f"sides-xor-1024-{FIRST}"
ROOT = HERE.parents[2]
OUT = Path(os.getenv("VIDEO_OUTPUT", ROOT.parent / "archive/renders" / HERE.name))
FFMPEG = os.getenv("FFMPEG", str(Path(os.environ.get("LOCALAPPDATA", ".")) /
    "Zerkalius/ffmpeg-runtime/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v7.1.exe"))
REPO = "MIkhailNkmnme/Binary-Drum-Machine"
TAG = f"sides-xor-{FIRST}-5fps-2026-12-13"
BASE = f"sides-xor-{FIRST}-4096-5fps"
MOVIE = OUT / (BASE + ".mp4")
MASTER = OUT / (BASE + "-master.mp4")
FILES = [OUT / ("part-%d.mp4" % i) for i in range(4)]
RESULT = HERE / "results.json"

def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def info(file):
    return dict(name=file.name, bytes=file.stat().st_size, sha256=digest(file))

def merge():
    parts = []
    for i, file in enumerate(FILES):
        status = json.loads((OUT / f"status-{i}.json").read_text())
        if (status["written"] != 1024 or status["first"] != FIRST+2048*i
                or status["at"] != FIRST+2048*(i+1)-2 or not file.is_file()
                or bool(status.get("recolor")) != (SECOND and i>=2)):
            raise RuntimeError("Incomplete segment " + str(i))
        parts.append(dict(first=status["first"], last=status["at"], count=status["written"], **info(file)))
    listing = OUT / "segments.txt"
    listing.write_text("".join(f"file '{p.name}'\n" for p in FILES), encoding="ascii")
    def encode(source, dest, args):
        temp = dest.with_suffix(".tmp.mp4")
        progress = dest.with_suffix(".progress")
        if dest.exists():
            if any(file.stat().st_mtime > dest.stat().st_mtime for file in FILES):
                raise RuntimeError("Stale MP4, use a fresh VIDEO_OUTPUT")
            if "frame=4096" not in progress.read_text().splitlines():
                raise RuntimeError("Incomplete MP4")
            return
        subprocess.run([FFMPEG, "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
            "-stats_period", "4", "-progress", str(progress), *source, "-map", "0:v", "-an",
            *args, "-video_track_timescale", "10000", "-movflags", "+faststart", str(temp)], check=True)
        if "frame=4096" not in progress.read_text().splitlines():
            raise RuntimeError("Incomplete MP4 stream")
        temp.rename(dest)
    encode(["-f","concat","-safe","1","-i",str(listing)], MASTER, ["-c:v","copy"])
    # One native cell per output pixel, with no interpolation across bit boundaries.
    # Capping the bitrate keeps the unbroken film within the release asset limit.
    encode(["-threads","2","-filter_threads","1","-i",str(MASTER)], MOVIE, [
        "-vf",f"scale=1024:{HEIGHT}:flags=area,format=yuv420p","-c:v","libx264","-threads","3",
        "-preset","veryfast","-crf","16","-maxrate","14M","-bufsize","28M","-g","25",
        "-colorspace","bt709","-color_trc","bt709","-color_primaries","bt709"])
    result = dict(sceneSha256=digest(HERE/"scene.json"),engine="1d4ebd49ec1a32256e3b71fe8ae378d8dbc7a627",
        first=FIRST,last=LAST,step=2,frameCount=4096,fps=5,durationSeconds=819.2,audio=False,
        master=dict(width=2048,height=HEIGHT*2,**info(MASTER)),video=dict(width=1024,height=HEIGHT,**info(MOVIE)),
        segments=parts,ffmpeg=subprocess.check_output([FFMPEG,"-version"],text=True).splitlines()[0])
    if SECOND:
        result["colorChange"]=dict(sceneSha256=digest(HERE/"color-scene.json"),firstFrame=2049,
            atSeconds=409.6,fieldFrame=5189,settings=["bitPalette","fieldBackground"])
    RESULT.write_text(json.dumps(result, indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result))

def publish(parts_only=False):
    if parts_only:
        result=dict(segments=[])
    else:
        result=json.loads(RESULT.read_text(encoding="utf-8"))
        if result["frameCount"] != 4096 or result["first"]!=FIRST or result["video"]["sha256"] != digest(MOVIE):
            raise RuntimeError("Unexpected movie")
    credential=subprocess.run(["git","-c","credential.interactive=false","credential","fill"],
        input=f"protocol=https\nhost=github.com\npath={REPO}.git\n\n", cwd=ROOT,
        env=dict(os.environ,GIT_TERMINAL_PROMPT="0"), text=True,capture_output=True)
    token=next((line.partition("=")[2] for line in credential.stdout.splitlines() if line.startswith("password=")), None)
    if credential.returncode or not token:
        raise RuntimeError("Git credential unavailable")
    headers={"Authorization":"Bearer "+token, "User-Agent":"ZerkaliusSideFilm", "Accept":"application/vnd.github+json"}
    def api(path, body=None, method=None):
        req=Request("https://api.github.com/repos/"+REPO+path, headers=headers, method=method,
            data=None if body is None else json.dumps(body).encode())
        with urlopen(req,timeout=90) as response:
            return json.load(response)
    change=" На отметке 6:49,6 меняются цвет нуля и фон." if SECOND else ""
    details=dict(name=f"СтороныЧерёд · XOR · {FIRST} · 4096 кадров · 5 кадров/с",
        body=(f"Сцена N1024. Кадры маятника с {FIRST} по {LAST}, шаг 2. 4096 кадров видео за 13 минут 39,2 секунды. "
              f"Без звука и интерфейса.{change}\n\n[Исходная сцена и способ расчёта](https://github.com/"
              f"{REPO}/tree/main/tools/mayatnik-journal/{HERE.name})\n\n"
              f"Файл {MOVIE.name} содержит весь ролик. Четыре части мастера 2048 × {HEIGHT*2} идут от part-0 до part-3."),
        make_latest="false")
    try:
        release=api("/releases/tags/"+TAG)
    except HTTPError as error:
        if error.code!=404: raise
        revision=subprocess.check_output(["git","log","-1","--format=%H","--",str(HERE/"color-scene.json" if SECOND else HERE/"scene.json")],cwd=ROOT,text=True).strip()
        if len(revision)!=40: raise RuntimeError("Publish the source scene first")
        release=api("/releases",dict(tag_name=TAG,target_commitish=revision,**details))
    target=urlsplit(release["upload_url"].split("{")[0])
    if target.scheme!="https" or target.hostname!="uploads.github.com":
        raise RuntimeError("Unexpected release host")
    def upload(file, meta):
        if file.stat().st_size>=2**31 or file.stat().st_size!=meta["bytes"]:
            raise RuntimeError("Invalid asset size "+file.name)
        for attempt in range(3):
            assets=api("/releases/%d/assets?per_page=100"%release["id"])
            asset=next((a for a in assets if a["name"]==file.name),None)
            if asset and asset["state"]=="starter" and not asset["size"]:
                # Only clear an empty, failed upload for our own file.
                req=Request("https://api.github.com/repos/"+REPO+"/releases/assets/"+str(asset["id"]),
                    method="DELETE",headers=headers)
                with urlopen(req,timeout=30): pass
                asset=None
            if not asset:
                conn=http.client.HTTPSConnection(target.hostname,timeout=600)
                try:
                    conn.putrequest("POST",target.path+"?"+urlencode({"name":file.name}))
                    for key,value in headers.items():conn.putheader(key,value)
                    conn.putheader("Content-Type","video/mp4")
                    conn.putheader("Content-Length",str(meta["bytes"]))
                    conn.endheaders()
                    sent=0
                    with file.open("rb") as stream:
                        while buf:=stream.read(1024*1024):
                            conn.send(buf)
                            sent+=len(buf)
                            if sent%(128*1024*1024)==0: print(file.name,sent,flush=True)
                    response=conn.getresponse()
                    if response.status!=201: raise OSError("HTTP "+str(response.status))
                    asset=json.loads(response.read())
                except (OSError,http.client.HTTPException):
                    if attempt==2: raise
                    time.sleep(5)
                    continue
                finally: conn.close()
            if asset["size"]!=meta["bytes"] or asset.get("digest")!="sha256:"+meta["sha256"]:
                raise RuntimeError("Remote asset mismatch "+file.name)
            meta["url"]=asset["browser_download_url"]
            if not parts_only:
                RESULT.write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
            print(meta["url"],flush=True)
            break
    result["release"]=release["html_url"]
    if parts_only:
        for i,f in enumerate(FILES):
            if not f.is_file(): continue
            status=json.loads((OUT / f"status-{i}.json").read_text())
            if (status["written"]==1024 and status["first"]==FIRST+i*2048
                    and bool(status.get("recolor"))==(SECOND and i>=2)):
                upload(f,info(f))
        return
    upload(MOVIE,result["video"])
    for f,m in zip(FILES,result["segments"]): upload(f,m)

if __name__=="__main__":
    if sys.argv[1:]==["merge"]: merge()
    elif sys.argv[1:]==["publish"]: publish()
    elif sys.argv[1:]==["parts"]: publish(parts_only=True)
    else: raise SystemExit("publish.py merge | parts | publish")
