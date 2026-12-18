"""Publish only completed films from this series under a content-addressed key."""
import os, sys, hashlib, json, subprocess
from pathlib import Path
import boto3
from boto3.s3.transfer import TransferConfig
from botocore.config import Config
from botocore.exceptions import ClientError

HERE=Path(__file__).resolve().parent
bucket='zerkalius-media'
client=boto3.client('s3',endpoint_url=os.environ['ZERKALIUS_R2_ENDPOINT'],region_name='auto',
    aws_access_key_id=os.environ['ZERKALIUS_R2_ACCESS_ID'],aws_secret_access_key=os.environ['ZERKALIUS_R2_SECRET'],
    config=Config(connect_timeout=25,read_timeout=180,retries={'max_attempts':5},
                  request_checksum_calculation='when_required',response_checksum_validation='when_required'))
def publish(name,extension):
    count=2560 if name in ('xnor','five','amber') else 4096
    rows=2048 if name=='amber' else 1024
    file=Path(sys.argv[1])/f'Zerkalius-{name}-{rows}-{count}-4K.{extension}'
    props=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(file)]))['streams']
    v=props[0]
    if (len(props),v['width'],v['height'],int(v['nb_frames']),v['avg_frame_rate'],float(v['duration']))!=(1,4096,2160,count,'5/1',count/5):
        raise RuntimeError('Incomplete film')
    with file.open('rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
    size=file.stat().st_size
    key=f'pages-media/{digest}/{file.name}'
    url='https://media.1001100.online/'+key
    mime='video/mp4' if extension=='mp4' else 'video/quicktime'
    print('Publishing',file.name,size,flush=True)
    try:
        info=client.head_object(Bucket=bucket,Key=key)
    except ClientError as e:
        if e.response['ResponseMetadata']['HTTPStatusCode']!=404:raise
        client.upload_file(str(file),bucket,key,
           ExtraArgs={'ContentType':mime,'CacheControl':'public, max-age=31536000, immutable',
                      'Metadata':{'sha256':digest}},
           Config=TransferConfig(max_concurrency=5,multipart_chunksize=16*1024*1024))
        info=client.head_object(Bucket=bucket,Key=key)
    if info['ContentLength']!=size or info['Metadata'].get('sha256')!=digest:
        raise RuntimeError('Object mismatch')
    print(url,flush=True)
    with subprocess.Popen(['curl','-fs','--retry','3','--max-time','60','--range','0-31',url],stdout=subprocess.PIPE) as proc:
        prefix=proc.stdout.read(32)
        proc.stdout.close()
        if proc.poll() is None:proc.terminate()
    headers=subprocess.check_output(['curl','-fsSI','--retry','3','--max-time','60',url]).decode('latin1').lower()
    if f'content-length: {size}' not in headers:raise RuntimeError('Public object length mismatch')
    with file.open('rb') as f:
        if prefix!=f.read(32):raise RuntimeError('Delivery mismatch')
    record={'url':url,'bytes':size,'sha256':digest,'codec':v['codec_name'],'width':v['width'],'height':v['height'],
            'frames':count,'fps':5,'duration':count/5,'audio':False}
    (HERE/f'{name}-{extension}.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8')

try:
    for spec in sys.argv[2:]:
        name,ext=spec.split('.')
        if name not in ('one','paint','five','amber') or ext not in ('mp4','mov'):raise ValueError('Unsupported film')
        publish(name,ext)
except Exception as e:
    print(type(e).__name__,e.response['Error']['Code'] if isinstance(e,ClientError) else
          str(e) if isinstance(e,(RuntimeError,TypeError,FileNotFoundError)) else getattr(e,'code',''))
    sys.exit(1)
