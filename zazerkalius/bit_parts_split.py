"""Сборка уникальных битовых строк из непрерывных фрагментов. Python 3.9+."""

from collections import Counter
from contextlib import contextmanager
from functools import lru_cache
from hashlib import sha256
from math import factorial
from pathlib import Path
from time import monotonic
import json
import os
import shutil
import sys
import tempfile

# ------------------- НАСТРОЙКИ -------------------
INPUT_FILE = "source.txt"       # Одна двоичная строка на каждой строке файла
OUTPUT_FILE = "result.txt"      # Шаблон для result_001.txt, result_002.txt и т. д.
FILE_SIZE_MIB = 100             # Максимум на один файл в МиБ (1 МиБ = 1 048 576 байт)
BITS = 150                      # Длина результата, от 1 до 256 бит
PREFIX = ""                     # Обязательное начало, например "0010". "" = любое
# Начало входит в BITS и может собираться из нескольких частей.
PARTS = (10, 15)                # От 10 до 15 частей включительно
MIN_LEN = 10                    # Общий минимум для частей без отдельной настройки
MAX_LEN = 17                    # Общий максимум для них же, включительно
PART_RANGES = {                 # Номера частей слева направо, начиная с 1
    1: (2, 7),                  # Ровно одна короткая часть от 2 до 7 бит
    # 3: (4, 4),                # Третья часть ровно 4 бита
}
# Для каждого количества частей учитываются только существующие номера.
ANY_ORDER = True                # True = короткая часть на любой позиции, False = на первой

# True = разрешить, False = запретить. Ограничения действуют внутри одной сборки.
REUSE_ROWS = True               # Брать несколько частей из одной строки файла
REUSE_FRAGMENTS = True          # Повторять один и тот же набор битов из ОДНОЙ строки
# Из разных строк одинаковые части разрешены всегда. Например, 01 и 1010
# считаются разными частями, даже если одна полностью входит в другую.
MAX_RESULTS = 0                 # 0 = все варианты, например 1000 = только первые 1000
COUNT_MODE = "formula"          # "formula" = по длинам и сдвигам, "exact" = точно по битам
COUNT_ONLY = False              # False = спросить после подсчёта, True = только подсчитать
STATUS_SECONDS = 2              # Обновлять статистику и сохранять позицию каждые 2 секунды
# -------------------------------------------------

BASE = Path(__file__).resolve().parent
RESERVE = 64 * 1024**2          # Оставляем на диске хотя бы 64 МиБ


def get_plans():
    """Для каждого допустимого числа частей строим свой набор диапазонов."""
    if type(BITS) is not int or not 1 <= BITS <= 256:
        raise ValueError("Задайте BITS от 1 до 256.")
    bounds = (PARTS, PARTS) if type(PARTS) is int else PARTS
    if not (isinstance(bounds, (tuple, list)) and len(bounds) == 2
            and all(type(n) is int for n in bounds) and 1 <= bounds[0] <= bounds[1] <= 256):
        raise ValueError("Задайте PARTS числом или парой от 1 до 256, например (10, 15).")
    first, last = bounds
    if not isinstance(PART_RANGES, dict) or any(
            type(i) is not int or not 1 <= i <= last for i in PART_RANGES):
        raise ValueError(f"В PART_RANGES укажите номера частей от 1 до {last}.")
    plans = []
    ranges = []
    shortest = longest = 0
    for i in range(1, last + 1):
        pair = PART_RANGES.get(i, (MIN_LEN, MAX_LEN))
        if not (isinstance(pair, (tuple, list)) and len(pair) == 2
                and all(type(n) is int for n in pair) and 1 <= pair[0] <= pair[1]):
            raise ValueError(f"Для части {i} задайте (минимум, максимум), например (2, 5).")
        ranges.append(tuple(pair))
        shortest += pair[0]
        longest += pair[1]
        if i >= first and shortest <= BITS <= longest:
            plans.append(tuple(sorted(ranges) if ANY_ORDER else ranges))
    if not plans:
        if first == last:
            raise ValueError(f"При этих диапазонах BITS должно быть от {shortest} до {longest}.")
        raise ValueError(f"При заданных длинах невозможно собрать {BITS} бит из {first}–{last} частей.")
    return plans


