"""Bundle 100 existing PNG wallpapers, publish the ZIP, verify public bytes (v0.001)."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import struct
import zipfile
import zlib
from datetime import datetime, timezone
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[3]
REPO = 'MIkhailNkmnme/Binary-Drum-Machine'
TAG = 'wallpapers-frame2048-2026-12-11'
HERE = Path(__file__).resolve().parent
BUNDLE_NAME = 'pendulum-frame2048-100-wallpapers-4k.zip'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate_png(data, width, height):
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('PNG signature missing')
    offset, chunks, compressed, header = 8, [], bytearray(), None
    while offset < len(data):
        if offset + 12 > len(data):
            raise ValueError('Truncated PNG chunk')
        length = struct.unpack('>I', data[offset:offset + 4])[0]
        kind = data[offset + 4:offset + 8]
        end = offset + 8 + length
        if end + 4 > len(data):
            raise ValueError('Truncated PNG payload')
        payload = data[offset + 8:end]
        if zlib.crc32(kind + payload) != struct.unpack('>I', data[end:end + 4])[0]:
            raise ValueError('PNG chunk CRC mismatch')
        chunks.append(kind.decode('ascii'))
        if kind == b'IHDR':
            header = struct.unpack('>IIBBBBB', payload)
        elif kind == b'IDAT':
            compressed.extend(payload)
        offset = end + 4
        if kind == b'IEND':
            if length or offset != len(data):
                raise ValueError('PNG trailing bytes or invalid IEND')
            break
    if not chunks or chunks[0] != 'IHDR' or chunks[-1] != 'IEND' or chunks.count('IHDR') != 1:
        raise ValueError('Invalid PNG chunk sequence')
    if header[:3] != (width, height, 8) or header[3] not in (2, 6) or header[4:] != (0, 0, 0):
        raise ValueError('Expected non-interlaced 8-bit RGB/RGBA PNG with exact dimensions')
    stride = width * (3 if header[3] == 2 else 4) + 1
    decoder = zlib.decompressobj()
    decoded = decoder.decompress(compressed, stride * height + 1)
    if len(decoded) != stride * height or not decoder.eof or decoder.unused_data or decoder.unconsumed_tail:
        raise ValueError('PNG scanline stream differs from dimensions')
    if any(decoded[row * stride] > 4 for row in range(height)):
        raise ValueError('Invalid PNG scanline filter')
    return {'width': width, 'height': height, 'chunkCrcs': True, 'scanlines': height}


def build_bundle(folder, description):
    manifest_path = folder / 'manifest.json'
    manifest_bytes = manifest_path.read_bytes()
    if manifest_bytes != (HERE / 'results/manifest.json').read_bytes():
        raise ValueError('Archive manifest differs from the committed-render proof')
    manifest = json.loads(manifest_bytes)
    entries = manifest['files']
    if (manifest['status'] != '100-rendered-and-decoded-exact' or len(entries) != 100
            or manifest['source']['engine'] != 'ordinary-rhomb-pendulum' or manifest['source']['frame'] != 2048):
        raise ValueError('Expected completed 100 wallpapers of ordinary frame2048')
    readme = description.read_bytes()
    readme_path = folder / 'README.md'
    if readme_path.exists() and readme_path.read_bytes() != readme:
        raise ValueError('Existing bundle README differs; not overwritten')
    if not readme_path.exists():
        readme_path.write_bytes(readme)
    members = []
    for number, entry in enumerate(entries, 1):
        name = 'pendulum-2048-%03d.png' % number
        if entry['index'] != number or entry['file'] != name or (entry['width'], entry['height']) != (4096, 2160):
            raise ValueError('Unexpected wallpaper order/name/dimensions')
        data = (folder / name).read_bytes()
        if len(data) != entry['bytes'] or digest(data) != entry['sha256']:
            raise ValueError('Wallpaper differs from renderer proof: ' + name)
        validation = validate_png(data, 4096, 2160)
        members.append({'name': name, 'bytes': len(data), 'sha256': digest(data), 'png': validation})
    contact = manifest['contactSheet']
    if contact['file'] != 'contact-sheet.png':
        raise ValueError('Unexpected contact sheet path')
    data = (folder / contact['file']).read_bytes()
    if len(data) != contact['bytes'] or digest(data) != contact['sha256']:
        raise ValueError('Contact sheet differs from renderer proof')
    validation = validate_png(data, contact['width'], contact['height'])
    members.append({'name': contact['file'], 'bytes': len(data), 'sha256': digest(data), 'png': validation})
    for name in ['manifest.json', 'README.md']:
        data = (folder / name).read_bytes()
        members.append({'name': name, 'bytes': len(data), 'sha256': digest(data)})
    destination = folder / BUNDLE_NAME
    if not destination.exists():
        partial = destination.with_suffix('.zip.partial')
        with zipfile.ZipFile(partial, 'x', compression=zipfile.ZIP_STORED) as archive:
            for member in members:
                info = zipfile.ZipInfo(member['name'], date_time=(2026, 12, 11, 0, 0, 0))
                info.external_attr = 0o100644 << 16
                archive.writestr(info, (folder / member['name']).read_bytes())
        verify_bundle(partial, members)
        partial.rename(destination)
    verify_bundle(destination, members)
    proof = {'version': 1, 'status': 'bundled-and-members-verified', 'file': destination.name,
             'bytes': destination.stat().st_size, 'sha256': digest(destination.read_bytes()),
             'manifestSha256': digest(manifest_bytes), 'pngCount': 100, 'memberCount': len(members),
             'sourceFrame': 2048, 'sourceEngine': 'ordinary-rhomb-pendulum',
             'geometry': manifest['geometry'], 'members': members,
             'verification': {'allMemberSha256Exact': True, 'allZipCrcsExact': True,
                              'allPngChunksAndScanlinesValid': True}}
    (HERE / 'results/bundle.json').write_text(json.dumps(proof, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return destination


def verify_bundle(source, members):
    with zipfile.ZipFile(source) as archive:
        names = archive.namelist()
        if names != [member['name'] for member in members] or len(set(names)) != 103:
            raise ValueError('ZIP must contain exactly the 103 expected unique members')
        for member in members:
            data = archive.read(member['name'])  # zipfile also verifies the CRC.
            if len(data) != member['bytes'] or digest(data) != member['sha256']:
                raise ValueError('ZIP member differs from the source: ' + member['name'])


def main(source, description):
    source = source.resolve(strict=True)
    if source.is_dir():
        source = build_bundle(source, description)
    extension = source.suffix.lower()
    if extension != '.zip' or source.name != BUNDLE_NAME or not 0 < source.stat().st_size < 2_000_000_000:
        raise ValueError('Expected the verified wallpaper ZIP smaller than 2 GB')
    bundle = json.loads((HERE / 'results/bundle.json').read_text(encoding='utf-8'))
    verify_bundle(source, bundle['members'])
    with source.open('rb') as stream:
        expected = hashlib.file_digest(stream, 'sha256').hexdigest()
    size = source.stat().st_size
    if expected != bundle['sha256'] or size != bundle['bytes']:
        raise ValueError('ZIP differs from the completed bundle proof')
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
        remote_main = subprocess.check_output(
            ['git', 'ls-remote', '--exit-code', 'origin', 'refs/heads/main'], cwd=ROOT, text=True).split()
        if len(remote_main) != 2 or remote_main[1] != 'refs/heads/main' or len(remote_main[0]) != 40:
            raise RuntimeError('Cannot determine the published main commit')
        release = api('/releases', {'tag_name': TAG,
            'target_commitish': remote_main[0],
            'name': 'Ромбовый Маятник · Кадр 2048 · 100 обоев 4K',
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
    output = Path(__file__).parent / 'results/github-release.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    previous = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'version': 1, 'release': release['html_url'], 'assets': []}
    previous['assets'] = [item for item in previous['assets'] if item['name'] != source.name] + [proof]
    output.write_text(json.dumps(previous, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    bundle['publication'] = proof
    (HERE / 'results/bundle.json').write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(proof, ensure_ascii=True), flush=True)


if __name__ == '__main__':
    try:
        if len(sys.argv) == 4 and sys.argv[3] == '--bundle-only':
            bundle_path = build_bundle(Path(sys.argv[1]).resolve(strict=True), Path(sys.argv[2]))
            print(json.dumps({'status': 'bundled-only-not-published', 'file': str(bundle_path)}))
        elif len(sys.argv) == 3:
            main(Path(sys.argv[1]), Path(sys.argv[2]))
        else:
            raise ValueError('Usage: publish_release.py FOLDER_OR_ZIP RELEASE.md [--bundle-only]')
    except Exception as error:
        print('Publication failed: ' + type(error).__name__, file=sys.stderr)
        sys.exit(1)
