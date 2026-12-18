"""Publish one N512 film to the verified reserve channel."""
from pathlib import Path
import sys, json, hashlib, subprocess, time
from googleapiclient.http import MediaFileUpload
from googleapiclient.errors import HttpError

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
import api
CHANNEL='UCfSuKG2l-kwR5faL9TsStyg'

def main():
    folder=Path(sys.argv[1]).resolve()
    report=HERE/'youtube.json'
    movie=folder/'Zerkalius-N512-Diamond-Beat-4K.mp4'
    video=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(movie)]))['streams']
    v,a=video
    if (v['codec_name'],v['width'],v['height'],int(v['nb_frames']),v['avg_frame_rate'],float(v['duration']))!=('h264',3840,2160,3072,'24/1',128):
        raise RuntimeError('Unexpected video stream')
    if (a['codec_name'],a['channels'],a['sample_rate'])!=('aac',2,'48000') or abs(float(a['duration'])-128)>.03:
        raise RuntimeError('Unexpected soundtrack')
    with movie.open('rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
    api.select_channel('binary')
    yt=api.service()
    api.verify_channel(yt)
    if api.CHANNEL!=CHANNEL:raise RuntimeError('Unexpected destination')
    receipt='upload-'+digest
    previous=api.load(receipt)
    if previous and previous.get('id'):
        video_id=previous['id']
    else:
        if sys.argv[2:]!=['--publish',digest] or report.exists():
            raise RuntimeError('Missing release approval or already published')
        if previous and not (previous.get('session') and previous.get('channel')==CHANNEL and previous.get('sha256')==digest):
            raise RuntimeError('Previous upload in progress or interrupted')
        title=(HERE/'title.txt').read_text(encoding='utf8').strip()
        description=(HERE/'description.txt').read_text(encoding='utf8').strip()
        data={'snippet':{'title':title,'description':description,'categoryId':'28','defaultLanguage':'ru'},
              'status':{'privacyStatus':'public','selfDeclaredMadeForKids':False}}
        request=yt.videos().insert(part='snippet,status',body=data,
            media_body=MediaFileUpload(str(movie),mimetype='video/mp4',chunksize=16*1024*1024,resumable=True))
        if previous:
            request.resumable_uri=previous['session']
            request.resumable_progress=previous['offset']
            request._in_error_state=True
        else:
            api.save(receipt,{'state':'started','sha256':digest,'channel':CHANNEL})
        reply=None
        while reply is None:
            progress,reply=request.next_chunk(num_retries=6)
            if progress:
                api.save(receipt,{'state':'uploading','sha256':digest,'channel':CHANNEL,
                        'session':request.resumable_uri,'offset':request.resumable_progress})
                print(f'{progress.progress():.0%}',flush=True)
        video_id=reply['id']
        api.save(receipt,{'id':video_id,'sha256':digest,'channel':CHANNEL,'privacy':reply['status']['privacyStatus']})
    url='https://youtu.be/'+video_id
    print(url,flush=True)
    if sys.argv[2]=='--publish' and not report.exists():
        try:
            yt.thumbnails().set(videoId=video_id,media_body=MediaFileUpload(str(HERE/'preview.png'),mimetype='image/png')).execute(num_retries=3)
            print('Cover 238 applied',flush=True)
        except HttpError as exc:
            print('Thumbnail',exc.resp.status,exc.reason,flush=True)
    for attempt in range(80):
        items=yt.videos().list(part='snippet,status,contentDetails,processingDetails',id=video_id).execute()['items']
        if items:
            item=items[0]
            if item['snippet']['channelId']!=CHANNEL:raise RuntimeError('Unexpected video channel')
            meta={'url':url,'channel':CHANNEL,'title':item['snippet']['title'],'sha256':digest,
                  'privacy':item['status']['privacyStatus'],'upload':item['status']['uploadStatus'],
                  'processing':item.get('processingDetails',{}).get('processingStatus'),
                  'duration':item['contentDetails']['duration']}
            report.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
            print(meta['privacy'],meta['upload'],meta['processing'],meta['duration'],flush=True)
            if meta['upload'] in ('failed','rejected','deleted','processed') or meta['processing']=='failed':break
        time.sleep(15)

if __name__=='__main__':
    try:main()
    except HttpError as e:
        print('YouTube HTTP',e.resp.status,e.reason)
        sys.exit(1)
    except Exception as e:
        print(type(e).__name__,str(e) if isinstance(e,RuntimeError) else '')
        sys.exit(1)