def read_rows(path, plans):
    if not isinstance(PREFIX, str) or set(PREFIX) - {"0", "1"}:
        raise ValueError('Задайте PREFIX в кавычках, например "0010" или "".')
    if len(PREFIX) > BITS:
        raise ValueError("Длина PREFIX не может превышать BITS.")
    if type(MAX_RESULTS) is not int or MAX_RESULTS < 0:
        raise ValueError("MAX_RESULTS должно быть не меньше нуля.")
    shortest = min(lo for ranges in plans for lo, hi in ranges)
    rows = []
    with path.open(encoding="utf-8-sig") as source:
        for number, line in enumerate(source, 1):
            row = line.strip()
            if set(row) - {"0", "1"}:
                raise ValueError(f"Строка {number} в {path.name} содержит символы кроме 0 и 1.")
            if len(row) >= shortest:
                rows.append(row)
    if not rows:
        raise ValueError("Нет строк достаточной длины.")
    if not REUSE_ROWS and len(rows) < len(plans[0]):
        raise ValueError(f"Для REUSE_ROWS = False нужно минимум {len(plans[0])} подходящих строк.")
    return rows


def count_by_lengths(lengths, plans):
    """Считаем сборки с повторами, не рассматривая значения битов."""
    freq = Counter(lengths)
    # S(k) — количество позиций, из которых можно вырезать k бит.
    shifts = [0] * (BITS + 1)
    for k in range(1, min(BITS, max(freq)) + 1):
        shifts[k] = sum(n * (length - k + 1) for length, n in freq.items() if length >= k)

    # ways[s] — число сборок текущей длины s. Для следующей части длины k
    # каждая сборка даёт S(k) продолжений, сохраняя общую длину не больше BITS.
    ways = [1] + [0] * BITS
    by_count = {len(plan): plan for plan in plans}
    totals = {}
    for i in range(1, max(by_count) + 1):
        lo, hi = PART_RANGES.get(i, (MIN_LEN, MAX_LEN))
        following = [0] * (BITS + 1)
        for k in range(lo, min(hi, BITS) + 1):
            if shifts[k]:
                for s in range(BITS - k + 1):
                    if ways[s]:
                        following[s + k] += ways[s] * shifts[k]
        ways = following
        if i in by_count:
            orders = 1
            if ANY_ORDER:
                # Учитываем перестановки разных диапазонов. Если они пересекаются,
                # одна вырезка может подходить к нескольким назначениям диапазонов.
                orders = factorial(i)
                for copies in Counter(by_count[i]).values():
                    orders //= factorial(copies)
            totals[i] = ways[BITS] * orders
    return totals


def distinct_rows_possible(groups):
    """Можно ли назначить каждой части свою строку с учётом всех совпадений?"""
    owners = {}

    def assign(part, visited):
        for row in groups[part]:
            if row in visited:
                continue
            visited.add(row)
            if row not in owners or assign(owners[row], visited):
                owners[row] = part
                return True
        return False

    return all(assign(i, set()) for i in range(len(groups)))


