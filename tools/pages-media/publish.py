"""v0.001: publish the explicit Pages media manifest; never overwrite R2 objects."""
import hashlib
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


def digest_file(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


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


def main():
    manifest = json.loads((HERE / 'manifest.json').read_text(encoding='utf-8'))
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
    proof_lock = threading.Lock()

    def publish_one(pair):
        index, item = pair
        source = (ROOT / item['path']).resolve(strict=True)
        if not source.is_relative_to(ROOT) or source.suffix.lower() not in ('.zip', '.mp4'):
            raise RuntimeError('Unexpected source path')
        size, digest = source.stat().st_size, digest_file(source)
        key = f"pages-media/{digest}/{source.name}"
        if (item['bytes'], item['sha256'], item['key'], item['url']) != (size, digest, key, BASE + key):
            raise RuntimeError('Manifest differs from source')
        previous = verified.get(item['path'])
        if previous and previous.get('verified') is True and previous.get('url') == item['url'] and previous.get('sha256') == digest and previous.get('publicSha256') == digest and previous.get('publicBytes') == size:
            print(f"[{index}/{len(manifest['files'])}] already verified {item['path']}", flush=True)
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
                    print(f"[{index}/{len(manifest['files'])}] uploading {size} bytes: {item['path']}", flush=True)
                    with source.open('rb') as stream:
                        client.put_object(Bucket=BUCKET, Key=key, Body=stream, ContentLength=size,
                            ContentType='video/mp4' if source.suffix.lower() == '.mp4' else 'application/zip',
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
                print(f"[{index}/{len(manifest['files'])}] verified {item['path']}", flush=True)
                break
            except ValueError:
                raise
            except Exception as exc:
                # Do not print response bodies, credentials, or signed request data.
                print(f"[{index}/{len(manifest['files'])}] attempt {attempt}: {type(exc).__name__}; resuming by HEAD", flush=True)
                if attempt == 5:
                    raise RuntimeError('Transfer failed after five attempts; rerun safely resumes verified files') from None
                time.sleep(min(15, attempt * 3))
    with ThreadPoolExecutor(max_workers=4, thread_name_prefix='r2') as executor:
        list(executor.map(publish_one, enumerate(manifest['files'], 1)))
    print(f"Complete: {len(manifest['files'])} public SHA-256 checks recorded", flush=True)


if __name__ == '__main__':
    main()
