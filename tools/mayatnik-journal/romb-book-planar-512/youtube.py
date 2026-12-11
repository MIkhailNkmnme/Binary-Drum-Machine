"""Prepare or send the 17 completed MP4s through the project's binary channel uploader."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys


SERIES = Path(__file__).resolve().parent
CATALOG = "https://1001100.online/issledovanie/romb-planar-turns/video.html"
UPLOADER = SERIES.parents[1] / "youtube" / "api.py"


def prepare(directory):
    metadata = directory / "youtube"
    metadata.mkdir(exist_ok=True)
    entries = []
    for report in sorted(directory.glob("*.json")):
        record = json.loads(report.read_text(encoding="utf-8"))
        if not isinstance(record, dict) or "variant" not in record:
            continue
        variant = record["variant"]
        stem = variant["id"]
        video = directory / (stem + ".mp4")
        item = next(entry for entry in record["files"] if entry["name"] == video.name)
        with video.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != item["sha256"]:
                raise ValueError("Файл изменился после рендера: " + video.name)
        kind = variant["kind"]
        title = ("Ромбо-книга" if kind == "book" else "Ромбовый Маятник") + " · " + variant["title"]
        if kind == "book":
            about = "Один поворот показан одновременно спереди, справа, сзади и слева. Створки проходят углы от 90° до 360° вместе и по очереди."
        elif kind == "field":
            about = ("Левая половина среднего ряда уложена на вертикаль вниз. От неё строится XOR влево, справа идёт обычный проход."
                     if variant["turned"] else "Обычное построение ромба от верхней вершины с попарным XOR в нижней половине.")
        elif kind == "current":
            about = f"На кадре 308 по кругу сменяются выборки одного уровня. Число фаз — {variant['phaseCount']}. Биты каждого следующего уровня читаются из родительской фазы."
        else:
            about = f"На каждом исходном кадре показывается полный набор выборок ({variant['phaseCount']}). После полного набора Маятник делает следующий шаг."
        description = (title + "\n\n" + about + "\n\nСобственный математический рисунок Зеркалиуса. "
                       "1024 кадра, 512×512, интервал 115 мс. Видео создано без звуковой дорожки.\n\nВсе варианты и GIF\n" + CATALOG)
        title_file = metadata / (stem + ".title.txt")
        description_file = metadata / (stem + ".description.txt")
        title_file.write_text(title + "\n", encoding="utf-8")
        description_file.write_text(description + "\n", encoding="utf-8")
        entries.append((video, title_file, description_file))
    if len(entries) != 17:
        raise ValueError(f"Готовы {len(entries)} из 17 пар, пакет ещё формируется.")
    return entries


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--upload", action="store_true")
    args = parser.parse_args()
    entries = prepare(args.directory.resolve(strict=True))
    if args.upload:
        for video, title, description in entries:
            subprocess.run([sys.executable, str(UPLOADER), "upload", "--channel", "binary",
                            "--file", str(video), "--title", str(title), "--description", str(description),
                            "--privacy", "public"], check=True)
    else:
        print("Подготовлены названия и описания для", len(entries), "роликов.")
