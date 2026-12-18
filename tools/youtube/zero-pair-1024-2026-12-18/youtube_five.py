"""Two explicitly authorised XNOR titles. Does not alter the default uploader."""
from pathlib import Path
import sys, json, hashlib, subprocess, time
from googleapiclient.http import MediaFileUpload
from googleapiclient.errors import HttpError

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
import api
CHANNEL='UClRqXH-ow5WtTR8WXqZwE6w'
NAME='Zerkalius-five-1024-2560-4K.mov'

def main():
    folder=Path(sys.argv[1]).resolve()
    amber=sys.argv[2:3] in (['--publish-amber'],['--status-amber'])
    slug='amber' if amber else 'xnor'
    report=HERE/('youtube-amber.json' if amber else 'youtube.json')
    movie=folder/('Zerkalius-amber-2048-2560-4K.mov' if amber else NAME)
    video=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(movie)]))['streams']
    v=video[0]
    if (len(video),v['codec_name'],v['width'],v['height'],int(v['nb_frames']),v['avg_frame_rate'],float(v['duration']))!=(1,'png',4096,2160,2560,'5/1',512):
        raise RuntimeError('Unexpected XNOR master')
    with movie.open('rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
    api.select_channel('mikhail')
    creds,refreshed=api._load_credentials()
    yt=api._service(creds)
    api.verify_channel(yt)
    if api.CHANNEL!=CHANNEL:raise RuntimeError('Unexpected destination')
    if refreshed:api.save('token',json.loads(creds.to_json()))
    receipt='upload-'+digest
    previous=api.load(receipt)
    if previous and previous.get('id'):
        video_id=previous['id']
    else:
        if sys.argv[2:]!=['--publish-'+slug,digest] or report.exists():
            raise RuntimeError('Missing release approval or already published')
        if previous and not (amber and previous.get('session') and previous.get('channel')==CHANNEL and previous.get('sha256')==digest):
            raise RuntimeError('Previous upload in progress or interrupted')
        title=(HERE/f'title-{slug}.txt').read_text(encoding='utf8').strip()
        description=(HERE/f'description-{slug}.txt').read_text(encoding='utf8').strip()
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
        while reply is None:
            progress,reply=request.next_chunk(num_retries=6)
            if progress:
                if amber:
                    api.save(receipt,{'state':'uploading','sha256':digest,'channel':CHANNEL,
                        'session':request.resumable_uri,'offset':request.resumable_progress})
                print(f'{progress.progress():.0%}',flush=True)
        video_id=reply['id']
        api.save(receipt,{'id':video_id,'sha256':digest,'channel':CHANNEL,'privacy':reply['status']['privacyStatus']})
    url='https://youtu.be/'+video_id
    print(url,flush=True)
    for attempt in range(100):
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
