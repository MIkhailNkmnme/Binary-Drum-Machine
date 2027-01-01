"""Stage tracked files, verified media redirects and both builds of the current Draft 2."""
import argparse
import base64
import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path, PurePosixPath
from urllib.parse import urljoin, urlsplit


PINNED_SOURCE_PATHS = {
    'tools/youtube/fractal-9128-2026-12-05/score-features.json',
    'tools/youtube/fractal-rhombs-9128-2026-12-05/score-features.json',
    'tools/youtube/primary-lower-4096-2026-12-11/results/render.json',
    'tools/youtube/primary-lower-4096-2026-12-11/results/render-range-0001-1024.json',
    'tools/youtube/phase-cycle-2026-12-11/results/render-video-frames.json.gz',
    'tools/youtube/side-constructor-1024-19-2026-12-13/fast-sides.cjs',
    'tools/youtube/side-constructor-1024-19-2026-12-13/finish.py',
    'tools/youtube/side-constructor-1024-19-2026-12-13/render.cjs',
    'tools/youtube/side-constructor-1024-19-2026-12-13/results.json',
}
CAPTURE = re.compile(r'issledovanie/kraftwerk-glyph15/captures/s[0-9]{4}\.png')
RAW_ROOT = 'https://raw.githubusercontent.com/MIkhailNkmnme/Binary-Drum-Machine/'


# Keep local generation paths intact. Published pages embed the verified R2
# addresses, including those built dynamically by the frame and atlas viewers.
MEDIA_COMMIT = '2616551accd61351aa64119b874163db4dd19030'
# These pages also construct URLs at runtime or need readable media bytes.
MEDIA_PAGES = (
    'rezultaty/Zerkalius-rezultaty.html',
    'issledovanie/bitnokol/control/lower-1024-1025/index.html',
    'issledovanie/horrorius-screen-symmetry/index.html',
    'mayatnik/music-carpet/index.html',
    'issledovanie/image-journal/rhomb-collection/gifs.html',
    'issledovanie/phone-theme/index.html',
    'issledovanie/pendulum-music/index.html',
    'issledovanie/desktop-wallpapers/index.html',
    'issledovanie/desktop-wallpapers/rhomb-1024/index.html',
    'issledovanie/image-journal/index.html',
    'issledovanie/image-journal/rhomb-collection/wallpapers.html',
    'issledovanie/image-journal/rhomb-collection/frame.html',
    'issledovanie/wolfram-nks/romb-atlas.html',
    'issledovanie/wolfram-nks/romb-contact-atlas.html',
    'issledovanie/wolfram-nks/romb-gif-view.html',
    'issledovanie/wolfram-nks/romb-search.html',
)


MEDIA_CATALOGS = (
    'music/catalog.json',
    'issledovanie/phone-theme/music.json',
    'issledovanie/phone-theme/sms.json',
    'issledovanie/phone-theme/live/manifest.json',
    'issledovanie/horrorius-full-N2048-n96/manifest.json',
    'issledovanie/horrorius-scale-N2048-n96/manifest.json',
    'issledovanie/horrorius-scale-N2048-n96/one-motif-selection.json',
    'issledovanie/horrorius-screen-symmetry/report.json',
    'issledovanie/image-journal/atlas/recordings/manifest.json',
    'mayatnik/audio-examples/videos.json',
    'wolfram/community-images.json',
    'issledovanie/phone-theme/wallpapers.json',
    'issledovanie/phone-theme/wallpapers-geometric.json',
    'issledovanie/image-journal/rhomb-collection/gifs/index.json',
    'issledovanie/wolfram-nks/print/figure-manifest.json',
    'issledovanie/kraftwerk-glyph22/drafts/witnesses/samples.json',
    'issledovanie/pendulum-music/berlin-cycle/score.json',
)


