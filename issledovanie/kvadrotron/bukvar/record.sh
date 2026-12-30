#!/bin/bash
# Usage: bash record.sh OUTPUT_DIR SCALE [START [END]]
set -euo pipefail
out=$1
scale=$2
start=${3:-0}
end=${4:-133641}
case "$scale" in
 2) size=3840x2160; q=39; map=map.bin;;
 1) size=1080x1920; q=40; map=mobile.bin;;
 *) exit 1;;
esac
name="$out/Bukvar-$size-60"
if ((start!=0 || end!=133641)); then name="$name-$start-$end"; fi
"$out/render" "$start" "$end" "$scale" < "$out/$map" |
 ffmpeg -nostdin -hide_banner -loglevel warning -stats_period 10 -progress "$name.progress" \
 -vaapi_device /dev/dri/renderD128 -f rawvideo -pix_fmt nv12 -s "$size" -r 60 \
 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -i - \
 -vf hwupload -c:v h264_vaapi -rc_mode CQP -qp "${QP:-$q}" \
 -g 120 -bf 0 -movflags +frag_keyframe+empty_moov+default_base_moof \
 -metadata title="Букварь Битполя · $size · 60 FPS" -n "$name.part.mp4"
frames=$(ffprobe -v error -count_packets -select_streams v:0 -show_entries stream=nb_read_packets -of csv=p=0 "$name.part.mp4")
test "$frames" = "$((end-start))"
mv "$name.part.mp4" "$name.mp4"
