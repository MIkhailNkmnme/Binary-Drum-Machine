"""v0.002: archive the approved MP4 in R2; verify the public SHA-256."""
import argparse
import hashlib
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--file', type=Path, required=True)
    parser.add_argument('--proof', type=Path, required=True)
    args = parser.parse_args()
    source = args.file.resolve(strict=True)
    size = source.stat().st_size
    if source.suffix.lower() != '.mp4' or not 0 < size < 5_000_000_000:
        raise RuntimeError('Expected a nonempty MP4 under 5 GB')
    with source.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    endpoint = os.environ['ZERKALIUS_R2_ENDPOINT']
    if not re.fullmatch(r'https://[a-f0-9]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com', endpoint):
        raise RuntimeError('Unexpected R2 endpoint')
    bucket = 'zerkalius-media'
    key = f'video/romb-montage-sierpinski-2026-12-07/{digest[:16]}/{source.name}'
    client = boto3.client('s3', endpoint_url=endpoint, region_name='auto',
        aws_access_key_id=os.environ['ZERKALIUS_R2_ACCESS_ID'],
        aws_secret_access_key=os.environ['ZERKALIUS_R2_SECRET'],
        config=Config(connect_timeout=30, read_timeout=600, retries={'max_attempts': 3}))
    try:
        existing = client.head_object(Bucket=bucket, Key=key)
    except ClientError as exc:
        if exc.response['ResponseMetadata']['HTTPStatusCode'] != 404:
            raise
        existing = None
    if existing is None:
        print(f'Uploading {size} bytes to {key}', flush=True)
        with source.open('rb') as stream:
            client.put_object(Bucket=bucket, Key=key, Body=stream,
                ContentLength=size, ContentType='video/mp4',
                CacheControl='public, max-age=31536000, immutable',
                Metadata={'sha256': digest}, IfNoneMatch='*')
        existing = client.head_object(Bucket=bucket, Key=key)
    if existing['ContentLength'] != size or existing.get('Metadata', {}).get('sha256') != digest:
        raise RuntimeError('Stored object size/hash metadata differs; no overwrite attempted')
    url = 'https://media.1001100.online/' + key
    print('Verifying public bytes', flush=True)
    public_hash = hashlib.sha256()
    public_size = 0
    request = Request(url, headers={'User-Agent': 'ZerkaliusVideoArchive/1.0', 'Cache-Control': 'no-cache'})
    with urlopen(request, timeout=120) as response:
        while block := response.read(4 * 1024 * 1024):
            public_hash.update(block)
            public_size += len(block)
    if public_size != size or public_hash.hexdigest() != digest:
        raise RuntimeError('Public object does not match the source')
    proof = {'version': 1, 'verifiedAt': datetime.now(timezone.utc).isoformat(),
        'url': url, 'bytes': size, 'sha256': digest, 'publicSha256': public_hash.hexdigest(),
        'publicBytes': public_size, 'verified': True}
    args.proof.parent.mkdir(parents=True, exist_ok=True)
    args.proof.write_text(json.dumps(proof, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(proof, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
