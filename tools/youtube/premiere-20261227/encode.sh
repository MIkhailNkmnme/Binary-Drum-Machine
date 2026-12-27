#!/usr/bin/env bash
set -euo pipefail
src=$(dirname "$0")
out=$1
mkdir -p "$out"
node "$src/render.cjs" "$out/score.f32" | ffmpeg -v warning -y -f rawvideo -pix_fmt rgba -video_size 1920x1080 -framerate 30 -i pipe:0 \
 -vf 'scale=out_color_matrix=bt709,format=yuv420p' -colorspace bt709 -color_trc bt709 -color_primaries bt709 -c:v libx264 -threads 3 -crf 15 -preset veryfast -g 60 "$out/film.mp4"
ffmpeg -v warning -y -i "$out/film.mp4" -f f32le -ar 48000 -ac 2 -i "$out/score.f32" -c:v copy -c:a aac -b:a 256k -movflags +faststart -metadata artist=Зеркалиус -metadata title='Премьера · Девять уровней ромба' "$out/premiere.mp4"
# Монохромный вариант. Оставляем яркость, обнуляем цветность и переносим звук без перекодирования.
ffmpeg -v warning -y -i "$out/premiere.mp4" -vf 'hue=s=0,format=yuv420p' -c:v libx264 -preset veryfast -crf 14 -threads 3 -g 60 -c:a copy -movflags +faststart -metadata title='Девять уровней ромба · Оттенки серого' "$out/premiere-gray.mp4"
