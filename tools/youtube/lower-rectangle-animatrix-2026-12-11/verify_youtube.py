"""v0.003: verify upload/processing and publish only stable delivery metadata."""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import api

root = Path(__file__).resolve().parent
encoding = json.loads((root / 'results/encoding.json').read_text(encoding='utf-8'))
digest = next(item['sha256'] for item in encoding['files'] if item['name'].endswith('-4k-rgb.mov'))
api.select_channel('binary')
receipt = api.load('upload-' + digest)
if not receipt or not receipt.get('id'):
    raise SystemExit('Upload has not returned a video ID yet; do not restart it.')
service = api.service()
api.verify_channel(service)
items = service.videos().list(id=receipt['id'], part='snippet,status,contentDetails,processingDetails,fileDetails').execute().get('items', [])
if len(items) != 1 or items[0]['snippet']['channelId'] != api.CHANNEL:
    raise RuntimeError('Uploaded video/channel cannot be verified')
video = items[0]
# Thumbnail URLs for a private upload are temporary and signed. Public proof
# needs only the stable title, destination, geometry and processing status.
video = {key: value for key, value in video.items()
         if key in ('id', 'status', 'contentDetails', 'processingDetails', 'fileDetails')}
video['snippet'] = {key: value for key, value in items[0]['snippet'].items()
                    if key in ('publishedAt', 'channelId', 'title', 'description', 'channelTitle')}
proof = {'verifiedAt': datetime.now(timezone.utc).isoformat(), 'sha256': digest,
    'url': 'https://youtu.be/' + video['id'], 'video': video}
try:
    url = 'https://www.youtube.com/oembed?' + urlencode({'url': proof['url'], 'format': 'json'})
    with urlopen(url, timeout=45) as response:
        public = json.load(response)
    proof['oembed'] = public
    proof['publicTitleMatches'] = public.get('title') == video['snippet']['title']
    proof['publicAuthorMatches'] = public.get('author_name') == 'Binary Drum Machine (Zerkalius)'
except Exception as exc:
    proof['oembedError'] = str(exc)
(root / 'results/youtube-proof.json').write_text(json.dumps(proof, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'url': proof['url'], 'status': video['status'], 'processing': video.get('processingDetails'),
    'duration': video['contentDetails'].get('duration'), 'publicTitleMatches': proof.get('publicTitleMatches'),
    'publicAuthorMatches': proof.get('publicAuthorMatches')}, ensure_ascii=False))
