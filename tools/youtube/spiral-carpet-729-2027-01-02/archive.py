"""Archive the verified films as byte ranges. Never overwrite a release asset."""
import hashlib, http.client, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError

here = Path(__file__).resolve().parent
root = here.parents[2]
repo = 'MIkhailNkmnme/Binary-Drum-Machine'
tag = here.name
block = 256 * 1024**2
folder = Path(sys.argv[1]).resolve()
credential = subprocess.run(['git','-c','credential.interactive=false','credential','fill'],
    input=f'protocol=https\nhost=github.com\npath={repo}.git\n\n',cwd=root,
    env=dict(os.environ,GIT_TERMINAL_PROMPT='0'),text=True,capture_output=True,check=True)
token = dict(line.split('=',1) for line in credential.stdout.splitlines() if '=' in line)['password']
headers = {'Authorization':'Bearer '+token,'User-Agent':'Zerkalius-Spiral-729','Accept':'application/vnd.github+json'}

def api(path, data=None):
    req=Request('https://api.github.com/repos/'+repo+path,headers=headers,
                data=None if data is None else json.dumps(data).encode())
    with urlopen(req,timeout=60) as result:
        return json.load(result)

if sys.argv[2]=='status':
    print(repo,'push permitted',api('')['permissions']['push'])
    sys.exit()
assert sys.argv[2]=='archive'
movies=[]
for mode in ['A-B','XOR-AB']:
    subprocess.run(['node',str(here/'check.cjs'),str(folder),mode],check=True)
    movies.append(folder/f'Zerkalius-729-{mode}.mp4')
try:
    release=api('/releases/tags/'+tag)
except HTTPError as e:
    if e.code!=404: raise
    commit=subprocess.check_output(['git','log','-1','--format=%H','--','render.cjs'],cwd=here,text=True).strip()
    assert commit and commit in subprocess.check_output(['git','ls-remote','origin','refs/heads/main'],cwd=here,text=True)
    release=api('/releases',dict(tag_name=tag,target_commitish=commit,name='Ковёр Серпинского · 729 × 729 · Две спирали',
      body='Два фильма по 10 минут, 60 кадров/с. Скачайте все части нужного MP4 и соберите их в порядке номеров скриптом join.py. Сценарий и журналы ударов в [описании](https://github.com/'+repo+'/tree/'+tag+'/tools/youtube/'+tag+').',make_latest='false'))
assert release['tag_name']==tag
target=urlsplit(release['upload_url'].split('{')[0])
assert target.scheme=='https' and target.hostname=='uploads.github.com'
assets={a['name']:a for a in api('/releases/'+str(release['id'])+'/assets?per_page=100')}

def upload(item):
    source,name,start,count=item
    with source.open('rb') as f:
        f.seek(start)
        data=f.read(count)
    assert len(data)==count
    digest=hashlib.sha256(data).hexdigest()
    asset=assets.get(name)
    if not asset:
        connection=http.client.HTTPSConnection(target.hostname,timeout=300)
        try:
            connection.request('POST',target.path+'?'+urlencode({'name':name}),data,
                {**headers,'Content-Type':'application/octet-stream'})
            response=connection.getresponse()
            if response.status!=201: raise RuntimeError('HTTP '+str(response.status))
            asset=json.load(response)
        finally:
            connection.close()
    assert asset['size']==count and asset['digest']=='sha256:'+digest
    print(name,count,digest,flush=True)
    return dict(name=name,size=count,sha256=digest)

manifest={}
with ThreadPoolExecutor(2) as pool:
    for video in movies:
        size=video.stat().st_size
        parts=[(video,f'{video.name}.{i:03}',s,min(size-s,block)) for i,s in enumerate(range(0,size,block),1)]
        with video.open('rb') as f:
            sha=hashlib.file_digest(f,'sha256').hexdigest()
        manifest[video.name]=dict(sha256=sha,parts=list(pool.map(upload,parts)))
listing=folder/'manifest.json'
listing.write_text(json.dumps(manifest,indent=2),encoding='utf-8')
for f in [listing,here/'join.py']:
    upload((f,f.name,0,f.stat().st_size))
print(release['html_url'])
