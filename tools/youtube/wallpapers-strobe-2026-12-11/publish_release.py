"""Publish immutable verified MOV/MP4 assets and verify all public bytes (v0.001)."""
import hashlib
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
TAG = 'wallpapers-strobe-2026-12-11'


def main(source, description):
    source = source.resolve(strict=True)
    extension = source.suffix.lower()
    if extension not in ('.mov', '.mp4') or not 0 < source.stat().st_size < 2_000_000_000:
        raise ValueError('Expected one verified MOV or MP4 smaller than 2 GB')
    with source.open('rb') as stream:
        signature = stream.read(12)
        if signature[4:8] != b'ftyp':
            raise ValueError('MOV/MP4 signature missing')
        stream.seek(0)
        expected = hashlib.file_digest(stream, 'sha256').hexdigest()
    size = source.stat().st_size
    encode_proof = json.loads((Path(__file__).parent / 'results/encode.json').read_text(encoding='utf-8'))
    approved = next((entry for key, entry in encode_proof.items() if key in ('master', 'convenience') and entry['file'] == source.name), None)
    if not approved or (approved['bytes'], approved['sha256']) != (size, expected):
        raise ValueError('Media differs from the completed encode proof')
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
            'name': 'Ромбовый Маятник · 100 палитр кадра 2048 · Стробоскоп · 4K',
            'body': description.read_text(encoding='utf-8'),
            'draft': False, 'prerelease': False, 'make_latest': 'false'})
    assets = api('/releases/' + str(release['id']) + '/assets?per_page=100')
    asset = next((item for item in assets if item['name'] == source.name), None)
    if asset is None:
        target = urlsplit(release['upload_url'].split('{')[0])
        if target.scheme != 'https' or target.hostname != 'uploads.github.com':
            raise RuntimeError('Unexpected upload host')
        connection = http.client.HTTPSConnection(target.hostname, timeout=300)
        try:
            connection.putrequest('POST', target.path + '?' + urlencode({'name': source.name}))
            connection.putheader('Authorization', 'Bearer ' + token)
            connection.putheader('User-Agent', 'ZerkaliusCycleRelease/1.0')
            connection.putheader('Content-Type', 'video/mp4' if extension == '.mp4' else 'video/quicktime')
            connection.putheader('Content-Length', str(size))
            connection.endheaders()
            with source.open('rb') as stream:
                while chunk := stream.read(1024 * 1024):
                    connection.send(chunk)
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
    digest = hashlib.sha256()
    actual_size = 0
    with urlopen(Request(url, headers={'User-Agent': 'ZerkaliusCycleRelease/1.0'}), timeout=120) as response:
        while chunk := response.read(1024 * 1024):
            digest.update(chunk)
            actual_size += len(chunk)
    if digest.hexdigest() != expected or actual_size != size:
        raise RuntimeError('Public download differs from the original')
    proof = {'version': 1, 'verifiedAt': datetime.now(timezone.utc).isoformat(),
             'release': release['html_url'], 'name': source.name, 'url': url,
             'bytes': size, 'sha256': expected, 'verified': True}
    output = Path(__file__).parent / 'results/github-release.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    previous = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'version': 1, 'release': release['html_url'], 'assets': []}
    previous['assets'] = [item for item in previous['assets'] if item['name'] != source.name] + [proof]
    output.write_text(json.dumps(previous, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(proof, ensure_ascii=True), flush=True)


if __name__ == '__main__':
    try:
        main(Path(sys.argv[1]), Path(sys.argv[2]))
    except Exception as error:
        print('Publication failed: ' + type(error).__name__, file=sys.stderr)
        sys.exit(1)
