#!/usr/bin/env bash
set -euo pipefail
src=$(dirname "$0")
out=$1
node "$src/events.cjs" > "$out/events.json"
python3 "$src/beat.py" "$out"
mkdir -p "$out/music"
for format in phone youtube-4k; do
  name="zerkalius-0-1024-$format.mp4"
  ffmpeg -y -v warning -i "$out/$name" -i "$out/grid.wav" -map 0:v -map 1:a \
    -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart "$out/music/$name"
done
