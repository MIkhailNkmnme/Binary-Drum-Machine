#!/bin/bash
# bash join.sh WORK_DIR DEST_DIR 1080x1920|3840x2160
set -euo pipefail
src=$(realpath "$1")
dest=$(realpath "$2")
size=$3
case "$size" in 1080x1920|3840x2160) ;; *) exit 1;; esac
cd "$src"
part="Cycle-$size-60.mp4"
tail="Explanation-$size.mp4"
name="$dest/Bukvar-$size-60"
test -s "$part" && test -s "$tail"
test ! -e "$name.mp4"
printf "file '%s'\nduration 2196.150000\nfile '%s'\n" "$part" "$tail" > "$size.ffconcat"
ffmpeg -loglevel warning -nostdin -stats_period 15 -progress "$size.join-progress" \
 -f concat -safe 1 -i "$size.ffconcat" -map 0:v:0 -c copy -moov_size 4194304 \
 -metadata title="Букварь Битполя · $size · 60 FPS" -n "$name.part.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,nb_frames,duration -of json "$name.part.mp4" > "$size.json"
node - "$size" <<'JS'
const assert=require('node:assert/strict');
const size=process.argv[2],{streams}=JSON.parse(require('node:fs').readFileSync(size+'.json','utf8'));
assert.equal(streams.length,1);
const v=streams[0];
assert.equal(v.width+'x'+v.height,size);
assert.equal(v.codec_name,'h264');
assert.equal(v.avg_frame_rate,'60/1');
assert.equal(v.nb_frames,'133569');
assert.equal(v.duration,'2226.150000');
JS
# Decode through the transition and the final second before delivery.
ffmpeg -nostdin -v error -xerror -ss 2195.5 -i "$name.part.mp4" -t 2 -f null -
ffmpeg -nostdin -v error -xerror -ss 2225.15 -i "$name.part.mp4" -t 1 -f null -
mv "$name.part.mp4" "$name.mp4"
