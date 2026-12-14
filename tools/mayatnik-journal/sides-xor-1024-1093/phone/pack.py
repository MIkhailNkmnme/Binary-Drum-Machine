"""Build a portable album and publish its original wallpapers in a GitHub release."""
from pathlib import Path
import csv
import hashlib
import json
import mimetypes
import os
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile, ZIP_STORED

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
OUT=Path(os.getenv('PHONE_OUTPUT',ROOT.parent/'archive/renders/sides-xor-1024-1093/phone'))
TAG='xor-1093-phone-100-2026-12-14'
SIGNED='--signed' in sys.argv
if SIGNED:
    sys.argv.remove('--signed')
    OUT=OUT/'signed'
    TAG+='-signed'
REPO='MIkhailNkmnme/Binary-Drum-Machine'
API=f'https://api.github.com/repos/{REPO}/releases'
ZIP=OUT/('XOR-1093-100-Signed.zip' if SIGNED else 'XOR-1093-100-Wallpapers.zip')
SHEETS=[OUT/'overview.jpg']+[OUT/f'plate-{i}.jpg' for i in range(1,5)]
catalog=HERE/('signed.csv' if SIGNED else 'catalog.csv')
with catalog.open(encoding='utf8') as stream:
    rows=list(csv.reader(stream,delimiter=';'))[1:]
images=[OUT/'PNG'/row[0] for row in rows]

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def pack():
    if len(rows)!=100 or len(set(r[1] for r in rows))!=100:
        raise ValueError("100 distinct frames required")
    with ZipFile(ZIP,'w',ZIP_STORED) as archive:
        for file,row in zip(images,rows):
            data=file.read_bytes()
            if hashlib.sha256(data).hexdigest()!=row[-1] or data[16:24]!=bytes.fromhex("0000043800000960"):
                raise ValueError(file.name)
            archive.writestr("PNG/"+file.name,data)
        for file in SHEETS:
            archive.write(file,file.name)
        (OUT/'catalog.csv').write_bytes(catalog.read_bytes())
        page='<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Зеркалиус · 1001100.online</title><style>body{background:#101419;color:white;font:16px system-ui}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px}a{color:#aff}img{width:100%}</style><h1>Зеркалиус · 1001100.online</h1><main>'
        for i,row in enumerate(rows,1):
            page+=f'<a href="PNG/{row[0]}"><img loading="lazy" src="PNG/{row[0]}">{i:03} · Кадр {row[1]}</a>'
        (OUT/'index.html').write_text(page+'</main></html>',encoding='utf8')
        for name in ['catalog.csv','index.html']:
            archive.write(OUT/name,name)
    print(ZIP,ZIP.stat().st_size,sha(ZIP))

def publish():
    cred=subprocess.run(["git","-c","credential.interactive=false","credential","fill"],
        input=f"protocol=https\nhost=github.com\npath={REPO}.git\n\n",cwd=ROOT,
        env=dict(os.environ,GIT_TERMINAL_PROMPT="0"),text=True,capture_output=True,check=True)
    token=next(line.partition("=")[2] for line in cred.stdout.splitlines() if line.startswith("password="))
    headers={"Authorization":"Bearer "+token,"User-Agent":"ZerkaliusWallpapers","Accept":"application/vnd.github+json"}
    def send(url,data=None,kind="application/json"):
        req=Request(url,headers={**headers,"Content-Type":kind},data=data)
        with urlopen(req,timeout=150) as response:
            return json.load(response)
    try:
        release=send(API+'/tags/'+TAG)
    except HTTPError as error:
        if error.code!=404: raise
        revision=subprocess.check_output(["git","log","-1","--format=%H","--",str(HERE/'render.cjs')],cwd=ROOT,text=True).strip()
        if len(revision)!=40: raise ValueError("Commit the generator first")
        details=dict(tag_name=TAG,target_commitish=revision,make_latest="false",
            name="XOR · 1093 · 100 обоев для телефона"+(" · Зеркалиус и 1001100.online" if SIGNED else ""),
            body=("100 PNG, 1080 × 2400, десять палитр. Кадры 1–4095 из сцены СтороныЧерёд. "
                  "№ 027 соответствует кадру 1093 в исходной палитре.\n\n"
                  f"[Скачать ZIP](https://github.com/{REPO}/releases/download/{TAG}/{ZIP.name}) · "
                  "[Выбрать обои](https://1001100.online/tools/mayatnik-journal/sides-xor-1024-1093/phone/) · "
                  f"[Исходники](https://github.com/{REPO}/tree/main/{HERE.relative_to(ROOT).as_posix()})"))
        release=send(API,json.dumps(details).encode())
    rid=release["id"]
    def existing():
        return {a["name"]:a for page in (1,2) for a in send(f'{API}/{rid}/assets?per_page=100&page={page}')}
    assets=existing()
    def upload(file):
        for attempt in range(5):
            try:
                asset=assets.get(file.name)
                if not asset:
                    url=f'https://uploads.github.com/repos/{REPO}/releases/{rid}/assets?name={file.name}'
                    asset=send(url,file.read_bytes(),mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
                if asset["size"]!=file.stat().st_size or asset.get("digest")!="sha256:"+sha(file):
                    raise RuntimeError("Asset mismatch "+file.name)
                return asset["browser_download_url"]
            except (OSError,URLError) as e:
                if attempt==4: raise
                print(file.name,getattr(e,"code","network"),flush=True)
                time.sleep(65 if getattr(e,"code",0) in (429,403) else 5)
                assets.update(existing())
    result=dict(release=release['html_url'],files=[])
    for file in [ZIP,*SHEETS]:
        url=upload(file)
        result["files"].append(dict(url=url,bytes=file.stat().st_size,sha256=sha(file)))
        print(url,flush=True)
    for i,file in enumerate(images,1):
        upload(file)
        if i%10==0: print(i,flush=True)
    result["images"]=len(images)
    result["imageBytes"]=sum(file.stat().st_size for file in images)
    ((OUT if SIGNED else HERE)/'release.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')

if __name__=='__main__':
    if sys.argv[1:]==['pack']: pack()
    elif sys.argv[1:]==['publish']: publish()
    else: raise SystemExit('pack.py pack | publish')
