"""Publish one fully verified 4096-frame RGB MOV and verify all public bytes (v0.001)."""
import hashlib
from concurrent.futures import ThreadPoolExecutor, as_completed
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
from datetime import datetime, timezone
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[3]
REPO = 'MIkhailNkmnme/Binary-Drum-Machine'
TAG = 'primary-lower-4096-2026-12-11'
NAME = 'primary-lower-1-4096-600s-4k-rgb.mov'


def verify_public(url, source, size, expected):
    folder = source.parent / ('.' + source.name + '.public-verification')
    folder.mkdir(exist_ok=True)
    block = 64 * 1024 * 1024
    ranges = [(i, start, min(size - 1, start + block - 1)) for i, start in enumerate(range(0, size, block))]
    def download(item):
        index, start, end = item
        part = folder / ('part-%05d' % index)
        request = Request(url + '?verify=' + expected + '&range=' + str(start),
            headers={'User-Agent':'ZerkaliusCycleRelease/1.0', 'Range':'bytes=%d-%d' % (start, end)})
        actual = 0
        digest = hashlib.sha256()
        with urlopen(request, timeout=120) as response:
            if response.status != 206 or response.headers.get('Content-Range') != 'bytes %d-%d/%d' % (start, end, size):
                raise RuntimeError('Public range response differs from the exact requested interval')
            with part.open('wb') as stream:
                while chunk := response.read(1024 * 1024):
                    actual += len(chunk)
                    if actual > end - start + 1:
                        raise RuntimeError('Public range exceeds its requested interval')
                    stream.write(chunk)
                    digest.update(chunk)
        if actual != end - start + 1:
            raise RuntimeError('Incomplete public range')
        return {'index':index,'start':start,'end':end,'bytes':actual,'sha256':digest.hexdigest(),'status':206,'path':part}
    records = []
    completed = 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        for future in as_completed([pool.submit(download, item) for item in ranges]):
            record = future.result()
            completed += record['bytes']
            records.append(record)
            print(json.dumps({'phase':'parallel-public-download','downloadedBytes':completed,'total':size}), flush=True)
    digest = hashlib.sha256()
    position = 0
    for record in sorted(records, key=lambda entry:entry['start']):
        if record['start'] != position:
            raise RuntimeError('Gap or overlap in public ranges')
        with record['path'].open('rb') as stream:
            while chunk := stream.read(1024 * 1024):
                digest.update(chunk)
                position += len(chunk)
        if position != record['end'] + 1:
            raise RuntimeError('Public range file length changed')
    if position != size or digest.hexdigest() != expected:
        raise RuntimeError('Ordered complete public download differs from the original')
    for record in records:
        record.pop('path').unlink()
    try:
        folder.rmdir()
    except OSError:
        pass
    return {'method':'4 parallel HTTP ranges; strict status206/Content-Range; ordered SHA-256 of every byte',
            'bytes':position,'sha256':digest.hexdigest(),'ranges':sorted(records,key=lambda entry:entry['start'])}


