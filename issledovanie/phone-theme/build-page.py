# v0.001: Pages media links use immutable R2 originals.
"""Build the static, usable-without-JavaScript phone collection from its manifests."""
from pathlib import Path
import json
from html import escape

ROOT = Path(__file__).resolve().parent
# v0.001: export links use verified R2 media while local manifests retain paths.
PAGES_MEDIA = {item['path']: item['url'] for item in
               json.loads((ROOT.parents[1] / 'tools/pages-media/manifest.json').read_text(encoding='utf-8'))['files']}
def media_url(path):
    return PAGES_MEDIA.get('issledovanie/phone-theme/' + path, path)

e = lambda value: escape(str(value), quote=True)

def read(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8-sig'))

def duration(seconds):
    if seconds < 1:
        return f'{round(seconds*1000)} мс'
    return f'{int(seconds)//60}:{int(seconds)%60:02d}' if seconds >= 10 else f'{seconds:.1f} с'.replace('.', ',')

def link(path, label, download=True):
    return f'<a href="{e(media_url(path))}"' + (' download' if download else '') + f'>{e(label)}</a>'

def player(path, title):
    return f'<audio controls preload="none" src="{e(path)}" aria-label="{e(title)}">{link(path, "Слушать / скачать")}</audio>'

def main():
    music, art = read('music.json'), read('wallpapers.json')
    sms = read('sms.json')['signals']
    tracks, signals, papers = music['tracks'], music['notifications'], art['wallpapers']
    live_manifest = read('live/manifest.json') if (ROOT / 'live/manifest.json').exists() else {'items': []}
    live = {item['id']: item for item in live_manifest['items']}
    archives = read('live/downloads.json')['archives'] if (ROOT / 'live/downloads.json').exists() else []
    live_downloads = ' '.join(link(a['path'], a['label'] + ' · ' + f"{a['bytes']/1048576:.1f}".replace('.', ',') + ' МиБ') for a in archives)
    def live_player(p):
        item = live.get(p['id'])
        if not item:
            return ''
        return f'''<div class="live-paper" id="live-{e(p['id'])}">
            <details><summary>Оживить со звуком · {duration(item['duration'])}</summary>
            <video controls playsinline preload="none" poster="{e(p['thumb'])}" width="720" height="1600" aria-label="{e(p['title'])} — живое построение со звуком">
            <source src="{e(media_url(item['video']['path']))}" type="video/mp4">{link(item['video']['path'], 'Скачать видео')}</video></details>
            <p class="links">{link(item['video']['path'], 'Видео · MP4')} {link(item['audio']['path'], 'Звук · MP3')}</p>
            <p class="links">{link(item['source'], 'Открыть в Маятнике ↗', False)}</p>
            <details class="live-recipe"><summary>Ноты и параметры</summary><p class="links">{link(item['midi']['path'], 'MIDI')} {link(item['score']['path'], 'Партитура · JSON')}</p></details>
            </div>'''
    track_html = []
    for i, t in enumerate(tracks):
        ring = t['ringtone']
        track_html.append(f'''<article class="track" id="{e(t['id'])}">
          <p class="eyebrow">0{i+1} / НОВАЯ КОМПОЗИЦИЯ · {e(t['bpm'])} BPM · {duration(t['duration'])}</p>
          <h3>{e(t['title'])}</h3><p class="description">{e(t['description'])}</p>
          {player(t['src'], t['title'])}
          <p class="links">{link(t['src'], 'Скачать трек · MP3')}</p>
          <details class="ring"><summary>На звонок · {duration(ring['duration'])}</summary>
            {player(ring['mp3'], t['title'] + ' — на звонок')}
            <p class="links">{link(ring['mp3'], 'MP3')} {link(ring['m4r'], 'M4R')} <a href="#install">Как установить</a></p>
          </details></article>''')
    notification_html = []
    for i, s in enumerate(signals):
        notification_html.append(f'''<article class="signal" id="{e(s['id'])}">
          <div class="signal-heading"><span class="number">{i+1:02d}</span><div><h3>{e(s['title'])}</h3>
          <p>{e(s['sourceTitle'])} · {duration(s['duration'])}</p></div></div>
          {player(s['src'], s['title'])}<p class="links">{link(s['src'], 'MP3')} {link(s['wav'], 'WAV')}
          <span class="source-time">Фрагмент {float(s['start']):.2f}–{float(s['end']):.2f} с</span></p></article>''')
    sms_html = []
    for i, s in enumerate(sms):
        notes = s['recipe']['notes']
        sound_label = ('Две электронные ноты' if len(notes)>1 else 'Короткая электронная нота') if notes[0]['voice']=='lead' else ('Две фортепианные ноты' if len(notes)>1 else 'Короткая фортепианная нота')
        sms_html.append(f'''<article class="signal" id="{e(s['id'])}">
          <div class="signal-heading"><span class="number">{i+1:02d}</span><div><h3>{e(s['title'])}</h3>
          <p>{duration(s['duration'])} · {sound_label}</p></div></div>
          {player(s['src'], s['title'] + ' — короткий SMS')}
          <p class="links">{link(s['src'], 'MP3')} {link(s['wav'], 'WAV')}</p>
          <p class="small">Ноты из «{e(s['sourceTitle'])}»</p></article>''')
    def gallery(variant, category=None):
        items=[]
        for p in papers:
            if p['variant'] != variant or p.get('category') != category: continue
            items.append(f'''<figure class="wallpaper"><a class="paper-link" href="{e(p['src'])}" aria-label="Открыть обои «{e(p['title'])}» в полном размере">
            <img src="{e(p['thumb'])}" width="360" height="800" alt="{e(p['description'])}" loading="lazy" decoding="async"></a>
            <figcaption><h3>{e(p['title'])}</h3><p>{p['width']} × {p['height']} · PNG</p>
            {("<p class=paper-description>" + e(p["description"]) + "</p>") if p.get("category") else ""}
            <p class="links">{link(p['src'], 'Скачать PNG')} {link(p['svg'], 'SVG')}</p>{live_player(p)}</figcaption></figure>''')
        return '\n'.join(items)
    themes = [
        ('sierpinski', 'Серпинский', 'Один исходный бит и XOR двух соседей. Треугольник раскрывается на всё меньшие подобные треугольники.'),
        ('animatrix', 'Аниматрицы', 'Кадры из действующего движка Аниматрицы. Исходная сцена и число шагов сохранены в рецепте каждого изображения.'),
        ('pendulums', 'Маятники', 'Два рассчитанных поля, отражения и задержки. Цвет помогает увидеть вклад каждого построения и места их совпадений.'),
        ('rhombi', 'Ромбы', 'Зеркальные треугольники образуют ромбы. Повторение и сдвиг открывают внутренние клеточные узоры.'),
        ('rgb', 'Наложения RGB', 'Три маски управляют каналами R, G и B. RG — жёлтый, RB — пурпурный, GB — голубой; совпадение всех трёх — белое.')
    ]
    geometric_html=''.join(f'<div class="gallery-heading" id="{category}"><h3>{title}</h3><a href="#geometric">К темам ↑</a></div><p class="gallery-note">{description}</p><div class="wallpapers">{gallery("color",category)}</div>' for category,title,description in themes)
    theme_nav=''.join(f'<a href="#{category}">{title}</a>' for category,title,_ in themes)
    hero_ids=['geometric-sierpinski-solar','geometric-rgb-prism','geometric-rhombi-aurora']
    hero=[p for ident in hero_ids for p in papers if p['id']==ident]
    if len(hero)!=3: hero=[p for p in papers if p['variant']=='color'][:3]
    count=len(papers)
    hero_html=''.join(f'<div class="phone phone-{i}"><img src="{e(p["thumb"])}" alt="{e(p["title"])}" width="360" height="800"><span class="phone-clock" aria-hidden="true">13:13</span></div>' for i,p in enumerate(hero))
    html = f'''<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#101719"><meta name="description" content="Зеркалиус на телефоне: 20 коротких SMS короче секунды, 20 музыкальных уведомлений, четыре новых трека, рингтоны и {count} обоев. Слушать и скачать бесплатно.">
<title>Зеркалиус — тема на телефон</title><link rel="stylesheet" href="page.css?v=4">
</head><body><a class="skip" href="#tracks">К музыке</a>
<header class="masthead"><a class="wordmark" href="../../index.html"><span aria-hidden="true">◇</span> ЗЕРКАЛИУС</a>
<nav aria-label="На странице"><a href="#tracks">Музыка</a><a href="#sms">Сигналы</a><a href="#wallpapers">Обои</a></nav></header>
<main><section class="hero" aria-labelledby="title"><div class="hero-copy"><p class="eyebrow">ТЕМА НА ТЕЛЕФОН / ВЫПУСК 04</p>
<h1 id="title">Зеркалиус.<br><em>В кармане.</em></h1>
<p class="lead">Маятниковый ритм на звонок.<br>Несколько нот — на сообщение.<br>Теперь рисунки движутся и звучат.</p>
<p class="hero-count">4 новых трека <span>·</span> 20 SMS + 20 уведомлений <span>·</span> {count} обоев</p>
<div class="hero-actions"><a href="#live">27 живых построений ↘</a><a href="https://media.1001100.online/pages-media/f2001ffb36fb2ddbf7105cd477302fb70585246d6409d549144b1be2e23866ba/zerkalius-phone-theme.zip" download>↓ Музыка, сигналы и PNG</a></div>
<p class="small">MP3 · M4R · WAV · PNG. Без регистрации.</p><p class="new-release"><a href="#sms">Новое: 20 коротких, чётких SMS ↓</a><br><a href="#geometric">15 цветных обоев — Серпинский, Аниматрицы и RGB ↓</a></p></div><div class="hero-art" aria-label="Примеры обоев на экране телефона">{hero_html}</div></section>

<section id="tracks" class="section"><header class="section-heading"><div><p class="eyebrow">01 / МУЗЫКА И ЗВОНКИ</p><h2>Ещё один оборот.</h2></div><p>Две электронные и две камерные композиции. Внутри каждой — короткая версия на звонок.</p></header>
<div class="tracks">{''.join(track_html)}</div>
<details class="originals"><summary>Два трека, с которых всё началось</summary><div class="original-grid">
<article><h3>Маятниковый привод</h3><p>Робо-техно · 128 BPM</p>{player('../../mayatnik/synthesis-album/pendulum-drive.mp3','Маятниковый привод')}{link('../../mayatnik/synthesis-album/pendulum-drive.mp3','Скачать MP3')}</article>
<article><h3>Канон двух берегов</h3><p>Камерная вариация · 84 BPM</p>{player('../../mayatnik/synthesis-album/two-shores-canon.mp3','Канон двух берегов')}{link('../../mayatnik/synthesis-album/two-shores-canon.mp3','Скачать MP3')}</article></div></details>
<p class="section-download">{link('downloads/zerkalius-music.zip','↓ Музыка и рингтоны одним архивом')}</p></section>

<section id="sms" class="section"><header class="section-heading"><div><p class="eyebrow">02 / КОРОТКИЕ SMS</p><h2>Коротко. Чётко.</h2></div><p>Двадцать сигналов короче секунды. Одна ясная нота или два быстрых удара: резкое начало, короткий спад, без длинного эха.</p></header>
<p class="gallery-note">Ноты взяты из наших мелодий и заново озвучены с короткой огибающей. Длительность указана в миллисекундах: 250 мс — четверть секунды.</p>
<div class="signals">{''.join(sms_html)}</div><p class="section-download">{link('downloads/zerkalius-sms.zip','↓ Все 20 коротких SMS · MP3 + WAV')}</p>
<p class="small"><a href="#signals">Более длинные музыкальные уведомления ↓</a></p></section>

<section id="signals" class="section"><header class="section-heading"><div><p class="eyebrow">МУЗЫКАЛЬНЫЕ УВЕДОМЛЕНИЯ</p><h2>Маленькие вести.</h2></div><p>Двадцать фрагментов из шести мелодий, 1,25–3,6 секунды. Название исходного трека и место вырезки указаны рядом.</p></header>
<div class="signals">{''.join(notification_html)}</div><p class="section-download">{link('downloads/zerkalius-notifications.zip','↓ Все 20 сигналов · MP3 + WAV')}</p></section>

<section id="wallpapers" class="section"><header class="section-heading"><div><p class="eyebrow">03 / ОБОИ</p><h2>Геометрия оживает.</h2></div><p>{count} изображений 1440 × 3200 и {len(live)} видео со звуком. Верхняя часть свободнее — под часы. Картинки и ролики без надписей.</p></header>
<div class="live-intro" id="live"><p class="eyebrow">ЖИВЫЕ ПОСТРОЕНИЯ · ВЫПУСК 04</p><h3>Одна структура. Изображение и звук.</h3>
<p class="links"><a href="../desktop-wallpapers/">Широкие живые обои 4K для компьютера →</a></p>
<p>Под каждой картинкой — вертикальное видео 720 × 1600, отдельный звук и переход к тому же рецепту в основном «Маятнике». Внутри роликов развиваются настоящие поля: Серпинский, Аниматрица, пары маятников, ромбы и три независимых канала RGB.</p>
<p>Биты выбранных строк задают высоту и гармоники синтезатора. Ритмический рисунок ударных и лад заданы музыкальными правилами. Рабочий темп — {live_manifest.get('tempo',137)} BPM; это настройка этой серии, её можно изменить в «Маятнике». Чужая фонограмма в роликах не используется.</p>
<p>Роботизированный голос произносит «ноль», «один» и «Зеркалиус». Это собственный синтез голоса по ориентиру Roboter; в «Маятнике» можно выбрать инструментальное звучание «Биты».</p>
<p class="links live-downloads">{live_downloads}</p><p class="links"><a href="live/manifest.json">Рецепты и файлы</a> <a href="../pendulum-music/#step-into-the-end">Музыкальный ориентир ↗</a></p>
<p class="small">Видео запускаются по нажатию. MP4 содержит звук и предназначен для просмотра или установки через поддерживаемый телефоном способ видеообоев; автоматической установки со страницы нет. Ролики показывают фрагмент эволюции, бесшовный стык не заявляется.</p></div>
<div id="geometric" class="collection-intro"><p class="eyebrow">НОВОЕ / 15 ЦВЕТНЫХ ПОЛЕЙ</p><nav class="theme-nav" aria-label="Темы новых обоев">{theme_nav}<a href="#atlas">Первый атлас</a><a href="#mono">Чёрно-белые</a></nav><p>{link('downloads/zerkalius-geometric-wallpapers.zip','↓ Только 15 новых обоев · PNG')}</p></div>
{geometric_html}
<div class="gallery-heading" id="atlas"><h3>Первый атлас · цвет</h3><a href="#mono">К чёрно-белым ↓</a></div><div class="wallpapers">{gallery('color')}</div>
<div class="gallery-heading" id="mono"><h3>Чёрное и белое</h3><span>В том числе на чёрном фоне</span></div><div class="wallpapers">{gallery('mono')}</div>
<p class="section-download">{link('downloads/zerkalius-wallpapers.zip','↓ Все обои · PNG')}</p></section>

<section id="install" class="section practical"><header class="section-heading"><div><p class="eyebrow">04 / НА ВАШЕМ ТЕЛЕФОНЕ</p><h2>Скачать. Выбрать. Оставить.</h2></div></header>
<div class="help-grid"><article><h3>Android</h3><p>Скачайте MP3. Для звонка выберите свой файл в настройках звука; при необходимости поместите его в папку <b>Ringtones</b>. Звук уведомлений выбирается отдельно, иногда в настройках самого приложения. Названия пунктов зависят от телефона.</p><a href="https://support.google.com/android/answer/9082609?hl=ru" target="_blank" rel="noopener">Инструкция Google ↗</a></article>
<article><h3>iPhone</h3><p>Сохраните MP3 в «Файлы», импортируйте его в GarageBand и экспортируйте как рингтон. При экспорте можно назначить звук звонка или сообщения. Здесь версии на звонок короче 30 секунд. M4R приложен для способов переноса, которые поддерживают этот формат.</p><a href="https://support.apple.com/ru-ru/120692" target="_blank" rel="noopener">Инструкция Apple ↗</a></article>
<article><h3>Экран</h3><p>Откройте обои в полном размере и сохраните PNG в фотографии или загрузки. Затем выберите картинку в настройках обоев. Перед установкой подвиньте кадр под часы и значки — пропорции экранов различаются.</p></article></div></section>

<section class="about section" id="logic"><p class="eyebrow">ЧТО С ЧЕМ ВЗАИМОДЕЙСТВУЕТ</p><h2>У звука и рисунка<br>общие корни.</h2>
<div class="about-copy"><p>Два маятника создают клеточные поля A и B. Сдвиг, отражение, задержка и операция наложения меняют общий рисунок. Например, XOR оставляет несовпадения, а AND — общие единицы.</p>
<p>В музыке гармония, мотивы и форма сочинены отдельно. Данные полей участвуют в изменении нот, акцентов и звучания. Музыкальные уведомления — вырезки из готовых композиций с мягкими краями. Короткие SMS — отдельные ноты этих мелодий, заново синтезированные с быстрым затуханием. Обои используют геометрию тех же построений в вертикальной художественной композиции.</p>
<p><a href="../pendulum-music/">Предыдущие композиции и видео с маятниками ↗</a><br><a href="../../mayatnik/synthesis-gallery.html">Маятниковый атлас ↗</a><br><a href="../../mayatnik/Zerkalius-mayatnik-synthesis.html">Открыть Синтез ↗</a></p></div></section>
</main><footer><a class="wordmark" href="../Zerkalius-issledovanie.html">◇ В исследования</a><p>Зеркалиус · тема на телефон · 04</p><p><a href="music.json">Происхождение музыки</a> · <a href="sms.json">Короткие SMS</a> · <a href="wallpapers.json">Рецепты обоев</a> · <a href="https://github.com/MIkhailNkmnme/Binary-Drum-Machine/tree/main/issledovanie/phone-theme">Исходники</a></p></footer>
<p id="playback-status" class="sr-only" role="status" aria-live="polite"></p>
'''
    html += '<scr' + 'ipt src="page.js?v=4" defer></scr' + 'ipt></body></html>\n'
    (ROOT / 'index.html').write_text('\n'.join(line.rstrip() for line in html.splitlines())+'\n', encoding='utf-8')
    print(f'Built page: {len(tracks)} new tracks, {len(sms)} SMS, {len(signals)} notifications, {len(papers)} wallpapers')

if __name__ == '__main__':
    main()
