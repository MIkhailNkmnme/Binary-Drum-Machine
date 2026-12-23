#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$(realpath "$1")
# One native canvas per frame. Never resample the spatial lattice.
node "$here/compose.cjs" "$out" | ffmpeg -hide_banner -loglevel warning -y \
  -progress "$out/encode-progress.log" -nostats -f rawvideo -framerate 5 -video_size 2400x1350 -pixel_format rgba -i pipe:0 \
  -filter_complex_threads 2 -filter_complex '[0:v]split=2[a][b];[a]format=rgb24[rgb];[b]scale=iw:ih:out_color_matrix=bt709,format=yuv420p[yuv]' \
  -map '[rgb]' -an -c:v libx264rgb -threads 2 -crf 0 -preset veryfast -g 25 -movflags +faststart \
  -metadata title='Зеркалиус · 85 фаз · RGB 1:1' "$out/zerkalius-85-rgb.mp4" \
  -map '[yuv]' -an -c:v libx264 -threads 2 -preset veryfast -crf 14 -maxrate 22M -bufsize 38M -g 25 \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 -color_range tv -movflags +faststart \
  -metadata title='Зеркалиус · 85 фаз · РомбоМаятник' "$out/zerkalius-85.mp4"