def main(source, description, verify_only=False):
    source = source.resolve(strict=True)
    extension = source.suffix.lower()
    if extension != '.mov' or source.name != NAME or not 0 < source.stat().st_size < 2_000_000_000:
        raise ValueError('Expected the verified 4096-frame MOV smaller than 2 GB')
    with source.open('rb') as stream:
        signature = stream.read(12)
        if signature[4:8] != b'ftyp':
            raise ValueError('MOV signature missing')
        stream.seek(0)
        expected = hashlib.file_digest(stream, 'sha256').hexdigest()
    size = source.stat().st_size
    proof_dir = Path(__file__).parent / 'results'
    encoding_path = proof_dir / 'encoding.json'
    video_path = proof_dir / 'video-proof.json'
    render_path = proof_dir / 'render.json'
    encoding = json.loads(encoding_path.read_text(encoding='utf-8'))
    video = json.loads(video_path.read_text(encoding='utf-8'))
    if (encoding.get('first'), encoding.get('last'), encoding.get('count'), encoding.get('fps'),
        encoding.get('durationSeconds'), encoding.get('audio'), encoding.get('pixelScale')) != (1, 4096, 4096, '512/75', 600, False, 4):
        raise ValueError('Encoding proof is not the completed exact 4096-frame master')
    if (video.get('status'), video.get('first'), video.get('last'), video.get('frameCount'),
        video.get('fpsExpression'), video.get('durationExact'), video.get('audio')) != (
            'encoded-and-decoded-exact', 1, 4096, 4096, '512/75', '600', False):
        raise ValueError('Final pixel/timing verification is incomplete')
    if encoding['files'] != video['files'] or len(encoding['files']) != 1:
        raise ValueError('Encoding/video proofs disagree')
    approved = encoding['files'][0]
    if (approved['name'], approved['bytes'], approved['sha256'], approved['nativeRgbaHashesMatched'],
        approved['packetTimestampsChecked'], approved['timeBase'], approved['durationExact']) != (
            NAME, size, expected, 4096, 4096, '1/51200', '600'):
        raise ValueError('Media differs from the completed encode proof')
    padding = {'left':2, 'right':2, 'top':56, 'bottom':56, 'color':'#0b1620'}
    if encoding['padding'] != padding or video['delivery'] != {
        'width':4096, 'height':2160, 'scale':4, 'contentWidth':4092, 'contentHeight':2048, 'padding':padding}:
        raise ValueError('Verified 4K geometry differs')
    samples = video['full4kFramesCompared']
    if sorted(entry['frame'] for entry in samples) != [1, 256, 276, 2048, 4096] or not all(
        entry['all4x4BlocksExact'] and entry['allPaddingPixelsExact'] for entry in samples):
        raise ValueError('Full 4K block/padding checks incomplete')
    with render_path.open('rb') as handle:
        render_sha = hashlib.file_digest(handle, 'sha256').hexdigest()
    if render_sha != encoding['sourceProofSha256'] or render_sha != video['sourceProofSha256']:
        raise ValueError('Final native render proof differs')
    with (Path(__file__).parent/'scene.json').open('rb') as handle:
        if hashlib.file_digest(handle, 'sha256').hexdigest() != video['sourceSceneSha256']:
            raise ValueError('Saved source scene differs')
    print(json.dumps({'phase':'validated-master', 'name':NAME, 'bytes':size, 'sha256':expected}), flush=True)
    credential = subprocess.run(
        ['git', '-c', 'credential.interactive=false', 'credential', 'fill'],
        input=f'protocol=https\nhost=github.com\npath={REPO}.git\n\n', cwd=ROOT,
        env=dict(os.environ, GIT_TERMINAL_PROMPT='0'), text=True, capture_output=True)
    values = dict(line.split('=', 1) for line in credential.stdout.splitlines() if '=' in line)
    token = values.get('password')
    if credential.returncode or not token:
        raise RuntimeError('Existing GitHub credentials unavailable')

    def api(path, data=None):
        request = Request('https://api.github.com/repos/' + REPO + path,
            data=None if data is None else json.dumps(data, ensure_ascii=False).encode(),
            headers={'Authorization': 'Bearer ' + token, 'User-Agent': 'ZerkaliusCycleRelease/1.0',
                     'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'})
        with urlopen(request, timeout=60) as response:
            return json.load(response)

    try:
        release = api('/releases/tags/' + TAG)
    except HTTPError as error:
        if error.code != 404:
            raise
        release = api('/releases', {'tag_name': TAG,
            'target_commitish': subprocess.check_output(['git', 'ls-remote', '--exit-code', 'origin', 'refs/heads/main'], cwd=ROOT, text=True).split()[0],
            'name': 'Ромбовый Маятник · Нижний прямоугольник · 4096 кадров за 10 минут · 4K',
            'body': description.read_text(encoding='utf-8'),
            'draft': False, 'prerelease': False, 'make_latest': 'false'})
    assets = api('/releases/' + str(release['id']) + '/assets?per_page=100')
    asset = next((item for item in assets if item['name'] == source.name), None)
    if asset is None:
        if verify_only:
            raise RuntimeError('Verification-only mode never uploads a missing asset')
        target = urlsplit(release['upload_url'].split('{')[0])
        if target.scheme != 'https' or target.hostname != 'uploads.github.com':
            raise RuntimeError('Unexpected upload host')
        connection = http.client.HTTPSConnection(target.hostname, timeout=300)
        try:
            connection.putrequest('POST', target.path + '?' + urlencode({'name': source.name}))
            connection.putheader('Authorization', 'Bearer ' + token)
            connection.putheader('User-Agent', 'ZerkaliusCycleRelease/1.0')
            connection.putheader('Content-Type', 'video/quicktime')
            connection.putheader('Content-Length', str(size))
            connection.endheaders()
            with source.open('rb') as stream:
                sent = 0
                next_report = 64 * 1024 * 1024
                while chunk := stream.read(1024 * 1024):
                    connection.send(chunk)
                    sent += len(chunk)
                    if sent >= next_report:
                        print(json.dumps({'phase':'upload','bytes':sent,'total':size}), flush=True)
                        next_report += 64 * 1024 * 1024
            response = connection.getresponse()
            asset = json.loads(response.read())
            if response.status != 201:
                raise RuntimeError('Upload failed: HTTP ' + str(response.status))
        finally:
            connection.close()
    if asset.get('size') != size or asset.get('digest') != 'sha256:' + expected:
        raise RuntimeError('Asset digest mismatch; existing file was not replaced')
    url = asset['browser_download_url']
    if not url.startswith(f'https://github.com/{REPO}/releases/download/{TAG}/'):
        raise RuntimeError('Unexpected download URL')
    public_verification = verify_public(url, source, size, expected)
    proof = {'version': 1, 'verifiedAt': datetime.now(timezone.utc).isoformat(),
             'release': release['html_url'], 'name': source.name, 'url': url,
             'bytes': size, 'sha256': expected, 'verified': True,
             'frames':4096, 'fps':'512/75', 'durationSeconds':600, 'width':4096, 'height':2160, 'audio':False,
             'nativeRgbaHashesMatched':4096, 'packetTimestampsChecked':4096, 'sourceProofSha256':render_sha,
             'publicVerification':public_verification}
    output = Path(__file__).parent / 'results/github-release.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    previous = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'version': 1, 'release': release['html_url'], 'assets': []}
    previous['assets'] = [item for item in previous['assets'] if item['name'] != source.name] + [proof]
    output.write_text(json.dumps(previous, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(proof, ensure_ascii=True), flush=True)


if __name__ == '__main__':
    try:
        main(Path(sys.argv[1]), Path(sys.argv[2]), len(sys.argv) > 3 and sys.argv[3] == '--verify-only')
    except Exception as error:
        print('Publication failed: ' + type(error).__name__, file=sys.stderr)
        sys.exit(1)
