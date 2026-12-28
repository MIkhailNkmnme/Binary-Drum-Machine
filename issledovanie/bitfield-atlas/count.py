"""Из корня репозитория: python issledovanie/bitfield-atlas/count.py [путь к полной истории Git]."""
import csv, html, json, re, subprocess, sys
from collections import Counter, defaultdict
from pathlib import Path

REV = 'eb77dc1c148dc6330c0a0ab8f302705fa8c795f2'
OUT = Path(__file__).resolve().parent
def git(*args, history=False):
    wd = sys.argv[1] if history and len(sys.argv)>1 else '.'
    return subprocess.check_output(['git','-C',wd,*args]).decode('utf-8-sig')
def read(path):
    return git('show',REV+':'+path)
def plain(text):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', text)).split())
def norm(text):
    return text.casefold().replace('ё','е')

themes = {
 'Генерация и правила':r'серпинск|вольфрам|wolfram|клеточн\w* автомат|правил\w* (?:30|60|90|110|150)\b|треугольник паскал|аниматриц|animatrix',
 'Маятники и движение':r'маятник|хоррориус|horrorius|romb[-‑ ]?2|ромб[-‑ ]?2|pendulum',
 'Логика и слои':r'\bxnor\b|\bxor\b|⊕|сложени\w* по модул|инверси|наложени|полуинвер',
 'Оси и зеркала':r'\bос[ьи]\b|\bос(?:ей|ям|ях|ями)\b|симметр|палиндром|отражени|зеркал(?:о|а|ьн|у|ом|ами)\b|зеркальн',
 'Фазы и сборка':r'\bфаз(?:а|ы|у|е|ой|ам|ами|ах|ов\w*)?\b|шахмат|децимац|чересстроч|разборк|обратн\w* сборк|пазл',
 'Циклы и возвраты':r'\bцикл\w*|\bпериод\w*|возврат\w* (?:рисунк|состоян|пол[ея]|бит)|аттрактор|орбит',
 'Поиск и чтение':r'\bпоиск\w*|шаблон|совпадени|маск[аиуео]|сквозн|обход|спирал',
 'Рисунок и масштаб':r'масштаб|пиксел|раскраск|палитр|\bцвет\w*|луп[аыуе]|растров',
 'Объём и укладка':r'октаэдр|пирамид|куб(?:а|ы|ов|ическ|\b)|\b3d\b|конус|кольц|сгиб|развертк|астроляб',
 'Звук и время':r'звук|музык|тембр|ритм|партитур|мелоди|синтезатор|аудио|sonifi'
}
correct = r'\b(?:исправ(?:и\w*|л\w*|к\w*|ь)|почин(?:и\w*|ен\w*)|баг(?:а|и|ов|ом|у)?|ошибк\w*|ошибочн\w*|контрпример\w*|fix(?:es|ed|ing)?|bug(?:s|fix\w*)?|hotfix\w*|regression\w*)\b'
# «Фикс» является также названием режима закрепления. Не считать его исправлением.

strong = r'\b(?:исправ(?:ил\w*|лен\w*)|почин(?:ил\w*|ен\w*)|fix(?:es|ing)?|bugfix\w*|hotfix\w*)\b'
groups = {
 'Управление':r'кноп|меню|панел|ползун|курсор|перетаск|клавиш|клик|щелч|подсказ|интерфейс|управлени',
 'Геометрия':r'центр|границ|координат|симметр|зеркальн|сдвиг|поворот|смещени|стык',
 'Рендеринг':r'пиксел|масштаб|отрисов|рендер|палитр|раскраск|холст|canvas|растров',
 'Расчёт и поиск':r'вычисл|формул|расчет|подсчет|поиск|совпадени|алгоритм|счетчик|пересчет',
 'Сохранение и загрузка':r'сохран|экспорт|загруз|открыти|импорт|восстанов|кэш|ссылк|кеш',
 'Воспроизведение':r'плеер|воспроизвед|проигрыв|скорост|пауз|таймер|задержк'
}
for patterns,extra in [(themes,[
 r'sierp|wolfram|rule.?[3691]\d+|cellular|animatrix',
 r'pendulum|mayatnik|horrorius|rhomb|romb',
 r'\bxn?or\b|invers|overlay', r'mirror|axes|axis|palindrome|symmetr',
 r'phase|chess|checker|puzzle|reassembl',r'cycle|period|orbit',
 r'search|pattern|match|mask|spiral',r'scale|zoom|pixel|color|palette|lens',
 r'cube|pyramid|fold|cone|octahedr',r'music|sound|audio|rhythm|synth'
]),(groups,[
 r'control|button|panel|keyboar|pointer|cursor|click|drag|menu|slider|tooltip|toolbar|\bui\b',
 r'cent[er]{2}|geometry|coordinate|shift|rotation|mirror|align|offset|edge',
 r'pixel|zoom|scale|render|palette|colour|color|paint|raster',
 r'calculat|count|search|match|formula|algorithm',
 r'save|export|load|import|restore|cache|link|persist',
 r'playback|player|speed|pause|timer|delay'
])]:
    for name,other in zip(patterns,extra):
        patterns[name]+='|'+other
