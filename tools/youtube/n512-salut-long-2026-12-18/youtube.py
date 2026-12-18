"""Two approved N512 films, one per channel."""
from pathlib import Path
import sys, json, hashlib, subprocess, time
from googleapiclient.http import MediaFileUpload
from googleapiclient.errors import HttpError

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
import api
CHANNELS={'lime':('mikhail','UClRqXH-ow5WtTR8WXqZwE6w'),'ember':('binary','UCfSuKG2l-kwR5faL9TsStyg')}

def main():
    folder=Path(sys.argv[1]).resolve()
    n=sys.argv[2]
    if n not in CHANNELS:raise RuntimeError('Unknown release')
    report=HERE/f'youtube-{n}.json'
    movie=folder/f'N512-{n}-ABC-4K.mov'
    master=next(m for m in json.loads((HERE/'masters.json').read_text('utf8')) if m['name']==movie.name)
    if movie.stat().st_size!=master['bytes']:raise RuntimeError('Unexpected movie size')
    video=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(movie)]))['streams']
    v,a=video
    if (v['codec_name'],v['width'],v['height'],int(v['nb_frames']),v['avg_frame_rate'],float(v['duration']))!=('png',3840,2160,2560,'5/1',512):
        raise RuntimeError('Unexpected video stream')
    if (a['codec_name'],a['channels'],a['sample_rate'])!=('pcm_s24le',2,'48000') or abs(float(a['duration'])-512)>.03:
        raise RuntimeError('Unexpected soundtrack')
    with movie.open('rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
    if digest!=master['sha256']:raise RuntimeError('Wrong master')
    profile,CHANNEL=CHANNELS[n]
    palette={'lime':'Лайм и голубой','ember':'Киноварь и кремовый'}[n]
    title=f'РомбоМаятник N=512 · 4 и 16 фаз под «Салют» | {palette} · 4K'
    description=(HERE/'description.txt').read_text(encoding='utf8').strip().format(palette=palette)
    api.select_channel(profile)
    creds,refreshed=api._load_credentials()
    yt=api._service(creds)
    api.verify_channel(yt)
    if api.CHANNEL!=CHANNEL:raise RuntimeError('Unexpected destination')
    if refreshed:api.save('token',json.loads(creds.to_json()))
    receipt='upload-'+digest
    previous=api.load(receipt)
    if previous and (previous.get('channel')!=CHANNEL or previous.get('sha256')!=digest):
        raise RuntimeError('Unexpected upload receipt')
    if previous and previous.get('id'):
        video_id=previous['id']
    else:
        if sys.argv[3:]!=['--publish',digest] or report.exists():
            raise RuntimeError('Missing release approval or already published')
        if previous and not (previous.get('session') and previous.get('channel')==CHANNEL and previous.get('sha256')==digest):
            raise RuntimeError('Previous upload in progress or interrupted')
        playlist=yt.channels().list(part='contentDetails',id=CHANNEL).execute(num_retries=3)['items'][0]['contentDetails']['relatedPlaylists']['uploads']
        recent=yt.playlistItems().list(part='snippet',playlistId=playlist,maxResults=25).execute(num_retries=3)
        for item in recent.get('items',[]):
            if item['snippet']['title']==title:
                raise RuntimeError('Title already on channel: '+item['snippet']['resourceId']['videoId'])
        data={'snippet':{'title':title,'description':description,'categoryId':'28','defaultLanguage':'ru'},
              'status':{'privacyStatus':'public','selfDeclaredMadeForKids':False}}
        request=yt.videos().insert(part='snippet,status',body=data,
            media_body=MediaFileUpload(str(movie),mimetype='video/quicktime',chunksize=16*1024*1024,resumable=True))
        if previous:
            request.resumable_uri=previous['session']
            request.resumable_progress=previous['offset']
            request._in_error_state=True
        else:
            api.save(receipt,{'state':'started','sha256':digest,'channel':CHANNEL})
        reply=None
        last=-1
        while reply is None:
            progress,reply=request.next_chunk(num_retries=6)
            if progress:
                api.save(receipt,{'state':'uploading','sha256':digest,'channel':CHANNEL,
                        'session':request.resumable_uri,'offset':request.resumable_progress})
                percent=int(progress.progress()*100)
                if percent!=last:
                    print(n,percent,'%',flush=True)
                    last=percent
        video_id=reply['id']
        api.save(receipt,{'id':video_id,'sha256':digest,'channel':CHANNEL,'privacy':reply['status']['privacyStatus']})
    url='https://youtu.be/'+video_id
    print(url,flush=True)
    if sys.argv[3]=='--publish' and not report.exists():
        try:
            yt.thumbnails().set(videoId=video_id,media_body=MediaFileUpload(str(folder/f'{n}-7.png'),mimetype='image/png')).execute(num_retries=3)
            print('Cover shot 6, 4 + 16 applied',flush=True)
        except HttpError as exc:
            print('Thumbnail',exc.resp.status,exc.reason,flush=True)
    for attempt in range(120):
        items=yt.videos().list(part='snippet,status,contentDetails,processingDetails',id=video_id).execute(num_retries=4)['items']
        if items:
            item=items[0]
            if item['snippet']['channelId']!=CHANNEL or item['snippet']['title']!=title:raise RuntimeError('Unexpected video channel')
            meta={'url':url,'channel':CHANNEL,'title':item['snippet']['title'],'sha256':digest,
                  'privacy':item['status']['privacyStatus'],'upload':item['status']['uploadStatus'],
                  'processing':item.get('processingDetails',{}).get('processingStatus'),
                  'duration':item['contentDetails']['duration'],'definition':item['contentDetails'].get('definition')}
            report.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
            print(meta['privacy'],meta['upload'],meta['processing'],meta['duration'],flush=True)
            if meta['upload'] in ('failed','rejected','deleted') or meta['processing']=='failed':raise RuntimeError('Upload failed')
            if meta['upload']=='processed' and meta['processing']=='succeeded':
                if meta['privacy']!='public':raise RuntimeError('Check visibility')
                return
        if sys.argv[3]=='--status':return
        time.sleep(15)

if __name__=='__main__':
    try:main()
    except HttpError as e:
        print('YouTube HTTP',e.resp.status,e.reason)
        sys.exit(1)
    except Exception as e:
        print(type(e).__name__,str(e) if isinstance(e,RuntimeError) else '')
        sys.exit(1)
