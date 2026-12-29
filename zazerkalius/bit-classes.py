"""Локальный отчёт по TXT из «Списка». python3 bit-classes.py список.txt папка"""
import argparse
from collections import Counter, defaultdict
from dataclasses import dataclass
from html import escape
from pathlib import Path
import re

PART = re.compile(r'№(\d+)(?: ↶(\d+))?(?: \[(\d+)–(\d+)\])? ([01]+)')
CLASSES = {
    'А': 'Целых строк достаточно для минимума',
    'Б': 'Целыми можно, с фрагментами короче',
    'В': 'Без фрагментов сборки нет',
    'Г': 'Сборка невозможна',
}


def fmt(n):
    return '—' if n is None else f'{n:,}'.replace(',', ' ')


def parse(text):
    sources, routes = {}, defaultdict(list)
    for pos, line in enumerate(text.lstrip('\ufeff').splitlines(), 1):
        if not line.strip() or line.startswith('Строка\tЧисло\t'):
            continue
        try:
            num, word, way = line.split('\t')
            num = int(num)
            if not re.fullmatch('[01]+', word) or sources.setdefault(num, word) != word:
                raise ValueError('неверная или противоречивая строка')
            if way in ('Первая строка', 'Нет разложения'):
                continue
            pieces = []
            for item in way.split(' + '):
                match = PART.fullmatch(item.strip())
                if not match:
                    raise ValueError('неизвестный формат части')
                idx, turn, left, right, chunk = match.groups()
                idx, turn = int(idx), int(turn or 0)
                if idx >= num or idx not in sources:
                    raise ValueError('источник должен находиться выше')
                src = sources[idx]
                start, end = int(left or 1)-1, int(right or len(src))
                rotated = src[turn:] + src[:turn]
                if not (0 <= turn < len(src) and 0 <= start < end <= len(src) and rotated[start:end] == chunk):
                    raise ValueError('фрагмент не совпал с источником')
                pieces.append(chunk)
            if ''.join(pieces) != word:
                raise ValueError('битовая строка не восстановилась')
            routes[num].append((tuple(pieces), way))
        except ValueError as error:
            raise ValueError(f'Строка файла {pos}. {error}') from error
    if not sources:
        raise ValueError('В файле нет двоичных строк')
    return dict(sorted(sources.items())), routes


@dataclass
class Result:
    count: int | None
    cuts: int
    ways: int
    example: tuple
    forced: tuple


def minimum(word, dictionary):
    """Один переход на разрез. Число источников учитывается только в ways."""
    n = len(word)
    dist, cuts, ways = [n+1]*(n+1), [0]*(n+1), [0]*(n+1)
    common, prev = [set() for _ in dist], [None]*(n+1)
    dist[0], cuts[0], ways[0] = 0, 1, 1
    for end in range(1, n+1):
        for start in range(end):
            entries = dictionary.get(word[start:end])
            if not entries or not ways[start] or dist[start]+1 > dist[end]:
                continue
            boundaries = common[start] | ({start} if start else set())
            if dist[start]+1 < dist[end]:
                dist[end] = dist[start]+1
                cuts[end], ways[end], prev[end] = 0, 0, (start, entries[0])
                common[end] = boundaries
            else:
                common[end] &= boundaries
            cuts[end] += cuts[start]
            ways[end] += ways[start] * len(entries)
    if not ways[n]:
        return Result(None, 0, 0, (), ())
    example = []
    end = n
    while end:
        start, label = prev[end]
        example.append((label, word[start:end]))
        end = start
    return Result(dist[n], cuts[n], ways[n], tuple(reversed(example)), tuple(sorted(common[n])))


def index_source(tables, num, src):
    """Один номер строки считается один раз для каждого получаемого слова."""
    plain, turned, linear, circular = tables
    tag = f'№{num}'
    plain[src].append(tag)
    n = len(src)
    seen = set()
    for start in range(n):
        for size in range(1, n+1):
            chunk = (src+src)[start:start+size]
            if chunk in seen:
                continue
            seen.add(chunk)
            label = tag + (f' ↶{start}' if start else '')
            if size == n:
                turned[chunk].append(label)
            if start+size <= n:
                label = tag + (f' [{start+1}–{start+size}]' if size < n else '')
                linear[chunk].append(label)
            elif size < n:
                label += f' [1–{size}]'
            circular[chunk].append(label)


