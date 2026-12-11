"""Bundle 100 native-engine wallpapers and publish a verified immutable ZIP (v0.001)."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[3]
REPO = 'MIkhailNkmnme/Binary-Drum-Machine'
TAG = 'wallpapers-native-frame512-2026-12-11'
HERE = Path(__file__).resolve().parent
BUNDLE_NAME = 'pendulum-frame512-100-native-wallpapers-4k.zip'


def digest_file(file):
    with file.open('rb') as handle:
        return hashlib.file_digest(handle, 'sha256').hexdigest()


def bundle(directory, description):
    directory = directory.resolve(strict=True)
    manifest = json.loads((directory/'manifest.json').read_text(encoding='utf-8'))
    if manifest['status'] != '100-native-engine-renders-decoded-exact' or len(manifest['files']) != 100 or manifest['uniqueImages'] != 100:
        raise ValueError('Complete exact native batch required')
    paths = []
    for item in manifest['files']:
        if not item['nativeEngineRender'] or not item['decodedEveryPixelExact'] or item['sourceFrame'] != 512:
            raise ValueError('Not an actual verified native-engine render')
        for key in ('file','nativeFile','sceneFile','urlFile','codeFile'):
            relative = item[key]
            target = (directory/relative).resolve(strict=True)
            if not target.is_relative_to(directory):
                raise ValueError('Bundle path outside source')
            paths.append((relative,target))
        if digest_file(directory/item['file']) != item['sha256'] or digest_file(directory/item['nativeFile']) != item['nativePngSha256']:
            raise ValueError('Native/full PNG changed after render')
    paths += [('manifest.json',directory/'manifest.json'),('contact-sheet.png',directory/'contact-sheet.png'),('README.md',description.resolve(strict=True))]
    if len(paths) != 503 or len(set(name for name,_ in paths)) != 503:
        raise ValueError('Expected exactly 503 unique ZIP members')
    members = [{'name':name,'bytes':file.stat().st_size,'sha256':digest_file(file)} for name,file in paths]
    destination = directory/BUNDLE_NAME
    if not destination.exists():
        temporary = destination.with_suffix('.partial.zip')
        with zipfile.ZipFile(temporary,'x') as archive:
            for name,file in paths:
                archive.write(file,name,compress_type=zipfile.ZIP_STORED if file.suffix=='.png' else zipfile.ZIP_DEFLATED)
        temporary.rename(destination)
    with zipfile.ZipFile(destination) as archive:
        if archive.namelist() != [m['name'] for m in members]:
            raise ValueError('Existing ZIP member order/content differs; not overwritten')
        for entry in members:
            blob=archive.read(entry['name'])
            if len(blob)!=entry['bytes'] or hashlib.sha256(blob).hexdigest()!=entry['sha256']:
                raise ValueError('ZIP member differs from source')
    proof={'version':1,'status':'503-members-native-bundle-verified','file':BUNDLE_NAME,'bytes':destination.stat().st_size,
           'sha256':digest_file(destination),'nativeFrames':100,'wallpapers':100,'scenes':100,'members':members}
    (HERE/'results/batch-bundle.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    return destination


def main(source, description):
    source = source.resolve(strict=True)
    if source.is_dir():
        source=bundle(source,description)
    extension = source.suffix.lower()
    if extension != '.zip' or source.name != BUNDLE_NAME or not 0 < source.stat().st_size < 2_000_000_000:
        raise ValueError('Expected the verified native wallpaper ZIP')
    with source.open('rb') as stream:
        signature = stream.read(12)
        if signature[:4] != b'PK\x03\x04':
            raise ValueError('ZIP signature missing')
        stream.seek(0)
        expected = hashlib.file_digest(stream, 'sha256').hexdigest()
    size = source.stat().st_size
    bundle_proof=json.loads((HERE/'results/batch-bundle.json').read_text(encoding='utf-8'))
    if (bundle_proof['file'],bundle_proof['bytes'],bundle_proof['sha256']) != (source.name,size,expected):
        raise ValueError('ZIP differs from verified native bundle')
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
            'name': 'Ромбовый Маятник · Кадр 512 · 100 родных раскрасок · 4K',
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
            connection.putheader('Content-Type', 'application/zip')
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
    output = Path(__file__).parent / 'results/batch-release.json'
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
