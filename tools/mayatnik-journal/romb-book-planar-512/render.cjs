"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const {createModel} = require("./model.cjs");
const {planarVariants, createPlanarRenderer} = require("./planar.cjs");
const frames = 1024, width = 512, height = 512;
const digest = async file => {
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
};

async function encode(variant, runtime, directory) {
  const paths = ["mp4", "gif"].map(ext => path.join(directory, variant.id + "." + ext));
  const working = paths.map(file => file.replace(/\.(mp4|gif)$/, ".partial.$1"));
  const report = path.join(directory, variant.id + ".json");
  if (fs.existsSync(report) && paths.every(file => fs.existsSync(file))) {
    const previous = JSON.parse(fs.readFileSync(report));
    if (previous.frames === frames && previous.files.every(item =>
      fs.statSync(path.join(directory, item.name)).size === item.bytes)) return;
    throw new Error("Неполная квитанция для " + variant.id);
  }
  const model = createModel(runtime, variant.sceneName, variant.turned);
  const sources = {fieldRevision:model.revision};
  if (variant.kind === "book") {
    const modules = path.resolve(__dirname, "../../../mayatnik");
    sources.bookGeometrySha256 = await digest(path.join(modules, "mayatnik-rhomb-book.js"));
    sources.bookControlsSha256 = await digest(path.join(modules, "mayatnik-rhomb-book-controls.js"));
  }
  const renderer = planarVariants.includes(variant) ? createPlanarRenderer : require("./book.cjs").createBookRenderer;
  const render = renderer(variant, model, runtime);
  const filter = "[0:v]split=3[video][colors][pixels];[colors]palettegen=stats_mode=single:reserve_transparent=0[pal];" +
    "[pixels][pal]paletteuse=new=1:dither=none[gif]";
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pixel_format", "rgba",
    "-video_size", "512x512", "-framerate", "200/23", "-i", "pipe:0", "-filter_complex_threads", "1",
    "-filter_complex", filter, "-map", "[video]", "-an", "-c:v", "libx264", "-threads", "2", "-crf", "15",
    "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", working[0],
    "-map", "[gif]", "-an", "-threads", "1", "-loop", "0", working[1]];
  const encoder = spawn(process.env.FFMPEG || "ffmpeg", args, {stdio:["pipe", "ignore", "inherit"], windowsHide:true});
  let failure;
  encoder.stdin.on("error", error => { failure = error; });
  const done = new Promise(resolve => {
    encoder.once("error", error => resolve({error}));
    encoder.once("close", code => resolve({code}));
  });
  try {
    for (let index = 0; index < frames; index++) {
      const pixels = render(index);
      if (pixels.byteLength !== width * height * 4) throw new Error("Неверный размер растра");
      if (failure) throw failure;
      if (!encoder.stdin.write(pixels)) {
        const result = await Promise.race([once(encoder.stdin, "drain"), done]);
        if (!Array.isArray(result)) throw result.error || new Error("FFmpeg остановлен, код " + result.code);
      }
      if (index % 128 === 0) console.log(variant.id, index, "/", frames);
    }
    encoder.stdin.end();
    const result = await done;
    if (result.code !== 0) throw result.error || new Error("FFmpeg завершён с кодом " + result.code);
    for (let i = 0; i < paths.length; i++) fs.renameSync(working[i], paths[i]);
    const files = await Promise.all(paths.map(async file => ({
      name:path.basename(file), bytes:fs.statSync(file).size, sha256:await digest(file)
    })));
    fs.writeFileSync(report, JSON.stringify({variant, sources, width, height, frames, fps:"200/23", audio:false, files}, null, 2) + "\n");
    console.log("Готово", variant.id);
  } finally {
    encoder.stdin.destroy();
    if (encoder.exitCode === null) encoder.kill();
    model.close?.();
  }
}

async function main() {
  const [id, directory, runtime] = process.argv.slice(2);
  if (id === "--list") return console.log(JSON.stringify([...planarVariants, ...require("./book.cjs").bookVariants]));
  const variant = planarVariants.find(item => item.id === id) || require("./book.cjs").bookVariants.find(item => item.id === id);
  if (!variant || !directory || !runtime) throw new Error("render.cjs <вариант> <папка выпуска> <папка Node с зависимостями>");
  fs.mkdirSync(directory, {recursive:true});
  await encode(variant, path.resolve(runtime), path.resolve(directory));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
