#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$(realpath "$1")
python3 "$here/rhythm.py" "$out"
# One native canvas per frame. Never resample the spatial lattice.
emit_frames() {
  local from
  for ((from=0;from<${COUNT:-3000};from+=48)); do
    FROM=$from UNTIL=$((from+48)) node "$here/compose.cjs" "$out" || return 1
  done
}
emit_frames | ffmpeg -hide_banner -loglevel warning -y \
  -progress "$out/encode-progress.log" -nostats -f rawvideo -framerate 5 -video_size 2400x1350 -pixel_format rgba -i pipe:0 \
  -filter_complex_threads 2 -filter_complex '[0:v]split=2[a][b];[a]format=rgb24[rgb];[b]scale=iw:ih:out_color_matrix=bt709,format=yuv420p[yuv]' \
  -map '[rgb]' -an -c:v libx264rgb -threads 2 -crf 0 -preset ultrafast -g 25 \
  -metadata title='Зеркалиус · 85 фаз · RGB 1:1' "$out/zerkalius-85-rgb-video.mp4" \
  -map '[yuv]' -an -c:v libx264 -threads 2 -preset veryfast -crf 14 -maxrate 22M -bufsize 38M -g 25 \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 -color_range tv \
  -metadata title='Зеркалиус · 85 фаз · РомбоМаятник' "$out/zerkalius-85-video.mp4"

for name in zerkalius-85 zerkalius-85-rgb; do
  movie="$out/$name-video.mp4"
  frames=$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$movie")
  [[ "$frames" == 3000 ]] || { echo "Incomplete video $frames" >&2; exit 1; }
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
