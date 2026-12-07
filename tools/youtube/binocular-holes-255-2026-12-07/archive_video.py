"""v0.002: archive verified MP4, lossless MOV and synthesized WAV in R2."""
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
    parser.add_argument('--sha256', required=True, help='SHA-256 of the verified artifact')
    args = parser.parse_args()
    source = args.file.resolve(strict=True)
    size = source.stat().st_size
    media_types = {'.mp4': 'video/mp4', '.mov': 'video/quicktime', '.wav': 'audio/wav'}
    if source.suffix.lower() not in media_types or not 0 < size < 5_000_000_000:
        raise RuntimeError('Expected a nonempty MP4, MOV or WAV under 5 GB')
    with source.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    if not re.fullmatch(r'[a-f0-9]{64}', args.sha256) or digest != args.sha256:
        raise RuntimeError('File SHA-256 differs from the approved artifact; no upload started')
    endpoint = os.environ['ZERKALIUS_R2_ENDPOINT']
    if not re.fullmatch(r'https://[a-f0-9]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com', endpoint):
        raise RuntimeError('Unexpected R2 endpoint')
    bucket = 'zerkalius-media'
    key = f'video/binocular-holes-255-2026-12-07/{digest}/{source.name}'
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
                ContentLength=size, ContentType=media_types[source.suffix.lower()],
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
    temporary = args.proof.with_suffix('.tmp')
    temporary.write_text(json.dumps(proof, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(args.proof)
    print(json.dumps(proof, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
