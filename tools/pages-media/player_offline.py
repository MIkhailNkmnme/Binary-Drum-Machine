"""Bundle the published player and its exact XOR scene in one local HTML reader."""
import base64
import json
import re


def inline_script(source, attrs=''):
    # Never interpolate user-supplied files in this document.
    code = re.sub(r'</script', lambda match: r'<\/script', source, flags=re.I)
    return '<script' + attrs + '>\n' + code + '\n</script>'


def build_reader(root, draft):
    scene = (root / 'tools/mayatnik-journal/sides-xor-1024-1093/scene.json').read_text(encoding='utf-8')
    font = base64.b64encode((root / '_fonts/ZerkTeletype.ttf').read_bytes()).decode('ascii')

    def bundle(page, engine=False):
        html = page.read_text(encoding='utf-8')
        scripts = []

        def asset(path):
            return (page.parent / path.split('?')[0]).read_text(encoding='utf-8')

        def style(match):
            css = asset(match[1])
            css = re.sub(r'url\(["\'][^)]*?ZerkTeletype\.ttf["\']\)',
                         'url("data:font/ttf;base64,' + font + '")', css)
            return '<style>' + css + '</style>'

        def script(match):
            path = match[1]
            if 'player-library-session.js' in path:
                return ''
            source = asset(path)
            if engine and 'document.currentScript.src' in source:
                # Optional editor controls construct URLs even when no worker runs.
                source = source.replace('document.currentScript.src', json.dumps('file:///mayatnik/' + path))
            if engine and path.startswith('mayatnik-rhomb-pendulum.js'):
                query = 'const query = new URLSearchParams(location.search);'
                fetch = 'fetch("../tools/mayatnik-journal/sides-xor-1024-1093/scene.json")'
                if query not in source or fetch not in source:
                    raise ValueError('Update the offline wallpaper adapter')
                source = source.replace(query, 'const query = new URLSearchParams("wallpaper=1093");', 1)
                source = source.replace(fetch, 'Promise.resolve(new Response(' + json.dumps(scene) + '))', 1)
            # Preserve the order of deferred scripts, after the whole UI is parsed.
            tag = inline_script(source, match[2])
            if ' defer ' in match[0]:
                scripts.append(tag)
                return ''
            return tag

        html = re.sub(r'<link rel="preload"[^>]*>', '', html)
        html = re.sub(r'<link rel="stylesheet" href="([^"]+)"[^>]*>', style, html)
        html = re.sub(r'<script (?:defer )?src="([^"]+)"([^>]*)></script>', script, html)
        if not engine:
            for diagram in ('motion', 'shift'):
                path = f'issledovanie/turns-256/{diagram}.svg'
                data = base64.b64encode((root / path).read_bytes()).decode('ascii')
                html = html.replace(f'src="{path}"', f'src="data:image/svg+xml;base64,{data}"')
            html = html.replace('<a href="index.html">← В Хаб</a>', '<strong>Автономно</strong>', 1)
            html = re.sub(r'<p>Для сохранения в <a href="player-library.html">.+?</p>', '', html, count=1)
            html = re.sub(r'«Скачать рукопись» сохраняет.*?</p>', 'Откройте .zkwork или .zkframe. Результат можно сохранить в .zkframe.</p>', html, count=1)
            html = re.sub(r'<a href="(?!#)[^"]+"[^>]*>([^<]+)</a>', r'\1', html)
        return html.replace('</body>', '\n'.join(scripts) + '\n</body>', 1)

    engine = bundle(draft, True)
    player = bundle(root / 'player.html')
    codec = (root / '_js/player-checkpoint-codec.mjs').read_text(encoding='utf-8')
    codec = re.sub(r'^export ', '', codec, flags=re.M)
    bootstrap = 'window.ZKOffline={engine:' + json.dumps(engine, ensure_ascii=False).replace('<', r'\u003c')
    bootstrap += ',codec:(()=>{\n' + codec + '\nreturn {checkpointHeader,encodeCheckpoint,decodeCheckpoint};})()};'
    meta = """<meta name="zkwork-reader" content="1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; frame-src 'self' about:; worker-src blob:; media-src blob: data:; base-uri 'none'; form-action 'none'">"""
    player = player.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + meta, 1)
    player = player.replace('<body>', '<body>\n' + inline_script(bootstrap), 1)
    player = player.replace('<title>Плеер ', '<title>Автономный плеер ', 1)
    (root / 'player-offline.html').write_text(player, encoding='utf-8')