date = r'(?<!\d)20\d\d-\d\d-\d\d(?!\d)'
diary = read('Zerkalius-dnevnik.html')
journal = read('ЖУРНАЛ.md')
def records():
    for m in re.finditer(r'<h3\b[^>]*>(.*?)</h3>.*?(?=<h[23]\b|$)',diary,re.S):
        stamp=re.search(date,plain(m[1]))
        yield 'D', stamp[0] if stamp else '', 'L'+str(diary.count('\n',0,m.start())+1), plain(m[0])
    for i,line in enumerate(journal.splitlines(),1):
        m=re.match(date,line.strip())
        if m: yield 'J',m[0],'L'+str(i),re.sub(r'https?://[^ )]+','',line)
    for line in git('log',REV,'--format=%H%x09%as%x09%s',history=True).splitlines():
        key,stamp,title=line.split('\t',2)
        yield 'G',stamp,key,title

if git('rev-parse','--is-shallow-repository',history=True).strip()!='false':
    raise SystemExit('Для статистики Git нужна полная история на дату среза.')
rules=[re.compile(x) for x in [correct,strong,*themes.values(),*groups.values()]]
def stats():
    return dict(total=0,dated=0,marked=0,narrow=0,topics=Counter(),context=Counter(),months=defaultdict(lambda:[0,0]))
data={k:stats() for k in 'DJG'}
markers=defaultdict(list)
monthly=defaultdict(Counter)
with (OUT/'records.csv').open('w',newline='',encoding='utf-8-sig') as f:
    writer=csv.writer(f,delimiter=';')
    writer.writerow(['Источник','Дата','Строка или коммит','Маркер','Узкий фильтр',*themes,*groups])
    for src,day,ref,raw in records():
        t=norm(raw)
        mark,strict,*tags=[int(bool(rx.search(t))) for rx in rules]
        contexts=[mark*x for x in tags[len(themes):]]
        writer.writerow([src,day,ref,mark,strict,*tags[:len(themes)],*contexts])
        if mark:
            markers[src].append([day,ref,strict,[key for key,flag in zip(groups,contexts) if flag]])
        if src=='J':
            monthly[day[:7]].update(dict(zip(themes,tags)))
        s=data[src]
        s['total']+=1
        s['marked']+=mark
        s['narrow']+=strict
        if day:
            s['dated']+=1
            s['first']=min(s.get('first',day),day)
            s['last']=max(s.get('last',day),day)
        month=s['months'][day[:7] or 'Без даты']
        month[0]+=1
        month[1]+=mark
        s['topics'].update(dict(zip(themes,tags)))
        s['context'].update(dict(zip(groups,contexts)))
paths=git('ls-tree','--name-only','-r',REV).splitlines()
pages=[p for p in paths if p.lower().endswith('.html')]
result=dict(revision=REV,stats=data,months=monthly,markers=markers,html=len(pages),research=sum(p.startswith('issledovanie/') for p in pages),
            lexicon=len(re.findall(r'class="t"',diary)),themes=themes,context=groups,marker=correct,narrow=strong)
(OUT/'stats.js').write_text('const atlasData = '+json.dumps(result,ensure_ascii=False,indent=1)+';\n',encoding='utf8')
print(json.dumps(monthly,ensure_ascii=False))