def media_links(output, records):
    mirrored = set()
    files = {'/' + item['path']: item['url'] for item in records}

    def resolve(page, value):
        if not re.search(r'\.(?:png|gif|svg|mp[34]|m4r|wav|pdf|webm|webp|zip|txt)(?:[?#]|$)', value):
            return value
        target = urlsplit(urljoin('/' + page, value.replace('\\', '/')))
        if target.path not in files or (target.netloc and target.netloc != '1001100.online'):
            return value
        if target.scheme not in ('', 'https'):
            return value
        return urlsplit(files[target.path])._replace(query=target.query, fragment=target.fragment).geturl()

    # Local filenames stay available for generators. Public catalogs also give
    # a direct URL for each archived source, including Windows-style paths.
    def rewrite_catalog(page, data):
        if isinstance(data, list):
            for entry in data:
                rewrite_catalog(page, entry)
        elif isinstance(data, dict):
            for key, value in list(data.items()):
                if not isinstance(value, str):
                    rewrite_catalog(page, value)
                elif key in ('poster', 'url', 'thumb', 'svg', 'src', 'mp3', 'm4r', 'wav', 'audio', 'video'):
                    data[key] = resolve(page, value)
                elif key in ('file', 'path', 'tileFile', 'inputFile', 'source', 'caseFile', 'output', 'pixelDuplicateOf'):
                    url = resolve(page, value)
                    if url != value:
                        data.setdefault('url' if key in ('file', 'path') else key + 'Url', url)

    for page in MEDIA_CATALOGS:
        path = output / page
        data = json.loads(path.read_text(encoding='utf-8-sig'))
        # These two catalogs store paths relative to their parent section.
        base = {'mayatnik/audio-examples/videos.json': 'mayatnik/',
                'issledovanie/phone-theme/live/manifest.json': 'issledovanie/phone-theme/'}
        rewrite_catalog(base.get(page, page), data)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    downloads = {name: url for name, url in files.items() if not name.endswith('.zip')}
    script = output / 'tools/pages-media/images.js'
    js = script.read_text(encoding='utf-8').replace('/* IMAGE_URLS */ {}', json.dumps(downloads))
    js = js.replace('/* RAW_BASE */', RAW_ROOT + MEDIA_COMMIT)
    script.write_text(js, encoding='utf-8')
    version = hashlib.sha256(js.encode()).hexdigest()[:12]
    tag = f'<script src="/tools/pages-media/images.js?v={version}"></script>'
    # Resolve literal references relative to the page, including cross-section links.
    attr = re.compile(r"""(\b(?:href|src|poster)=)(["'])([^"'<>]+)\2""")
    for path in output.rglob('*.html'):
        page = path.relative_to(output).as_posix()
        def replace_link(match):
            prefix, quote, value = match.groups()
            remote = resolve(page, value)
            # The long research page should still animate without the media host.
            # Keep its embedded GIFs on Pages and retain the verified R2 link for retry.
            if page == 'issledovanie/Zerkalius-issledovanie.html' and prefix == 'src=' and remote != value:
                source = urlsplit(urljoin('/' + page, value)).path
                if source.endswith('.gif') and source in files:
                    mirrored.add(source[1:])
                    return match[0] + ' data-gif-backup=' + quote + files[source] + quote
            return prefix + quote + remote + quote
        original = path.read_text(encoding='utf-8')
        html = attr.sub(replace_link, original)
        panel = 'mayatnik-template-panel.js?v=' in html
        if panel:
            html = re.sub(r'(mayatnik-template-panel\.js\?v=\d+)', r'\1&amp;media=' + version, html)
        if page in MEDIA_PAGES or panel or (html != original and ' download' in html):
            # Several research documents omit the optional <head> tags.
            html, count = re.subn(r'<meta\s+charset=[^>]+>', lambda m: m[0] + tag, html, count=1, flags=re.I)
            if not count:
                raise RuntimeError(f'Unable to install the media resolver on {page}')
        if html != original:
            path.write_text(html, encoding='utf-8')

    css = output / 'issledovanie/image-journal/style.css'
    text = css.read_text(encoding='utf-8')
    sprite = resolve('issledovanie/image-journal/style.css', 'xoroxorius-frames.gif')
    css.write_text(text.replace('url("xoroxorius-frames.gif")', f'url("{sprite}")'), encoding='utf-8')
    return mirrored