def build_search(rows, plans):
    # Разделитель исключает совпадения на стыке строк. Поиск подстроки
    # учитывает все сдвиги по одному биту, в том числе перекрытия.
    source = " ".join(rows)

    def allowed_bits(position):
        return PREFIX[position] if position < len(PREFIX) else "01"

    @lru_cache(maxsize=16384)
    def matches(fragment):
        if REUSE_ROWS and REUSE_FRAGMENTS:
            return fragment in source
        if REUSE_ROWS:
            return sum(fragment in row for row in rows)
        return tuple(i for i, row in enumerate(rows) if fragment in row)

    @lru_cache(maxsize=4096)
    def choices(remaining):
        # Выбираем диапазон для очередной части. Одинаковые варианты объединяем.
        low = sum(lo for lo, hi in remaining)
        high = sum(hi for lo, hi in remaining)
        options = []
        for i, (lo, hi) in enumerate(remaining):
            if i and not ANY_ORDER:
                break
            if i and remaining[i] == remaining[i - 1]:
                continue
            rest = remaining[:i] + remaining[i + 1:]
            options.append((lo, hi, rest, low - lo, high - hi))
        return options

    # Для одного и того же начала результата храним все допустимые разбиения.
    # Состояние: оставшиеся диапазоны, начало текущей части, строки, взятые фрагменты.
    # Общий поиск для всех количеств частей исключает дубли между ними.
    start = frozenset((ranges, "", (), ()) for ranges in plans)

    @lru_cache(maxsize=4096)
    def advance(states, left, bit):
        result = set()
        for remaining, prefix, groups, used in states:
            piece = prefix + bit
            candidates = matches(piece)
            if not candidates:
                continue
            length = len(piece)
            endings = []
            for lo, hi, rest, rest_min, rest_max in choices(remaining):
                # Сколько бит ещё можно добавить к этой части, оставив место другим.
                extra_min = max(lo - length, left - rest_max, 0)
                extra_max = min(hi - length, left - rest_min)
                if extra_min > extra_max:
                    continue
                if extra_max > 0:
                    result.add((remaining, piece, groups, used))
                if extra_min == 0:
                    endings.append(rest)
            if not endings:
                continue
            new_groups = groups
            new_used = used
            if not REUSE_ROWS:
                new_groups = tuple(sorted(groups + (candidates,)))
                if not distinct_rows_possible(new_groups):
                    continue
            elif not REUSE_FRAGMENTS:
                # Каждая содержащая эту часть строка позволяет взять её один раз.
                if used.count(piece) >= candidates:
                    continue
                new_used = tuple(sorted(used + (piece,)))
            if left == 0:
                return frozenset({((), "", (), ())})
            for rest in endings:
                result.add((rest, "", new_groups, new_used))
        return frozenset(result)

    # При заполнении кэша вытесняются старые записи, сам подсчёт продолжается.
    @lru_cache(maxsize=50000)
    def count(states=start, left=BITS):
        if not left:
            return 1
        total = 0
        for bit in allowed_bits(BITS - left):
            following = advance(states, left - 1, bit)
            if following:
                total += count(following, left - 1)
        return total

    def generate(states=start, prefix="", *, after="", progress=None, weight=None):
        # Каждый результат имеет единственный путь по битам, дубли исключены.
        if weight is None:
            weight = 1 << (BITS - len(PREFIX))
        if progress is not None:
            progress.tick()
        if len(prefix) == BITS:
            yield prefix
            if progress is not None:
                progress.processed += weight
            return
        left = BITS - len(prefix) - 1
        children = []
        for bit in allowed_bits(len(prefix)):
            following = advance(states, left, bit)
            if following:
                children.append((bit, following))
        # Вынужденный бит не меняет долю ветви. При развилке делим её пополам.
        if not children:
            if progress is not None:
                progress.processed += weight
            return
        share = weight // len(children)
        for bit, following in children:
            # Строки идут в порядке 0, 1. Доходим до границы за BITS шагов,
            # полностью пропуская поддеревья левее последней сохранённой строки.
            boundary = after[len(prefix)] if after else ""
            if bit < boundary or (bit == boundary and not left):
                if progress is not None:
                    progress.processed += share
                continue
            yield from generate(following, prefix + bit, after=after if bit == boundary else "",
                                progress=progress, weight=share)

    return count, generate


def run_key(rows):
    # Путь к папке и частоту обновлений можно менять при переносе на другой ПК.
    settings = (BITS, PREFIX, PARTS, MIN_LEN, MAX_LEN, sorted(PART_RANGES.items()),
                ANY_ORDER, REUSE_ROWS, REUSE_FRAGMENTS, MAX_RESULTS,
                COUNT_MODE, FILE_SIZE_MIB, Path(OUTPUT_FILE).name)
    digest = sha256(json.dumps(settings).encode())
    for row in rows:
        digest.update(b"\n")
        digest.update(row.encode("ascii"))
    return digest.hexdigest()


