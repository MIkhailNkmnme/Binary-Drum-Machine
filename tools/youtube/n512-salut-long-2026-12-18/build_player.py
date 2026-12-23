"""Bundle the film's indexed fields, folding code and note parameters into one offline page."""
import base64
import json
from pathlib import Path
import subprocess
import zlib
from PIL import Image

here = Path(__file__).resolve().parent
root = here.parents[2]
film = json.loads((here / 'cycle.json').read_text())
output = root / 'issledovanie/n512-salut/index.html'


def packed(data):
    return base64.b64encode(zlib.compress(data, 6)).decode('ascii')


def node(source):
    return subprocess.check_output(['node', '-e', source, '--', '--film'], cwd=here)


def folding():
    # Emit the body of the very same Function that map.cjs builds from Git.
    source = (here.parent / 'phase-square-512-2026-12-18/map.cjs').read_text()
    body = source.split('const map=new Function(')[1].split(')();')[0]
    return node(source.split('const map=new Function(')[0] +
                'process.stdout.write(' + body + ');').decode()


def music():
    # Keep the film's absolute onset, gain, pitch, decay and stereo position.
    # Measure the common peak without packaging any waveform or sound file.
    compose = (here / 'compose.cjs').read_text()
    prefix = compose[:compose.index('    const samples=Buffer.alloc')]
    prefix = prefix.replace('let level=1;', 'let level=1; const notes=[];')
    prefix = prefix.replace('if(!volume)return;', '''if(!volume)return;
    notes.push([track,now,hz,volume,decay,endHz,pan]);''')
    score = node(prefix + '''
    process.stdout.write(JSON.stringify({peak,notes}));
}''')
    # Reuse the sample loop verbatim except for the block's local addressing.
    emit = compose[compose.index('function emit('):compose.index('function sound(')]
    emit = emit.replace('    volume*=level;\n', '').replace('n=0;n<decay*rate&&n+offset<total',
        'n=Math.max(0,begin-offset);n<decay*rate&&n+offset<end')
    emit = emit.replace('j=(n+offset)*2', 'j=(n+offset-begin)*2')
    return packed(score), emit


def fields():
    data = bytearray()
    for event in film:
        path = root / 'issledovanie/romb-down-256/n512/shots' / (
            f"romb-{event['shot']:05}-f{event['frame']}.png")
        with Image.open(path) as image:
            if image.mode != 'P' or image.size != (511, 511):
                raise ValueError(path)
            data.extend(image.tobytes())
    return packed(data)


if __name__ == '__main__':
    score, emit = music()
    html = (here / 'player.html').read_text()
    wave = (root / 'mayatnik/mayatnik-rhomb-animatrix.js').read_text()
    rule = wave[wave.index('function nextValue('):wave.index('  if (typeof module')].strip()
    for key, value in {
        'TRAIL': (root / 'issledovanie/romb-down-256/n512/ticks-data.js').read_text().split(",'")[1].split("'")[0],
        'WAVE_RULE': rule,
        'EDITOR': (root / '_js/inline-color.js').read_text(),
        'CONTROLS': (root / '_js/grozd.css').read_text(),
        'FOLD': folding(), 'EMIT': emit, 'SCORE': score, 'FIELDS': fields(),
        'FRAMES': json.dumps([e['frame'] for e in film])
    }.items():
        html = html.replace('/*' + key + '*/', value)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html)
    print(output, output.stat().st_size)
