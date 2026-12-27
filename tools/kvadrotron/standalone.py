"""Собрать Кватроскоп I в один HTML с выбранным начальным видом."""
import argparse
from base64 import b64encode
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / 'issledovanie' / 'kvadrotron'
SITE = 'https://1001100.online/'


def data_uri(path, mime):
    return 'data:' + mime + ';base64,' + b64encode(path.read_bytes()).decode('ascii')


def stylesheet(match):
    path = APP / match[1].split('?')[0]
    css = re.sub(r'url\("([^"]+\.ttf)"\)',
                 lambda m: 'url("' + data_uri(path.parent / m[1], 'font/ttf') + '")',
                 path.read_text(encoding='utf-8'))
    return '<style>\n' + css + '\n</style>'


def standalone(compare=False, rhomb=False):
    html = (APP / 'index.html').read_text(encoding='utf-8')
    start = 'data-rhomb' if rhomb else 'data-compare' if compare else 'data-start103'
    html = html.replace('<html lang="ru">', f'<html lang="ru" {start}>')
    html = html.replace('../../favicon.svg', data_uri(ROOT / 'favicon.svg', 'image/svg+xml'))
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', stylesheet, html)
    # Как и defer, скрипты получают готовую разметку в порядке исходной страницы.
    tag = r'<script defer src="([^"]+)"></script>'
    scripts = []
    for url in re.findall(tag, html):
        code = (APP / url.split('?')[0]).read_text(encoding='utf-8')
        scripts.append('<script>\n' + code.replace('</script', r'<\/script') + '\n</script>')
    html = re.sub(tag, '', html).replace('</body>', '\n'.join(scripts) + '\n</body>')
    html = html.replace('../kvadrotron/index.html?', '?').replace('../kvadrotron/?', '?')
    html = html.replace('href="../../"', 'href="' + SITE + '"')
    for name in ('kvadrotron-quarters/', 'kvadrotron.html', 'Zerkalius-issledovanie.html'):
        html = html.replace('../' + name, SITE + 'issledovanie/' + name)
    return html


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='Новый файл .html')
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--compare', action='store_true', help='Открыть три креста рядом')
    modes.add_argument('--rhomb', action='store_true', help='Открыть ромб в цветах верхней половины')
    args = parser.parse_args()
    page = standalone(args.compare, args.rhomb)
    with args.output.open('x', encoding='utf-8') as output:
        output.write(page)
