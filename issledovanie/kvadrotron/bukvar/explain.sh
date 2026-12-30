#!/bin/bash
# bash explain.sh WORK_DIR 1|2
set -euo pipefail
out=$1
scale=$2
case "$scale" in
 1) size=1080x1920;;
 2) size=3840x2160;;
 *) exit 1;;
esac
name="$out/Explanation-$size"
node explain.cjs "$out" "$scale" |
 ffmpeg -nostdin -hide_banner -loglevel warning -stats_period 10 -progress "$name.progress" \
 -vaapi_device /dev/dri/renderD128 -f rawvideo -pix_fmt rgba -s "$size" -r 60 \
 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -i - -filter_threads 1 \
 -vf 'scale=out_color_matrix=bt709:out_range=tv,format=nv12,hwupload' \
 -c:v h264_vaapi -rc_mode CQP -qp 24 -g 120 -bf 0 -movflags +faststart \
 -metadata title="Букварь Битполя · Две спирали и фазы · $size" -n "$name.part.mp4"
frames=$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$name.part.mp4")
test "$frames" = 1800
mv "$name.part.mp4" "$name.mp4"
