#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export OUT=${OUT:-$PWD/../../../outputs/pendulum-812}
mkdir -p "$OUT"
for name in "$@";do
 case $name in
   down-812) size=511x511; zoom=4;;
   fold-812) size=511x256; zoom=4;;
   sound-3550) size=255x127; zoom=8;;
   *) exit 2;;
 esac
 target="$OUT/$name"
 fps=8
 node build.cjs "$name" | ffmpeg -nostdin -v error -y -f rawvideo -pixel_format rgb24 -video_size "$size" -framerate "$fps" -i - -c:v png -compression_level 3 -threads 3 "$target-temp.mov"
 ffmpeg -nostdin -v error -y -i "$target-temp.mov" -f f32le -ar 48000 -ac 2 -i "$target.f32le" -map 0:v:0 -map 1:a:0 -c:v copy -c:a pcm_s24le -movflags +faststart -movie_timescale 48000 "$target.mov"
 ffmpeg -nostdin -v error -y -i "$target.mov" -vf "scale=iw*$zoom:ih*$zoom:flags=neighbor+full_chroma_int+accurate_rnd:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -crf 12 -preset veryfast -threads 4 -g 32 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -movflags +faststart -movie_timescale 48000 "$target.mp4"
 sha256sum "$target.mov" "$target.mp4"
done
