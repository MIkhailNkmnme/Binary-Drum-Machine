"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {createHash} = require("node:crypto");
const {spawn} = require("node:child_process");
const {createNative, revision} = require("./native.cjs");

const output = path.resolve(process.argv[2] || "out");
const runtime = process.argv[3] && path.resolve(process.argv[3]);
const edition = process.argv[4] || "13";
if (!["13", "288", "288-top"].includes(edition)) throw Error("Expected edition 13, 288 or 288-top.");
const bottomFirst = edition === "288-top";
const sceneId = bottomFirst ? "288" : edition;
const sceneFile = path.join(__dirname, "scene-" + sceneId + ".json");
const raw = fs.readFileSync(sceneFile);
const scene = JSON.parse(raw);
const sourceDigest = createHash("sha256").update(raw).digest("hex");
const grid = sceneId === "288";
const layout = bottomFirst ? "grid-mirror-bottom-first" : grid ? "grid-mirror-bottom" : "corners";
const videoWidth = grid ? 4096 : 3840, videoHeight = grid ? 4096 : 2160;
const stem = "romb-" + scene.settings.rows + "-frame-" + sceneId + (bottomFirst ? "-grid-top" : grid ? "-grid" : "");
const master = path.join(output, stem + "-native.mov");
const movie = path.join(output, stem + "-4k.mp4");
const manifest = path.join(output, "render.json");
const frames = 1024, fps = "200/23";
const ffmpeg = process.env.FFMPEG || "ffmpeg";

function run(args, input) {
  const child = spawn(ffmpeg, ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...args],
    {stdio:[input ? "pipe" : "ignore", "ignore", "inherit"], windowsHide:true});
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", code => code === 0 ? resolve() : reject(Error("FFmpeg exited with " + code)));
  });
  if (input) {
    child.stdin.on("error", () => {});
    done.catch(() => {});
  }
  return {child, done};
}

async function digest(file) {
  const hash = createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function main() {
  if (scene.settings.step !== 1 || Number(scene.settings.speed) !== 50 || scene.frame !== Number(sceneId))
    throw Error("Scene transport differs from this release.");
  fs.mkdirSync(output, {recursive:true});
  const model = createNative(scene, runtime, grid ? {layout} : {});
  const {width, height} = model;
  const stamp = master + ".json";
  const identity = {sourceDigest, revision, layout, width, height, frames, fps, start:scene.frame};
  try {
    const previous = fs.existsSync(stamp) && JSON.parse(fs.readFileSync(stamp, "utf8"));
    if (!(previous && fs.existsSync(master) && JSON.stringify(previous.identity) === JSON.stringify(identity)
        && previous.sha256 === await digest(master))) {
      const partial = master + ".partial.mov";
      const {child, done} = run(["-f", "rawvideo", "-pixel_format", "rgba", "-video_size",
        width + "x" + height, "-framerate", fps, "-i", "pipe:0", "-an", "-c:v", "png",
        "-threads", "2", "-pred", "mixed", "-pix_fmt", "rgb24", partial], true);
      try {
        for (let i = 0; i < frames; i++) {
          const {data} = model.render(scene.frame + i);
          const packet = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
          await new Promise((resolve, reject) => child.stdin.write(packet, err => err ? reject(err) : resolve()));
          if ((i + 1) % 64 === 0) console.log(stem + " " + (i + 1) + "/" + frames);
        }
        child.stdin.end();
        await done;
      } finally {
        if (child.exitCode === null) child.kill();
      }
      fs.renameSync(partial, master);
      fs.writeFileSync(stamp, JSON.stringify({identity, sha256:await digest(master)}, null, 2));
    }
  } finally {
    model.close();
  }
  const scale = Math.floor(Math.min(videoWidth / width, videoHeight / height));
  const side = width * scale, tall = height * scale;
  const left = Math.floor((videoWidth - side) / 2), top = Math.floor((videoHeight - tall) / 2);
  if (grid && (side !== videoWidth || tall !== videoHeight)) throw Error("The mirrored grid must fill the whole frame.");
  const filter = "scale=" + side + ":" + tall + ":flags=neighbor,format=rgb24,pad=" + videoWidth + ":" + videoHeight + ":" +
    left + ":" + top + ":color=0x0b1620,setsar=1,format=yuv420p";
  const partial = movie + ".partial.mp4";
  console.log("Encoding UHD " + stem);
  await run(["-threads", "2", "-i", master, "-map", "0:v:0", "-an", "-filter_threads", "2",
    "-vf", filter, "-c:v", "libx264", "-threads", "4", "-preset", "veryfast", "-crf", "16",
    "-movflags", "+faststart", partial], false).done;
  fs.renameSync(partial, movie);
  const report = {...identity, end:scene.frame + frames - 1, durationSeconds:frames * .115,
    master:path.basename(master), masterSha256:await digest(master), video:path.basename(movie),
    videoWidth, videoHeight, integerScale:scale, left, top, audio:false,
    bytes:fs.statSync(movie).size, videoSha256:await digest(movie)};
  fs.writeFileSync(manifest, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report));
}

main().catch(error => {console.error(error); process.exitCode = 1;});
