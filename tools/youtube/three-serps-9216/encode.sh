#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$(realpath "$1")
export STRIDE=${STRIDE:-8}
case $STRIDE in 8|16) ;; *) exit 1 ;; esac
period=$((1024/STRIDE))
python3 "$here/rhythm.py" "$out"
node "$here/compose.cjs" "$out" | ffmpeg -hide_banner -loglevel warning -y \
  -progress "$out/encode-progress.log" -nostats -f rawvideo -framerate 5 -video_size 1920x1080 -pixel_format rgba -i pipe:0 \
  -filter_complex_threads 2 -filter_complex '[0:v]split=2[a][b];[a]format=rgb24[rgb];[b]scale=iw:ih:out_color_matrix=bt709,format=yuv420p[yuv]' \
  -map '[rgb]' -an -c:v libx264rgb -threads 2 -crf 0 -preset ultrafast -g 32 -force_key_frames "expr:eq(mod(n,$period),0)" \
  -metadata title='Зеркалиус · Три серпа · RGB 1:1' "$out/three-serps-9216-rgb-video.mp4" \
  -map '[yuv]' -an -c:v libx264 -threads 2 -preset veryfast -crf 12 -maxrate 22M -bufsize 38M -g 32 -force_key_frames "expr:eq(mod(n,$period),0)" \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 -color_range tv \
  -metadata title='Зеркалиус · Три серпа · РомбоМаятник' "$out/three-serps-9216-video.mp4"

for name in three-serps-9216 three-serps-9216-rgb; do
  movie="$out/$name-video.mp4"
  frames=$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$movie")
  [[ "$frames" == $((9216/STRIDE+11)) ]] || { echo "Incomplete video $frames" >&2; exit 1; }
  if [[ $name == *-rgb ]]; then
    audio=(-c:a alac)
  else
    audio=(-c:a aac -b:a 256k -movflags +faststart)
  fi
  ffmpeg -hide_banner -nostats -loglevel warning -y -i "$movie" -i "$out/rhythm.wav" \
    -map 0:v:0 -map 1:a:0 -c:v copy "${audio[@]}" -metadata artist=Зеркалиус "$out/$name.part.mp4"
  mv "$out/$name.part.mp4" "$out/$name.mp4"
  ffprobe -v error -show_entries stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_frames,duration,sample_rate,channels:format=size "$out/$name.mp4"
done
