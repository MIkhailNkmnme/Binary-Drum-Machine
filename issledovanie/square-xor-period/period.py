"""Точный расчёт обычного XOR на замкнутом квадратном маршруте. Python 3."""
from pathlib import Path
import csv


def circuit(side):
    return ([(x, 0) for x in range(side)] + [(side, y) for y in range(side)]
            + [(x, side) for x in range(side, 0, -1)] + [(0, y) for y in range(side, 0, -1)])


def frames(n, side, stamp=False):
    # Фактическая высота H, поле [0,H+side)², центр каждой оси (H+side-1)/2.
    # Вершина первого прохода (d-1,0). При чётной ширине нет центральной клетки.
    d = (n+1)//2
    h = 2*d-1
    bits = [0]*(h+side)
    known = [0]*(h+side)  # пустота отлична от заполненного нуля
    masks = [((1 << (2*r+2))-1)//3 << (d-1-r) for r in range(d)]
    masks += masks[-2::-1]
    path = circuit(side)
    while True:
        for x, y in path:
            apex = masks[0] << x
            if stamp:
                bits[y] ^= apex
            else:
                bits[y] |= apex & ~known[y]
            known[y] |= apex
            parent = apex if stamp else bits[y] | apex
            for i in range(1, h):
                mask = masks[i] << x
                incoming = ((parent << 1) ^ (parent >> 1)) & mask
                bits[y+i] ^= incoming
                known[y+i] |= mask
                parent = incoming if stamp else bits[y+i]
            yield bits, known


def period(n, side, stamp=False):
    # После первого круга известны все ячейки, которые маршрут когда-либо затронет.
    length = 4*side
    stream = frames(n, side, stamp)
    for _ in range(length):
        bits, known = next(stream)
    start = bits[:], known[:]
    for loops in range(1, 2*(n+side)+1):
        for _ in range(length):
            bits, known = next(stream)
        if (bits, known) == start:
            return loops*length
    raise RuntimeError((n, side))


def sweep():
    with Path(__file__).with_name('periods.csv').open('w', newline='') as out:
        table = csv.writer(out)
        table.writerow(['N', 'H', 'side', 'steps_per_lap', 'laps', 'period'])
        for n in (4,6,8,10,12,14,16,18,24,30,32,48,64,96,128,192,256):
            for s in range(1, 9):
                steps = period(n, s)
                table.writerow([n, n-1, s, 4*s, steps//(4*s), steps])
            out.flush()


if __name__ == '__main__':
    sweep()


def curve():
    src = frames(128, 2)
    heights = []
    for i in range(1,1025):
        bits,_ = next(src)
        heights.append(max(y for y,row in enumerate(bits) if row)+1)
    points = ' '.join(f'{20+(i-891)*5},{164-2*heights[i-1]}' for i in range(891,1025))
    Path(__file__).with_name('height.svg').write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 710 200">
<rect width="710" height="200" fill="#07151e"/>
<path stroke="#243a49" d="M20 26H685M20 104H685M20 164H685M415 26V164"/>
<polyline fill="none" stroke="#71e2c6" stroke-width="2" points="{points}"/>
<g fill="#f3d997" font-family="monospace" font-size="15"><text x="20" y="19">69</text><text x="424" y="98">30</text><text x="674" y="149">2</text>
<text x="20" y="186">891</text><text x="401" y="186">970</text><text x="652" y="186">1024</text></g></svg>''')


if __name__ == '__main__':
    curve()
