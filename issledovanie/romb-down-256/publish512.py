"""Публикация трёх больших приложений исследования по SHA-256 без перезаписи."""
import hashlib,json,os,re,sys,time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request,urlopen
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
root=Path(__file__).resolve().parent
tmp=root.parents[2]/'_scratch'/'rd256'
types={'double512.mp4':'video/mp4','steps512.gif':'image/gif','steps512.zip':'application/zip'}
endpoint=os.environ['ZERKALIUS_R2_ENDPOINT']
assert re.fullmatch(r'https://[a-f0-9]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com',endpoint)
client=boto3.client('s3',endpoint_url=endpoint,region_name='auto',
    aws_access_key_id=os.environ['ZERKALIUS_R2_ACCESS_ID'],aws_secret_access_key=os.environ['ZERKALIUS_R2_SECRET'],
    config=Config(connect_timeout=30,read_timeout=150,retries={'max_attempts':5},max_pool_connections=8))
bucket='zerkalius-media'
unit=16*1024**2
def publish(name):
    mime=types[name]
    file=tmp/name
    size=file.stat().st_size
    with file.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
    key='pages-media/'+sha+'/'+name
    url='https://media.1001100.online/'+key
    target={'Bucket':bucket,'Key':key}
    proof=tmp/(name+'.json')
    state=tmp/(sha+'.parts')
    try:info=client.head_object(**target)
    except ClientError as e:
        if e.response['ResponseMetadata']['HTTPStatusCode']!=404:raise
        info=None
    print(name,size,sha,flush=True)
    if info is None:
        if state.exists():
            upload=state.read_text()
        else:
            upload=client.create_multipart_upload(**target,ContentType=mime,Metadata={'sha256':sha},
                CacheControl='public, max-age=31536000, immutable')['UploadId']
            state.write_text(upload)
        args=dict(**target,UploadId=upload)
        existing={p['PartNumber']:p['ETag'] for p in client.list_parts(**args).get('Parts',[])}
        def send(i):
            with file.open('rb') as inp:
                inp.seek(i*unit)
                block=inp.read(unit)
            expected='"'+hashlib.md5(block).hexdigest()+'"'
            tag=existing.get(i+1)
            if not tag:
                tag=client.upload_part(**args,PartNumber=i+1,Body=block)['ETag']
            if tag!=expected:raise ValueError('Part mismatch')
            if i%10==0:print(name,'part',i+1,flush=True)
            return {'ETag':tag,'PartNumber':i+1}
        with ThreadPoolExecutor(6) as pool:
            parts=list(pool.map(send,range((size+unit-1)//unit)))
        client.complete_multipart_upload(**args,MultipartUpload={'Parts':parts},IfNoneMatch='*')
        info=client.head_object(**target)
    if info['ContentLength']!=size or info['Metadata'].get('sha256')!=sha:raise ValueError('Object differs')
    def verify(i):
        begin=i*unit
        end=min(size,begin+65536)-1
        for trial in range(4):
            try:
                with urlopen(Request(url,headers={'User-Agent':'ZerkaliusPagesMedia/1.0','Range':f'bytes={begin}-{end}','Accept-Encoding':'identity'}),timeout=120) as r:
                    assert r.status==206
                    data=r.read(end-begin+2)
                with file.open('rb') as inp:
                    inp.seek(begin)
                    assert data==inp.read(end-begin+1)
                return
            except Exception:
                if trial==3:raise
                time.sleep(4)
    with ThreadPoolExecutor(5) as pool:list(pool.map(verify,sorted({0,(size//2)//unit,(size-1)//unit})))
    entry=dict(url=url,bytes=size,sha256=sha)
    proof.write_text(json.dumps(entry,indent=2))
    print(entry,flush=True)
if __name__=='__main__':
    for name in sys.argv[1:]:publish(name)