def analyze(sources, routes):
    tables = [defaultdict(list) for _ in range(4)]
    records = []
    for num, word in sources.items():
        if records:
            plain, whole, linear, best = [minimum(word, table) for table in tables]
            kind = ('Г' if best.count is None else 'В' if whole.count is None else
                    'Б' if whole.count > best.count else 'А')
            gain = best.count is not None and (linear.count is None or linear.count > best.count)
            groups = defaultdict(list)
            for parts, way in routes[num]:
                groups[parts].append(way)
            records.append(dict(num=num, word=word, kind=kind, gain=gain, best=best, whole=whole,
                                plain=plain, linear=linear, groups=groups, saved=len(routes[num])))
        else:
            records.append(None)
        index_source(tables, num, word)
    return records[1:]


def breakdown(result):
    return ' + '.join(f'{label} {word}' for label,word in result.example) or 'нет сборки'


def stats(records, routes):
    counts = Counter(r['kind'] for r in records)
    totals = dict(saved=sum(r['saved'] for r in records), groups=sum(len(r['groups']) for r in records),
                  parts=sum(len(p) for ways in routes.values() for p,_ in ways),
                  plain=sum(r['plain'].count is not None for r in records),
                  gain=sum(r['gain'] for r in records), cuts=sum(r['best'].cuts for r in records),
                  ways=sum(r['best'].ways for r in records), unique=sum(r['best'].cuts==1 for r in records),
                  exact=sum(r['best'].ways==1 for r in records))
    return counts, totals


def report_text(sources, routes, records):
    counts, t = stats(records, routes)
    first = next(iter(sources))
    yield 'ЗАЗЕРКАЛИУС  /  РАЗБОР ДВОИЧНЫХ СТРОК'
    yield f"Строк — {len(sources)}. Исходная строка №{first}  {sources[first]}"
    yield f"В файле проверено разложений — {t['saved']}, частей — {t['parts']}, разных разрезов по строкам — {t['groups']}."
    yield ''
    for kind,title in CLASSES.items():
        if counts[kind]:
            yield f'{kind}  {title}  ·  {counts[kind]}'
            yield '   ' + ', '.join(str(r['num']) for r in records if r['kind']==kind)
    yield ''
    yield 'ПЕРЕСЧЁТ'
    yield f"Целыми строками без вращения собирается {t['plain']} из {len(records)}. С вращением — {counts['А']+counts['Б']}."
    yield 'Можно повторять предыдущие строки и сдвигать их независимо по кольцу.'
    yield 'Разрез — положение границ. Вариант — разрез с номерами источников.'
    yield 'Учитываются только разложения с наименьшим числом частей.'
    yield f"Сумма по строкам — {fmt(t['cuts'])} разрезов, {fmt(t['ways'])} вариантов."
    yield f"Вращение уменьшает минимум у {t['gain']} строк. Единственный разрез у {t['unique']}."
    yield '↶ — сдвиг влево, [a–b] — позиции в сдвинутой строке с 1, включая края.'
    yield ''
    yield ' №   Класс   Биты  Нули   Мин.  Целые  Без сдв.     Разрезы        Варианты'
    for r in records:
        w, b = r['word'],r['best']
        yield (f"{r['num']:3}     {r['kind']}    {len(w):4}  {w.count('0'):4}   {fmt(b.count):>4}   "
               f"{fmt(r['whole'].count):>4}    {fmt(r['linear'].count):>5}  {fmt(b.cuts):>10}   {fmt(b.ways):>13}")
    yield ''
    yield 'ПО СТРОКАМ  /  ПЕРЕСЧЁТ И ЗАПИСИ ИЗ ФАЙЛА'
    for r in records:
        b = r['best']
        yield ''
        yield '─'*72
        yield f"№{r['num']}  ·  {r['kind']}  ·  {r['word']}"
        yield f"Минимум — {fmt(b.count)}. Разрезы — {fmt(b.cuts)}. Варианты — {fmt(b.ways)}."
        yield 'Пример минимума  ' + breakdown(b)
        if r['whole'].count:
            yield 'Целыми строками  ' + breakdown(r['whole'])
        yield 'Обязательные границы после битов  ' + (', '.join(map(str,b.forced)) or 'нет')
        yield f"В файле  {r['saved']} записей, {len(r['groups'])} разрезов"
        for parts, group in r['groups'].items():
            yield ''
            yield '  ' + ' | '.join(parts) + f'  × {len(group)}'
            for i,way in enumerate(group,1):
                yield f'    {i:>4}.  {way}'


