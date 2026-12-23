#!/usr/bin/env bash
set -euo pipefail
cd "$1"
# Read each lossless canvas once, even while subsequent frames are being drawn.
stream_frames() {
  local i name next limit
  for ((i=0;i<=1024;i++)); do
    printf -v name 'frames/%04d.png' "$i"
    printf -v next 'frames/%04d.png' "$((i+1))"
    limit=$((SECONDS+90))
    while [[ ! -s "$name" || ( "$i" -lt 1024 && ! -s "$next" ) ]]; do
      if ((SECONDS>=limit)); then echo "Нет кадра $i или следующего" >&2; return 1; fi
      sleep 0.5
    done
    if ((i==1024)); then sleep 0.5; fi
    cat "$name"
  done
}
common=(-an -c:v h264_vaapi -profile:v high -rc_mode CQP -qp 16 -g 48 -bf 2
        -colorspace bt709 -color_trc bt709 -color_primaries bt709 -color_range tv
        -metadata artist=Зеркалиус -metadata title='Зеркалиус · XOR · 0–1024' -movflags +faststart)
stream_frames | ffmpeg -hide_banner -loglevel warning -y -vaapi_device /dev/dri/renderD128 \
  -progress encode-progress.log -nostats -filter_complex_threads 2 \
  -threads 2 -f image2pipe -framerate 24 -c:v png -i pipe:0 \
  -threads 1 -framerate 24 -i labels/%04d.png \
  -filter_complex '[0:v]split=2[wide][vertical];[1:v]split=2[caption][strip];
    [wide]scale=3840:2160:flags=neighbor:out_color_matrix=bt709,format=yuv420p[uhd];
    [vertical]crop=540:960:690:60,scale=1080:1920:flags=neighbor:out_color_matrix=bt709,format=yuv420p[hd];
    [caption]scale=1440:264:flags=lanczos:out_color_matrix=bt709,format=yuva420p[title];
    [uhd][title]overlay=1200:1836,format=nv12,hwupload[landscape];
    [hd][strip]overlay=60:1720,format=nv12,hwupload[portrait]' \
  -map '[portrait]' "${common[@]}" -level:v 4.1 zerkalius-0-1024-phone.mp4 \
  -map '[landscape]' "${common[@]}" -level:v 5.1 zerkalius-0-1024-youtube-4k.mp4