def site_icons(output):
    """Install one tab icon after generating the tablet and standalone pages."""
    svg = (output / 'favicon.svg').read_bytes()
    version = hashlib.sha256(svg).hexdigest()[:12]
    links = (
        f'<link rel="icon" type="image/x-icon" href="/favicon.ico?v={version}">\n'
        f'<link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg?v={version}">\n'
        f'<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v={version}">'
    )
    # The downloadable player only allows data: and blob: images.
    embedded = '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,' + base64.b64encode(svg).decode('ascii') + '">'
    previous = re.compile(r"""<link\b[^>]*\srel\s*=\s*["'](?:shortcut\s+icon|icon|apple-touch-icon)["'][^>]*>""", re.I)
    # Some pages omit <head>, and Kubits uses the HTTP-equiv charset form.
    charset = re.compile(r'<meta\b[^>]*\bcharset\s*=[^>]*>', re.I)
    count = 0
    for path in output.rglob('*.html'):
        html = previous.sub('', path.read_text(encoding='utf-8'))
        marker = charset.search(html)
        if not marker:
            raise RuntimeError(f'Cannot place the site icon on {path}')
        tags = embedded if path == output / 'player-offline.html' else links
        end = marker.end()
        path.write_text(html[:end] + '\n' + tags + html[end:], encoding='utf-8')
        count += 1
    return count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    output = args.output.resolve()
    if output == root or output in root.parents or output.exists():
        raise RuntimeError('Output must be a new directory, never the repository or its parent')
    manifest = json.loads((root / 'tools/pages-media/manifest.json').read_text(encoding='utf-8-sig'))
    proof = json.loads((root / 'tools/pages-media/results/verified.json').read_text(encoding='utf-8-sig'))
    verified = {item['path']: item for item in proof['files']}
    # Retain any study frame used inline, including posters and future changes.
    study = (root / 'issledovanie/kraftwerk-glyph15/index.html').read_text(encoding='utf-8')
    excluded = {}
    entries = [(item, False) for item in manifest['files']]
    entries.extend((item, True) for item in manifest.get('pinnedSources', []))
    for item, pinned in entries:
        path = PurePosixPath(item['path'])
        if path.is_absolute() or '..' in path.parts or str(path) in excluded:
            raise RuntimeError('Invalid or duplicate manifest path')
        source = root.joinpath(*path.parts)
        if source.is_symlink() or not source.is_file() or source.resolve().is_relative_to(root) is False:
            raise RuntimeError(f'Invalid media source: {path}')
        if pinned:
            expected = re.escape(RAW_ROOT) + '[0-9a-f]{40}/' + re.escape(str(path))
            capture = CAPTURE.fullmatch(str(path))
            if not (capture or str(path) in PINNED_SOURCE_PATHS) or not re.fullmatch(expected, item['url']):
                raise RuntimeError(f'Unexpected pinned Git source: {path}')
            if capture and path.name in study:
                continue
            # Raw serves the Git blob, including LF on Windows checkouts.
            original = subprocess.check_output(['git', 'show', ':' + str(path)], cwd=root)
            size, digest = len(original), hashlib.sha256(original).hexdigest()
        else:
            url = urlsplit(item['url'])
            if url.scheme != 'https' or url.netloc != 'media.1001100.online' or url.query or url.fragment:
                raise RuntimeError(f'Unexpected public media URL: {path}')
            if path.suffix == '.svg':
                # Windows checkouts may use CRLF. R2 serves the original Git bytes.
                original = subprocess.check_output(['git', 'show', ':' + str(path)], cwd=root)
                size, digest = len(original), hashlib.sha256(original).hexdigest()
            else:
                size = source.stat().st_size
                with source.open('rb') as stream:
                    digest = hashlib.file_digest(stream, 'sha256').hexdigest()
        record = verified.get(str(path), {})
        if (size != item['bytes'] or digest != item['sha256'] or record.get('verified') is not True
                or record.get('sha256') != digest or record.get('publicSha256') != digest
                or record.get('publicBytes') != size or record.get('url') != item['url']):
            raise RuntimeError(f'Missing or mismatched public verification: {path}')
        excluded[str(path)] = item
    tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=root).decode('utf-8').split('\0')
    missing = set(excluded) - set(tracked)
    if missing:
        raise RuntimeError(f'Manifest originals must remain tracked: {sorted(missing)}')
    output.mkdir(parents=True)
    for name in tracked:
        # The repository includes a directly openable draft. Published copies
        # are always generated below from the current shared template.
        if not name or name in excluded or name.startswith('.git') or name == 'mayatnik/romb-2.html':
            continue
        source = root / name
        if source.is_symlink() or not source.is_file():
            raise RuntimeError(f'Pages requires regular tracked files: {name}')
        target = output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if source.suffix == '.html' and b'bitoteka.js?v=8' in (body := source.read_bytes()):
            target.write_bytes(body.replace(b'bitoteka.js?v=8', b'bitoteka.js?v=9'))
        elif name == 'mayatnik/mayatnik-axis-4096-data.js':
            # Only drop indentation before numeric array records in this generated catalogue.
            target.write_bytes(re.sub(rb'(?m)^ +(?=\[\d+,)', b'', source.read_bytes()))
        elif name in ('mayatnik/mayatnik-rhomb-video-presets.js',
                    'tools/mayatnik-journal/sides-xor-1024-1093/phone/player.js'):
            content = re.sub(rb'(?m)^ +', b'', source.read_bytes())
            if name.endswith('video-presets.js'):
                # Compact only the JSON array. Preserve the JS header, including
                # line comments, and every byte inside the original JSON strings.
                header, marker, data = content.partition(b'window.MayatnikRhombVideoPresets = ')
                data = re.sub(rb'(?m)^("[A-Za-z0-9_-]+":) +', rb'\1', data)
                content = header + marker + b''.join(data.splitlines()) + b'\n'
            target.write_bytes(content)
        elif name == 'mayatnik/romb.html':
            # Both published drafts share this inline stylesheet.
            html = source.read_text(encoding='utf-8')
            start = html.index('<style>') + len('<style>')
            end = html.index('</style>', start)
            css = re.sub(r'(?m)^ +', '', html[start:end])
            # Preserve the line break and every text node inside the tags.
            markup = re.sub(r'(?m)^ +(?=</?[a-zA-Z]|(?:aria-[\w-]+|data-[\w-]+|title|id|type|class|value|name|role|style|tabindex|checked|hidden|disabled|min|max|step)=)', '', html[end:])
            target.write_text(html[:start] + css + markup, encoding='utf-8')
        else:
            shutil.copyfile(source, target)
    for name in media_links(output, manifest['files']):
        target = output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / name, target)
        excluded.pop(name)
    draft = output / 'mayatnik/romb-2.html'
    template = (output / 'mayatnik/romb.html').read_text(encoding='utf-8')
    html = template.replace('<html lang="ru">', '<html lang="ru" class="romb-draft-two">', 1)
    if draft.exists() or html == template:
        raise RuntimeError('Cannot stage the second Rhomb Pendulum draft')
    script_version = re.search(r'src="mayatnik-rhomb-pendulum\.js\?v=([0-9]+)"', template)
    version_slot = '<small data-romb-draft-version></small>'
    if script_version is None or version_slot not in html:
        raise RuntimeError('The Rhomb Pendulum draft needs a script version and a version label')
    version = '0.' + script_version.group(1).zfill(3)
    html = html.replace(version_slot, f'<small data-romb-draft-version>{version}</small>', 1)
    html = re.sub(r'<title>Зеркалиус · Ромбовый Маятник v[0-9.]+</title>',
                  f'<title>Ромбовый Маятник · Черновик 2 v{version}</title>', html, count=1)
    draft.write_text(html, encoding='utf-8')
    # All entry points and workers resolve relative to the same /mayatnik/ directory.
    subprocess.run(['node', str(root / 'tools/romb-tablet/build.cjs'),
                    str(draft), str(draft.parent)], cwd=root, check=True)
    from player_offline import build_reader
    build_reader(output, draft)
    subprocess.run(['node', str(root / 'tools/romb-tablet/flat-css.cjs'), str(draft.parent)], cwd=root, check=True)
    # Keep the standalone Kvatroskop pages in sync with the live editor.
    from kvadrotron_pages import render_pages
    render_pages(output / 'issledovanie' / 'kvadrotron')
    icon_pages = site_icons(output)
    redirects = {('/' + name): item['url'] for name, item in excluded.items()}
    (output / 'asset-redirects.json').write_text(json.dumps(redirects, ensure_ascii=False) + '\n', encoding='utf-8')
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    # Measure the finished tree, including generated compatibility assets, redirects
    # and the report itself. Its byte count can change the number of digits.
    sizes = [p.stat().st_size for p in output.rglob('*') if p.is_file()]
    total = sum(sizes)
    report = {'version': 1, 'commit': commit, 'files': len(sizes) + 1, 'bytes': total, 'iconPages': icon_pages,
              'offloadedFiles': len(excluded), 'offloadedBytes': sum(item['bytes'] for item in excluded.values())}
    while True:
        payload = (json.dumps(report, indent=2) + '\n').encode('utf-8')
        if report['bytes'] == total + len(payload):
            break
        report['bytes'] = total + len(payload)
    (output / 'pages-build.json').write_bytes(payload)
    if report['bytes'] >= 980_000_000:
        raise RuntimeError(f"Staging exceeds the 980 MB budget: {report['bytes']}")
    print(json.dumps(report))


if __name__ == '__main__':
    main()
