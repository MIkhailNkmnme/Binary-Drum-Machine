#!/bin/bash
# bash join.sh WORK_DIR DEST_DIR 1080x1920|3840x2160
set -euo pipefail
src=$(realpath "$1")
dest=$(realpath "$2")
size=$3
case "$size" in 1080x1920|3840x2160) ;; *) exit 1;; esac
suffix=''
duration=2196.150000
first=2195.5
last=2225.15
if [ "${4:-}" = short ];then
 test "$size" = 1080x1920
 suffix=-12min
 duration=690.000000
 first=689.5
 last=719
fi
id=$size$suffix
cd "$src"
part="Cycle-$size-60$suffix.mp4"
tail="Explanation-$size.mp4"
name="$dest/Bukvar-$size-60$suffix"
test -s "$part" && test -s "$tail"
test ! -e "$name.mp4"
printf "file '%s'\nduration %s\nfile '%s'\n" "$part" "$duration" "$tail" > "$id.ffconcat"
ffmpeg -loglevel warning -nostdin -stats_period 15 -progress "$id.join-progress" \
 -f concat -safe 1 -i "$id.ffconcat" -map 0:v:0 -c copy -moov_size 4194304 \
 -metadata title="Букварь Битполя · $size · 60 FPS" -n "$name.part.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,nb_frames,duration -of json "$name.part.mp4" > "$id.json"
node - "$size" "$id" <<'JS'
const assert=require('node:assert/strict');
const [size,id]=process.argv.slice(2),brief=id.endsWith('-12min');
const {streams}=JSON.parse(require('node:fs').readFileSync(id+'.json','utf8'));
assert.equal(streams.length,1);
const v=streams[0];
assert.equal(v.width+'x'+v.height,size);
assert.equal(v.codec_name,'h264');
assert.equal(v.avg_frame_rate,'60/1');
assert.equal(v.nb_frames,brief?'43200':'133569');
assert.equal(v.duration,brief?'720.000000':'2226.150000');
JS
# Decode through the transition and the final second before delivery.
ffmpeg -nostdin -v error -xerror -ss "$first" -i "$name.part.mp4" -t 2 -f null -
ffmpeg -nostdin -v error -xerror -ss "$last" -i "$name.part.mp4" -t 1 -f null -
mv "$name.part.mp4" "$name.mp4"