def previous_run(dst, key):
    candidates = []
    for folder in dst.parent.iterdir():
        if not folder.name.startswith(dst.stem + "_") or not folder.is_dir():
            continue
        path = folder / "progress.json"
        if not path.is_file():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if data.get("key") == key and not data.get("done"):
                candidates.append((path.stat().st_mtime_ns, folder, data))
        except (OSError, ValueError, AttributeError):
            print(f"Не удалось прочитать состояние {path}.")
    if candidates:
        _, folder, data = max(candidates, key=lambda item: item[0])
        return folder, data
    return None, None


@contextmanager
def exclusive_run(folder):
    # ОС автоматически снимает блокировку даже при аварийном закрытии окна.
    with (folder / "run.lock").open("a+b") as lock:
        try:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise ValueError("Не удалось заблокировать папку. Проверьте, не идёт ли уже запись.") from exc
        yield


def duration(seconds):
    seconds = max(0, int(seconds))
    days, seconds = divmod(seconds, 86400)
    if days > 3650:
        return f"{days / 365.25:.3g} лет"
    hours, seconds = divmod(seconds, 3600)
    minutes, seconds = divmod(seconds, 60)
    return (f"{days} д " if days else "") + f"{hours:02}:{minutes:02}:{seconds:02}"


class Run:
    def __init__(self, folder, dst, state, per_file, planned, upper):
        self.folder, self.dst, self.state = folder, dst, state
        self.per_file, self.planned, self.upper = per_file, planned, upper
        self.width = max(3, len(str((planned + per_file - 1) // per_file))) if planned else 3
        self.written = self.number = self.processed = 0
        self.last = ""
        self.output = None
        self.previous_time = state.get("elapsed", 0)
        self.started = monotonic()
        self.next_tick = self.started + STATUS_SECONDS
        self.displayed = False

    def path(self, number, partial=False):
        name = f"{self.dst.stem}_{number:0{self.width}d}{self.dst.suffix}"
        return self.folder / (name + ".part" if partial else name)

    def restore(self):
        # После закрытия окна на диске могут быть целые строки новее progress.json.
        # Проверяем размеры частей и читаем только последнюю целую строку.
        line = BITS + 1
        tail = None
        partial = False
        while True:
            path = self.path(self.number + 1)
            temp = self.path(self.number + 1, True)
            if not path.exists() and not temp.exists():
                break
            if path.exists() and temp.exists():
                raise ValueError("Неоднозначный порядок файлов. Проверьте папку результатов.")
            partial = temp.exists()
            tail = temp if partial else path
            rows, extra = divmod(tail.stat().st_size, line)
            if rows > self.per_file or (not partial and (extra or not rows)):
                raise ValueError(f"Неверный размер файла {tail}.")
            if not rows and self.number:
                tail = self.path(self.number)
            self.written += rows
            if partial:
                break
            self.number += 1
        expected_files = self.number + int(partial)
        found = sum(1 for p in self.folder.iterdir() if p.name.startswith(self.dst.stem + "_")
                    and p.name.endswith((self.dst.suffix, self.dst.suffix + ".part")))
        if found != expected_files:
            raise ValueError("Нарушен порядок файлов. Проверьте папку результатов.")
        if self.written < self.state.get("written", 0):
            raise ValueError("Не хватает сохранённых строк. Проверьте файлы в папке результатов.")
        if self.written:
            with tail.open("rb") as stream:
                stream.seek((tail.stat().st_size // line - 1) * line)
                raw = stream.read(line)
            if len(raw) != line or raw[-1:] != b"\n" or raw[:-1].strip(b"01"):
                raise ValueError(f"Повреждена последняя строка {tail}.")
            self.last = raw[:-1].decode("ascii")
            if self.written == self.state.get("written") and self.last != self.state.get("last"):
                raise ValueError("Последняя строка отличается от сохранённой позиции.")
        if partial:
            path = self.path(self.number + 1, True)
            # При обрыве посреди строки убираем только её неполный хвост.
            with path.open("r+b") as stream:
                stream.truncate(rows * line)
            if rows == self.per_file or (MAX_RESULTS and self.written == MAX_RESULTS):
                self.number += 1
                path.rename(self.path(self.number))
        print(f"Продолжаю после {self.written:,} сохранённых строк.", flush=True)

    def save(self, done=False):
        if self.output is not None:
            self.output.flush()
            os.fsync(self.output.fileno())
        self.state.update(written=self.written, last=self.last, done=done,
                          elapsed=self.previous_time + monotonic() - self.started)
        tmp = self.folder / "progress.tmp"
        with tmp.open("w", encoding="utf-8") as stream:
            json.dump(self.state, stream)
            stream.flush()
            os.fsync(stream.fileno())
        tmp.replace(self.folder / "progress.json")

    def clear(self):
        if self.displayed:
            print("\r\033[K", end="", flush=True)
            self.displayed = False

    def tick(self):
        if monotonic() < self.next_tick:
            return
        self.save()
        self.next_tick = monotonic() + STATUS_SECONDS
        rate = self.written / max(self.state["elapsed"], 0.001)
        goal = self.planned
        if goal is None and self.processed and self.written:
            # Оценка по плотности строк в уже пройденных ветвях, без второго обхода.
            space = 1 << (BITS - len(PREFIX))
            goal = min(self.upper, (self.written * space + self.processed - 1) // self.processed)
        speed = f"{rate:.1f}" if rate < 10 else f"{rate:.0f}"
        text = f"Файл {self.number + 1} | {self.written:,} строк | {speed} стр/с"
        if goal and rate:
            amount = f"{goal:,}" if goal < 10**9 else f"{goal:.3g}"
            label = "итог" if self.planned is not None else "прогноз"
            eta = duration((goal - self.written) / rate)
            text += f" | {label} {amount} | осталось ≈{eta}"
        else:
            text += f" | поиск, прошло {duration(self.state['elapsed'])}"
        if sys.stdout.isatty() and len(text) < shutil.get_terminal_size().columns:
            print("\r\033[K" + text, end="", flush=True)
            self.displayed = True
        else:
            self.clear()
            print(text, flush=True)

    def finish_file(self):
        self.output.flush()
        os.fsync(self.output.fileno())
        self.output.close()
        self.output = None
        self.number += 1
        self.path(self.number, True).rename(self.path(self.number))
        self.save()
        self.clear()
        print(f"Готов файл {self.path(self.number).name}. Всего строк: {self.written:,}", flush=True)

    def write(self, generate):
        print(f"Папка результатов: {self.folder}", flush=True)
        self.save()
        try:
            if not MAX_RESULTS or self.written < MAX_RESULTS:
                for value in generate(after=self.last, progress=self):
                    if self.output is None:
                        path = self.path(self.number + 1, True)
                        self.output = path.open("ab")
                    if self.written % 10000 == 0 and shutil.disk_usage(self.folder).free < RESERVE:
                        raise OSError("Место заканчивается. После освобождения места запустите скрипт снова.")
                    self.output.write((value + "\n").encode("ascii"))
                    self.written += 1
                    self.last = value
                    if self.written % self.per_file == 0:
                        self.finish_file()
                    if MAX_RESULTS and self.written >= MAX_RESULTS:
                        break
            if self.output is not None:
                self.finish_file()
            elif self.path(self.number + 1, True).exists():
                # Последняя строка могла попасть на диск перед самым закрытием окна.
                path = self.path(self.number + 1, True)
                if path.stat().st_size:
                    self.number += 1
                    path.rename(self.path(self.number))
            self.save(done=True)
        finally:
            self.clear()
            if self.output is not None:
                self.output.close()
                self.output = None
        print(f"Готово. Файлов: {self.number}. Строк: {self.written:,}. "
              f"Время: {duration(self.state['elapsed'])}. Папка: {self.folder}")


def main():
    src = BASE / INPUT_FILE
    dst = BASE / OUTPUT_FILE
    if type(FILE_SIZE_MIB) is not int or FILE_SIZE_MIB < 1:
        raise ValueError("FILE_SIZE_MIB должно быть целым числом от 1.")
    if COUNT_MODE not in ("formula", "exact"):
        raise ValueError('Для COUNT_MODE выберите "formula" или "exact".')
    if not isinstance(STATUS_SECONDS, (int, float)) or not 0 < STATUS_SECONDS <= 86400:
        raise ValueError("STATUS_SECONDS должно быть больше нуля и не больше 86400.")
    plans = get_plans()
    rows = read_rows(src, plans)
    if not REUSE_ROWS:
        plans = [ranges for ranges in plans if len(ranges) <= len(rows)]
    print(f"Подходящих строк: {len(rows)}. Длина результата: {BITS} бит.")
    print("Проверяем количество частей:", ", ".join(str(len(ranges)) for ranges in plans))
    if len(plans) == 1:
        print("Диапазоны" + (" в любом порядке" if ANY_ORDER else " по порядку") + ":",
              ", ".join(f"{lo}–{hi}" for lo, hi in plans[0]))
    if PREFIX:
        print(f"Обязательное начало: {PREFIX}")
    per_file = FILE_SIZE_MIB * 1024**2 // (BITS + 1)
    key = run_key(rows)
    folder, state = previous_run(dst, key) if not COUNT_ONLY else (None, None)
    planned = None
    generate = None
    if COUNT_MODE == "formula":
        totals = count_by_lengths(map(len, rows), plans)
        print(f"По формуле для длины {BITS} бит, до удаления совпадений:")
        for parts, amount in totals.items():
            print(f"  Частей: {parts}. Сборок: {amount:,}")
        total = sum(totals.values())
        print(f"Всего сборок с повторами: {total:,}.")
        print("Подсчёт учитывает длины и сдвиги. Префикс и запреты повторов применяются при генерации.")
        upper = min(total, 2 ** (BITS - len(PREFIX)))
        if MAX_RESULTS:
            upper = min(upper, MAX_RESULTS)
        print(f"Верхняя граница записи: {upper:,} строк, {upper * (BITS + 1):,} байт.")
    else:
        if state is not None:
            print("Использую ранее сохранённый точный подсчёт.")
            total = state["total"]
        else:
            print("Считаю уникальные варианты до записи...", flush=True)
            count, generate = build_search(rows, plans)
            total = count()
        planned = min(total, MAX_RESULTS) if MAX_RESULTS else total
        upper = planned
        size = planned * (BITS + 1)
        files = (planned + per_file - 1) // per_file
        print(f"Уникальных вариантов: {total:,}.")
        print(f"С учётом лимита: {planned:,} строк, {size:,} байт. Файлов: {files:,}.")
    print(f"В одном файле до {FILE_SIZE_MIB} МиБ, до {per_file:,} строк.")
    if COUNT_ONLY or not total:
        print("Файлы не создавались.")
        return
    if planned is None and upper * (BITS + 1) + RESERVE > shutil.disk_usage(dst.parent).free:
        print("Верхняя граница превышает свободное место. При нехватке места запись остановится.")
    if folder is not None:
        print(f"Найден незавершённый запуск: {folder}")
        print(f"На момент последнего сохранения записано строк: {state['written']:,}.")
        answer = input("Продолжить? (да / заново / нет): ").strip().lower()
        if answer in ("заново", "new"):
            folder = state = None
            answer = "да"
    else:
        answer = input("Начать генерацию и запись? (да/нет): ").strip().lower()
    if answer not in ("да", "д", "yes", "y"):
        print("Отменено. Файлы не создавались.")
        return
    if generate is None:
        _, generate = build_search(rows, plans)
    if folder is None:
        folder = Path(tempfile.mkdtemp(dir=dst.parent, prefix=dst.stem + "_"))
    with exclusive_run(folder):
        if state is not None:
            state = json.loads((folder / "progress.json").read_text(encoding="utf-8"))
            if state["key"] != key or state["done"]:
                raise ValueError("Состояние изменилось. Запустите скрипт ещё раз.")
        run = Run(folder, dst, state or {"key": key, "total": total}, per_file, planned, upper)
        if state is not None:
            run.restore()
        if planned is not None and (planned - run.written) * (BITS + 1) + RESERVE > shutil.disk_usage(folder).free:
            raise ValueError("Недостаточно места. Освободите место или задайте MAX_RESULTS.")
        run.write(generate)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(f"Ошибка: {error}")
    except EOFError:
        sys.exit("Для подтверждения запустите скрипт в терминале.")
    except KeyboardInterrupt:
        sys.exit("Остановлено. Для продолжения запустите скрипт снова с теми же настройками.")