def report_html(sources, routes, records):
    counts, t = stats(records,routes)
    first = next(iter(sources))
    yield '''<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Из предыдущих строк · Зазеркалиус</title>
<style>
*{box-sizing:border-box}body{background:#f6f5ef;color:#182d38;font:16px/1.5 system-ui,sans-serif;margin:0}
main{width:min(1120px,94%);margin:32px auto 80px}header{border-top:5px solid #126862;padding:16px 0}
h1,h2,h3,p{margin:0 0 10px}h1{font-size:clamp(29px,5vw,51px);letter-spacing:-.04em;line-height:1.13}
h2{margin:32px 0 12px;font-size:24px}h3{font-size:15px;margin-top:14px}
small,.muted{color:#52646b}code,.mono,td,pre{font:14px/1.6 "DejaVu Sans Mono",monospace;overflow-wrap:anywhere}
.brand{font:600 13px monospace;color:#126862;text-transform:uppercase;letter-spacing:.12em;margin-bottom:18px}
.cards{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.card{flex:1 1 225px;background:#fff;border-top:4px solid var(--accent);padding:14px 18px;cursor:pointer}
.card b{display:block;font-size:32px;color:var(--accent)}.card span{color:var(--accent);font-weight:750;float:right;font-size:20px}
.card input{float:left;margin:13px 10px 0 0;accent-color:var(--accent)}
.a{--accent:#006861}.b{--accent:#9a4815}.c{--accent:#4759a1}.d{--accent:#754357}
.filters{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;margin:18px 0;font-size:14px}
input,select{font:inherit;accent-color:#126862}
input[type=search],select{border:1px solid #bac5c6;color:inherit;background:white;max-width:100%;padding:7px}
.table{overflow:auto;border:1px solid #d4d9d6;background:#fff;max-height:75vh}
table{border-collapse:separate;border-spacing:0;width:100%}
td,th{text-align:right;border-bottom:1px solid #dce2df;padding:9px 12px;white-space:nowrap}
th{font-size:13px;background:#1b3641;color:white;position:sticky;top:0;z-index:1}
th:first-child,td:first-child{text-align:left;position:sticky;left:0}td:first-child{background:inherit}
th:first-child{z-index:2}tr{background:white}tr:nth-child(even){background:#f6f8f7}
tr:hover{background:#e3efeb}td:nth-child(2){color:var(--accent);font-weight:700}
a{color:#096861;text-underline-offset:3px}th a{color:white}
em{color:#9a4815;font-style:normal;font-weight:bold}
details{margin:12px 0}summary{cursor:pointer}
.line{border:1px solid #d0dad6;border-left:5px solid var(--accent);background:white;padding:15px 18px;scroll-margin-top:12px}
.line>summary{font-weight:650;color:var(--accent)}
.word{display:block;color:#152e39;letter-spacing:.035em;margin:6px 0 0}
.part{display:inline-block;color:#006861;font:600 16px monospace;overflow-wrap:anywhere;max-width:100%}
.part:nth-of-type(even){color:#934416}
.route{padding:8px 0;border-bottom:1px solid #e4e9e7}
.route>span{display:inline-block;font:14px monospace;margin-right:5px;color:#126862;max-width:100%;overflow-wrap:anywhere}
.route>span:nth-child(even){color:#9a4815}
.group{border-top:1px solid #ccd6d4;padding:10px 0;margin:0}
pre{white-space:pre-wrap;max-height:380px;overflow:auto;background:#f3f6f5;padding:10px}
.tip{background:#e3eeea;padding:14px 17px;margin-top:14px}
[hidden]{display:none!important}
@media(max-width:640px){.card{padding:8px 14px}.card b{font-size:23px}.card input{margin-top:9px}.line{padding:10px}td,th{padding:8px}main{margin-top:12px}}
@media print{.filters,.cards input,.line:not([open]),.back{display:none}main{width:100%;margin:0}.table,pre{overflow:visible;max-height:none}
body{background:white;font-size:11pt}td,th{font-size:9pt;padding:3px;position:static}th{background:white;color:black}tr{break-inside:avoid}}
</style>
<main><header id="top"><div class="brand">Зазеркалиус &nbsp; / &nbsp; Разбор списка</div>
<h1>Из предыдущих строк</h1>'''
    yield f"""<p>{len(sources)} строк. Начало списка — №{first} <code>{sources[first]}</code>. Для остальных {len(records)} строк сравниваем самый короткий способ сборки с фрагментами и без них.</p>
    <p class="muted">Проверено разложений из файла — {t['saved']}, отдельных частей — {fmt(t['parts'])}. Расхождений нет.</p></header>
    <div class="cards">"""
    letters = dict(zip(CLASSES,'abcd'))
    for kind,title in CLASSES.items():
        if counts[kind]:
            yield f'<label class="card {letters[kind]}"><span>{kind}</span><input name="kind" checked type="checkbox" value="{kind}"><b>{counts[kind]}</b>{title}</label>'
    yield f"""</div>
    <div class="tip">Сдвиг предыдущих строк уменьшает число частей для <b>{t['gain']}</b> строк.
    Единственная схема разреза у <b>{t['unique']}</b>, единственный вариант с учётом источников у <b>{t['exact']}</b>.</div>
    <details><summary><b>Как читать таблицу и что учитывает пересчёт</b></summary>
    <p>Только целыми строками без сдвигов можно собрать {t['plain']} из {len(records)}. С вращением — {counts['А']+counts['Б']}.</p>
    <p>Каждую предыдущую строку можно использовать многократно и вращать независимо. Целевое число остаётся на месте.
    Фрагмент — непустой участок подряд идущих битов. При вращении он может пройти через конец строки.</p>
    <p><b>Мин.</b> — наименьшее число частей с вращениями и фрагментами.
    <b>Целыми</b> — минимум без фрагментов. <b>Без сдвига</b> — минимум с фрагментами без вращений. Прочерк означает, что сборка невозможна.</p>
    <p><b>Разрезы</b> различаются положением границ. <b>Варианты</b> учитывают также номера источников.
    Несколько вхождений одинаковых битов в одной строке считаются одним выбором. Оба столбца относятся только к минимальным разложениям.</p>
    <p><b>В файле</b> — число фактически записанных разложений. В файле найдено разных схем разреза — {fmt(t['groups'])}.
    Полный пересчёт дал суммарно {fmt(t['cuts'])} минимальных разрезов и {fmt(t['ways'])} вариантов с учётом источников.</p>
    </details>
    <h2 id="summary">Сводка по строкам</h2>
    <p class="muted">Нажмите номер, чтобы увидеть разбор. Разрезы отличаются границами, варианты учитывают и номера источников.</p>
    <div class="filters">
    <input type="search" id="q" placeholder="№ строки или биты" aria-label="Номер строки с символом № или искомые биты">
    <select id="minimum" aria-label="Число частей"><option value="">Любое число частей</option>"""
    for k,v in sorted(Counter(r['best'].count or 0 for r in records).items()):
        yield f'<option value="{k}">Частей {k} · строк {v}</option>'
    yield '''</select>
    <label><input type="checkbox" id="turn"> Сдвиг помогает</label>
    <label><input type="checkbox" id="unique"> Один разрез</label>
    <strong id="visible"></strong></div><div class="table">
    <table><thead><tr><th>№</th><th>Класс</th><th>Бит</th><th>Нулей</th><th>Единиц</th><th>Мин.</th><th>Целыми</th><th>Без сдвига</th><th>Разрезы</th><th>Варианты</th><th>В файле</th></tr></thead><tbody>'''
    for r in records:
        w,b,num = r['word'],r['best'],r['num']
        attrs = f'''class="{letters[r['kind']]}" data-num="{num}" data-kind="{r['kind']}" data-bits="{w}" data-n="{b.count or 0}" data-turn="{int(r['gain'])}" data-only="{int(b.cuts==1)}"'''
        linear = fmt(r['linear'].count)
        if r['gain']:
            linear = '<em>'+linear+'</em>'
        yield f"""<tr {attrs}><td><a href="#n{num}">№{num}</a></td><td>{r['kind']}</td>
        <td>{len(w)}</td><td>{w.count('0')}</td><td>{w.count('1')}</td><td><b>{fmt(b.count)}</b></td>
        <td>{fmt(r['whole'].count)}</td><td>{linear}</td><td>{fmt(b.cuts)}</td><td>{fmt(b.ways)}</td><td>{r['saved']}</td></tr>"""
    yield '''</tbody></table></div>
    <h2>Разбор каждого числа</h2>
    <p>↶ — сдвиг влево. В квадратных скобках указаны позиции после сдвига, с единицы, включая края.
    Обязательные границы встречаются во всех минимальных разрезах. Для каждой схемы из файла можно раскрыть список источников.</p>'''
    for r in records:
        num,w,b = r['num'],r['word'],r['best']
        yield f"""<details id="n{num}" class="line {letters[r['kind']]}"><summary>№{num} · класс {r['kind']} · минимум {fmt(b.count)} · разрезов {fmt(b.cuts)}
        <code class="word">{w}</code></summary>
        <p>{CLASSES[r['kind']]}. Длина {len(w)}, нулей {w.count('0')}, единиц {w.count('1')}.</p>
        <p>Вариантов с учётом источников — <b>{fmt(b.ways)}</b>. Обязательные границы после битов — {', '.join(map(str,b.forced)) or 'нет'}.</p>"""
        examples = {}
        for title,model in [('Минимум',b), ('Целыми строками',r['whole']), ('Без вращения',r['linear'])]:
            if model.example:
                examples.setdefault(model.example, []).append(title)
        for parts,titles in examples.items():
            title = ' · '.join(titles)
            yield f'<h3>{title} · частей {len(parts)}</h3><div class="route">'
            yield ' + '.join(f'<span>{label} <b>{word}</b></span>' for label,word in parts)
            yield '</div>'
        yield f"<h3>Из файла · разрезов {len(r['groups'])} · записей {r['saved']}</h3>"
        for chunks,group in sorted(r['groups'].items(),key=lambda item:-len(item[1])):
            pieces = ' | '.join(f'<span class="part">{p}</span>' for p in chunks)
            yield f'<details class="group"><summary>{pieces} &nbsp; × {len(group)}</summary><pre>'
            yield '\n'.join(f'{i:>3}. {escape(way)}' for i,way in enumerate(group,1))
            yield '</pre></details>'
        yield '<a class="back" href="#summary">↑ К сводке</a></details>'
    yield '''</main>
<script>
const get=id=>document.getElementById(id), rows=[...document.querySelectorAll('tbody tr')];
function filter(){
  const kinds=[...document.querySelectorAll('[name=kind]:checked')].map(c=>c.value);
  const q=get('q').value.trim(), n=get('minimum').value;
  let count=0;
  for(const row of rows){
    const d=row.dataset;
    const match=q.startsWith('№') || q.startsWith('#') ? d.num===q.slice(1).trim() : d.bits.includes(q);
    const show=kinds.includes(d.kind) && match && (!n || d.n===n) && (!get('turn').checked || d.turn==='1') && (!get('unique').checked || d.only==='1');
    get('n'+d.num).hidden=row.hidden=!show;
    if(show)count++;
  }
  get('visible').textContent=count+' / '+rows.length;
}
document.addEventListener('input',filter);
function reveal(){
  if(!/^#n[0-9]+$/.test(location.hash))return;
  const el=get(location.hash.slice(1));
  if(el){el.open=true;el.scrollIntoView();}
}
document.querySelectorAll('td a').forEach(a=>a.onclick=()=>{get(a.hash.slice(1)).open=true;});
window.addEventListener('hashchange',reveal);
filter();reveal();
</script></html>'''


def main():
    parser = argparse.ArgumentParser(description='Классифицировать разложения из TXT без отправки в сеть')
    parser.add_argument('input',type=Path)
    parser.add_argument('out',type=Path)
    args = parser.parse_args()
    sources,routes = parse(args.input.read_text(encoding='utf-8-sig'))
    records = analyze(sources,routes)
    args.out.mkdir(exist_ok=True,parents=True)
    for suffix,render in [('html',report_html),('txt',report_text)]:
        path = args.out / ('bit-classes.'+suffix)
        path.write_text('\n'.join(render(sources,routes,records))+'\n',encoding='utf-8')
    print(stats(records,routes))


if __name__ == '__main__':
    main()
