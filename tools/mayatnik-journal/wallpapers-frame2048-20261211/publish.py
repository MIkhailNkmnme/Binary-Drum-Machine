"""Publish the 100 verified wallpapers through the existing journal API (v0.001)."""
import hashlib
import json
from pathlib import Path
import sys
import time
import uuid
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

HOST = 'https://media.1001100.online'
ORIGIN = 'https://1001100.online'
HERE = Path(__file__).resolve().parent
PROOF = HERE / 'results/journal-publication.json'

def request(path, data=None, content_type=None):
    headers = {'User-Agent': 'ZerkaliusWallpaperPublisher/1.0', 'Origin': ORIGIN}
    if content_type:
        headers['Content-Type'] = content_type
    with urlopen(Request(HOST + path, data=data, headers=headers), timeout=90) as response:
        return response.read()

def save(value):
    PROOF.parent.mkdir(parents=True, exist_ok=True)
    temporary = PROOF.with_suffix('.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(PROOF)

def multipart(image, summary):
    boundary = 'zerkalius-' + uuid.uuid4().hex
    parts = []
    for name, value in [('code', ''), ('summary', summary)]:
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="png"; filename="wallpaper.png"\r\nContent-Type: image/png\r\n\r\n'.encode() + image + b'\r\n')
    parts.append(f'--{boundary}--\r\n'.encode())
    return b''.join(parts), 'multipart/form-data; boundary=' + boundary

def verify_remote(record):
    path = '/from-mayatnik/' + record['ticket']
    for attempt in range(6):
        try:
            blob = request(path + '?verify=' + record['sha256'] + '&check=' + str(time.time_ns()))
            break
        except HTTPError as error:
            if error.code != 404:
                raise
            if attempt == 5:
                return False
            time.sleep(3)
    if hashlib.sha256(blob).hexdigest() != record['sha256'] or len(blob) != record['bytes']:
        raise ValueError('Public PNG differs: ' + record['file'])
    record.update(verified=True, url=HOST + path, verifiedAt=datetime.now(timezone.utc).isoformat())
    return True

def main(directory):
    directory = directory.resolve(strict=True)
    manifest = json.loads((directory / 'manifest.json').read_text(encoding='utf-8-sig'))
    if len(manifest['files']) != 100:
        raise ValueError('Expected exactly 100 wallpapers')
    proof = json.loads(PROOF.read_text(encoding='utf-8')) if PROOF.exists() else {'version': 1, 'host': HOST, 'sourceFrame': 2048, 'files': []}
    by_index = {item['index']: item for item in proof['files']}
    for item in manifest['files']:
        source = (directory / item['file']).resolve(strict=True)
        if not source.is_relative_to(directory):
            raise ValueError('File outside render directory')
        image = source.read_bytes()
        if hashlib.sha256(image).hexdigest() != item['sha256'] or not 0 < len(image) <= 8 * 1024 * 1024:
            raise ValueError('Source PNG changed or too large')
        record = by_index.get(item['index'])
        if record:
            if record['sha256'] != item['sha256']:
                raise ValueError('Cannot overwrite an earlier publication')
            if record.get('verified'):
                continue
            if verify_remote(record):
                save(proof)
                continue
            # Only renew after a complete public 404 check AND expiration.
            # The server can no longer accept the old key; keep its history.
            if time.time() - record['ticketTime'] > 15 * 60:
                record.setdefault('expiredTickets', []).append({
                    'ticket': record['ticket'], 'ticketTime': record['ticketTime'],
                    'confirmedMissingAt': datetime.now(timezone.utc).isoformat()})
                record.update(ticket=json.loads(request('/mayatnik-api/ready?format=png'))['file'], ticketTime=time.time())
                save(proof)
        else:
            ticket = json.loads(request('/mayatnik-api/ready?format=png'))['file']
            record = {key: item[key] for key in ('index', 'file', 'name', 'sha256', 'bytes')}
            record.update(ticket=ticket, ticketTime=time.time())
            proof['files'].append(record)
            save(proof)  # Durable idempotency key before the first POST.
        summary = f"Обои · Маятник 2048 · {item['index']:03d}/100 · {item['name']} · 4096×2160 · пиксели 4×4. Нижний прямоугольник; раскраска готового растра. Рецепт: tools/mayatnik-journal/wallpapers-frame2048-20261211."
        data, mime = multipart(image, summary)
        for attempt in range(6):
            try:
                reply = json.loads(request('/mayatnik-api/frames?' + urlencode({'frame': 2048, 'file': record['ticket']}), data, mime))
                if reply.get('url') != HOST + '/from-mayatnik/' + record['ticket']:
                    raise ValueError('Unexpected upload destination')
                if not verify_remote(record):
                    raise RuntimeError('Uploaded image not readable')
                save(proof)
                print(json.dumps({'published': item['index'], 'total': 100, 'url': record['url']}, ensure_ascii=True), flush=True)
                break
            except HTTPError as error:
                print(json.dumps({'index': item['index'], 'attempt': attempt + 1, 'httpStatus': error.code}), flush=True)
                if error.code == 429:
                    delay = max(7, int(error.headers.get('Retry-After', '60')))
                    print(json.dumps({'rateLimitWait': delay}), flush=True)
                    time.sleep(min(delay, 60))
                elif error.code >= 500:
                    if verify_remote(record):
                        save(proof)
                        break
                    time.sleep(7)
                else:
                    raise
            except (URLError, TimeoutError) as error:
                print(json.dumps({'index': item['index'], 'attempt': attempt + 1, 'transportError': type(error).__name__}), flush=True)
                if verify_remote(record):
                    save(proof)
                    break
                time.sleep(7)
        else:
            raise RuntimeError('Upload retry limit reached; saved ticket can be resumed')
        time.sleep(6.3)  # Stay below the existing shared 10 uploads / 60 seconds.
    expected = {record['url'] for record in proof['files'] if record.get('verified')}
    found = set()
    cursor = None
    for _ in range(100):
        page = json.loads(request('/mayatnik-api/frames' + ('?' + urlencode({'cursor': cursor}) if cursor else '')))
        for frame in page['frames']:
            if frame['url'] in expected:
                if (frame['frame'], frame['width'], frame['height']) != (2048, 4096, 2160):
                    raise ValueError('Journal metadata differs')
                found.add(frame['url'])
        cursor = page.get('cursor')
        if found == expected or not cursor:
            break
    proof['catalogVerifiedCount'] = len(found)
    proof['complete'] = len(found) == len(expected) == 100
    save(proof)
    if not proof['complete']:
        raise RuntimeError('Not all 100 entries found in public journal catalog')
    print('COMPLETE: 100 PNG files and journal entries verified', flush=True)

if __name__ == '__main__':
    main(Path(sys.argv[1]))
