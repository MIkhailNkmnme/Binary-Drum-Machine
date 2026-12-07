"""v0.001: independent GitHub mirror of six verified atlas downloads."""
import concurrent.futures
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

ROOT = Path(__file__).resolve().parents[2]
REPO = 'MIkhailNkmnme/Binary-Drum-Machine'
TAG = 'atlas-1024-q2-2026-12-07'
RESEARCH = ROOT / 'issledovanie/scale-atlas-1024-q2'


def main(folder):
    manifest = json.loads((RESEARCH / 'results/manifest.json').read_text(encoding='utf-8-sig'))
    bundle = json.loads((RESEARCH / 'results/originals-bundle.json').read_text(encoding='utf-8-sig'))
    files = manifest['files'] + [bundle]
    for item in files:
        source = folder / item['name']
        with source.open('rb') as stream:
            digest = hashlib.file_digest(stream, 'sha256').hexdigest()
        if digest != item['sha256'] or source.stat().st_size != item['bytes']:
            raise RuntimeError('Local artifact changed; nothing uploaded')
    env = dict(os.environ, GIT_TERMINAL_PROMPT='0')
    credential_result = subprocess.run(
        ['git', '-c', 'credential.interactive=false', 'credential', 'fill'],
        input=f'protocol=https\nhost=github.com\npath={REPO}.git\n\n',
        cwd=ROOT, env=env, text=True, capture_output=True, check=False)
    credentials = dict(line.split('=', 1) for line in credential_result.stdout.splitlines() if '=' in line)
    token = credentials.get('password')
    if credential_result.returncode or not token:
        raise RuntimeError('Existing GitHub credentials unavailable')

    def api(path, data=None):
        request = Request('https://api.github.com/repos/' + REPO + path,
            data=None if data is None else json.dumps(data, ensure_ascii=False).encode(),
            headers={'Authorization': 'Bearer ' + token, 'User-Agent': 'ZerkaliusAtlasRelease/1.0',
                     'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'})
        with urlopen(request, timeout=60) as response:
            return json.load(response)

    try:
        release = api('/releases/tags/' + TAG)
    except HTTPError as error:
        if error.code != 404:
            raise
        release = api('/releases', {'tag_name': TAG,
            'target_commitish': 'c2967d02f74976fa3533fd634c994acf67339cd4',
            'name': 'Атлас 1024 ÷2 · пять GIF в исходном размере',
            'body': 'Все 256 доступных кадров 4…1024, шаг 4, 12 кадров/с, 21,33 с. '
                    'Общий GIF: четыре фазы 2×2, 3070×1024. Отдельные: 1535×512. '
                    'Точные цвета и прозрачность; ZIP содержит те же пять оригиналов.\n\n'
                    'Исследование, исходники и проверки: https://1001100.online/issledovanie/scale-atlas-1024-q2/',
            'draft': False, 'prerelease': False, 'make_latest': 'false'})
    existing = {a['name']: a for a in api('/releases/' + str(release['id']) + '/assets?per_page=100')}
    target = urlsplit(release['upload_url'].split('{')[0])
    if target.scheme != 'https' or target.hostname != 'uploads.github.com':
        raise RuntimeError('Unexpected GitHub upload target')

    def publish(item):
        asset = existing.get(item['name'])
        if asset is None:
            connection = http.client.HTTPSConnection(target.hostname, timeout=300)
            try:
                connection.putrequest('POST', target.path + '?' + urlencode({'name': item['name']}))
                connection.putheader('Authorization', 'Bearer ' + token)
                connection.putheader('User-Agent', 'ZerkaliusAtlasRelease/1.0')
                connection.putheader('Content-Type', 'image/gif' if item['name'].endswith('.gif') else 'application/zip')
                connection.putheader('Content-Length', str(item['bytes']))
                connection.endheaders()
                with (folder / item['name']).open('rb') as stream:
                    while block := stream.read(1024 * 1024):
                        connection.send(block)
                response = connection.getresponse()
                asset = json.loads(response.read())
                if response.status != 201:
                    raise RuntimeError('Asset upload failed: HTTP ' + str(response.status))
            finally:
                connection.close()
        if asset.get('size') != item['bytes'] or asset.get('digest') != 'sha256:' + item['sha256']:
            raise RuntimeError('Existing asset or uploaded digest mismatch; no replacement attempted')
        url = asset['browser_download_url']
        if not url.startswith('https://github.com/' + REPO + '/releases/download/' + TAG + '/'):
            raise RuntimeError('Unexpected public asset URL')
        digest = hashlib.sha256()
        size = 0
        with urlopen(Request(url, headers={'User-Agent': 'ZerkaliusAtlasVerification/1.0'}), timeout=120) as response:
            while block := response.read(1024 * 1024):
                digest.update(block)
                size += len(block)
        if digest.hexdigest() != item['sha256'] or size != item['bytes']:
            raise RuntimeError('Public bytes differ from original')
        print(item['name'] + ': public SHA-256 verified', flush=True)
        return {'name': item['name'], 'url': url, 'bytes': size, 'sha256': digest.hexdigest(), 'verified': True}

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        proof_files = list(pool.map(publish, files))
    proof = {'version': 1, 'verifiedAt': datetime.now(timezone.utc).isoformat(),
             'release': release['html_url'], 'releaseId': release['id'], 'files': proof_files}
    (RESEARCH / 'results/github-release.json').write_text(json.dumps(proof, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(proof['release'], flush=True)


if __name__ == '__main__':
    try:
        main(Path(sys.argv[1]).resolve(strict=True))
    except Exception as error:
        print('Mirror publication failed: ' + type(error).__name__, file=sys.stderr)
        sys.exit(1)
