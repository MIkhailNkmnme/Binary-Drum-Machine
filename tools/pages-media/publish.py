"""v0.003: publish the explicit Pages media manifest; never overwrite R2 objects."""
import argparse
import hashlib
import io
import json
import os
import re
import time
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
BUCKET = 'zerkalius-media'
BASE = 'https://media.1001100.online/'


def media_stream(path):
    # Match Git's LF text when publishing SVG from a Windows checkout.
    if path.suffix == '.svg':
        return io.BytesIO(path.read_bytes().replace(b'\r\n', b'\n'))
    return path.open('rb')


def media_info(path):
    with media_stream(path) as stream:
        size = stream.seek(0, 2)
        stream.seek(0)
        return size, hashlib.file_digest(stream, 'sha256').hexdigest()


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(path)


def public_digest(url):
    digest, size = hashlib.sha256(), 0
    request = Request(url, headers={'User-Agent': 'ZerkaliusPagesMedia/1.0', 'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
    with urlopen(request, timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Public response is not 200')
        while block := response.read(1024 * 1024):
            digest.update(block)
            size += len(block)
    return digest.hexdigest(), size


TYPES = {'.mp4': 'video/mp4', '.zip': 'application/zip', '.png': 'image/png', '.gif': 'image/gif',
         '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.webm': 'video/webm', '.wav': 'audio/wav',
         '.mp3': 'audio/mpeg', '.m4r': 'audio/mp4', '.webp': 'image/webp', '.txt': 'text/plain'}

RESEARCH = (
    'issledovanie/image-journal/rhomb-collection/gifs/*.gif',
    'issledovanie/phone-theme/wallpapers/*.png',
    'issledovanie/phone-theme/art/*.svg',
    'issledovanie/wolfram-nks/chapter-2-ru.pdf',
    'issledovanie/wolfram-nks/chapter-2-ru-print.pdf',
    'issledovanie/pendulum-music/berlin-cycle/berlin-cycle.wav',
    'issledovanie/zerkalnaya-dvoichnost-20261028.webm',
    'issledovanie/kraftwerk-glyph22/drafts/witnesses/*.png',
    'issledovanie/wolfram-nks/print/figures/*.png',
)


def report_storage(client):
    pages = client.get_paginator('list_objects_v2').paginate(Bucket=BUCKET)
    count = size = 0
    for page in pages:
        for obj in page.get('Contents', []):
            count += 1
            size += obj['Size']
    print(f'Bucket totals: {count} objects, {size} bytes', flush=True)


def media_batch(research, collection):
    patterns = RESEARCH if research else (
        'issledovanie/desktop-wallpapers/**/media/**/*.png',
        'issledovanie/wolfram-nks/romb-gifs/**/*.gif',
    )
    if collection:
        patterns = (HERE / 'collection.txt').read_text(encoding='utf-8').splitlines()
        if len(patterns) != len(set(patterns)):
            raise RuntimeError('Duplicate collection entry')
    for pattern in patterns:
        if collection and (not re.fullmatch(r'[A-Za-z0-9_./-]+', pattern)
                           or '..' in Path(pattern).parts or Path(pattern).is_absolute()
                           or not (ROOT / pattern).is_file()):
            raise RuntimeError('Invalid or missing collection file: ' + pattern)
        for path in sorted(ROOT.glob(pattern)):
            if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
                raise RuntimeError('Unexpected image path')
            size, digest = media_info(path)
            key = f'pages-media/{digest}/{path.name}'
            yield dict(path=path.relative_to(ROOT).as_posix(), bytes=size,
                       sha256=digest, key=key, url=BASE + key)


def main():
    parser = argparse.ArgumentParser()
    batch_flags = parser.add_mutually_exclusive_group()
    batch_flags.add_argument('--collection', action='store_true', help='Publish only the approved collection.txt paths')
    batch_flags.add_argument('--research', action='store_true', help='Publish additional Pages research assets')
    batch_flags.add_argument('--images', action='store_true', help='Publish wallpaper PNG and Wolfram GIF only')
    args = parser.parse_args()
    manifest = json.loads((HERE / 'manifest.json').read_text(encoding='utf-8'))
    if args.images or args.research or args.collection:
        batch = list(media_batch(args.research, args.collection))
        current = {entry['path']: entry for entry in manifest['files']}
        current.update((entry['path'], entry) for entry in batch)
        manifest['files'] = list(current.values())
    else:
        batch = manifest['files']
    proof_path = HERE / 'results' / 'verified.json'
    proof = json.loads(proof_path.read_text(encoding='utf-8')) if proof_path.exists() else {'version': 1, 'files': []}
    verified = {item['path']: item for item in proof['files']}
    endpoint = os.environ['ZERKALIUS_R2_ENDPOINT']
    if not re.fullmatch(r'https://[a-f0-9]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com', endpoint):
        raise RuntimeError('Unexpected R2 endpoint')
    client = boto3.client('s3', endpoint_url=endpoint, region_name='auto',
        aws_access_key_id=os.environ['ZERKALIUS_R2_ACCESS_ID'],
        aws_secret_access_key=os.environ['ZERKALIUS_R2_SECRET'],
        config=Config(connect_timeout=30, read_timeout=120, max_pool_connections=4, retries={'max_attempts': 3}))
    if args.research or args.collection:
        report_storage(client)
    proof_lock = threading.Lock()

    def publish_one(pair):
        index, item = pair
        source = (ROOT / item['path']).resolve(strict=True)
        if not source.is_relative_to(ROOT) or source.suffix.lower() not in TYPES:
            raise RuntimeError('Unexpected source path')
        size, digest = media_info(source)
        key = f"pages-media/{digest}/{source.name}"
        if (item['bytes'], item['sha256'], item['key'], item['url']) != (size, digest, key, BASE + key):
            raise RuntimeError('Manifest differs from source')
        previous = verified.get(item['path'])
        if previous and previous.get('verified') is True and previous.get('url') == item['url'] and previous.get('sha256') == digest and previous.get('publicSha256') == digest and previous.get('publicBytes') == size:
            print(f"[{index}/{len(batch)}] already verified {item['path']}", flush=True)
            return
        for attempt in range(1, 6):
            try:
                try:
                    existing = client.head_object(Bucket=BUCKET, Key=key)
                except ClientError as exc:
                    if exc.response['ResponseMetadata']['HTTPStatusCode'] != 404:
                        raise
                    existing = None
                if existing is None:
                    print(f"[{index}/{len(batch)}] uploading {size} bytes: {item['path']}", flush=True)
                    with media_stream(source) as stream:
                        client.put_object(Bucket=BUCKET, Key=key, Body=stream, ContentLength=size,
                            ContentType=TYPES[source.suffix.lower()],
                            CacheControl='public, max-age=31536000, immutable',
                            Metadata={'sha256': digest}, IfNoneMatch='*')
                    existing = client.head_object(Bucket=BUCKET, Key=key)
                if existing['ContentLength'] != size or existing.get('Metadata', {}).get('sha256') != digest:
                    raise ValueError('Existing object differs; overwrite forbidden')
                public_hash, public_size = public_digest(item['url'])
                if (public_hash, public_size) != (digest, size):
                    raise ValueError('Public object differs from source')
                with proof_lock:
                    verified[item['path']] = dict(path=item['path'], sha256=digest, publicSha256=public_hash,
                        publicBytes=public_size, verified=True, verifiedAt=datetime.now(timezone.utc).isoformat(), url=item['url'])
                    proof['files'] = list(verified.values())
                    save(proof_path, proof)
                print(f"[{index}/{len(batch)}] verified {item['path']}", flush=True)
                break
            except ValueError:
                raise
            except Exception as exc:
                # Do not print response bodies, credentials, or signed request data.
                print(f"[{index}/{len(batch)}] attempt {attempt}: {type(exc).__name__}; resuming by HEAD", flush=True)
                if attempt == 5:
                    raise RuntimeError('Transfer failed after five attempts; rerun safely resumes verified files') from None
                time.sleep(min(15, attempt * 3))
    with ThreadPoolExecutor(max_workers=4, thread_name_prefix='r2') as executor:
        list(executor.map(publish_one, enumerate(batch, 1)))
    if args.images or args.research or args.collection:
        save(HERE / 'manifest.json', manifest)
    if args.research or args.collection:
        report_storage(client)
    print(f"Complete: {len(batch)} public SHA-256 checks recorded", flush=True)


if __name__ == '__main__':
    main()
