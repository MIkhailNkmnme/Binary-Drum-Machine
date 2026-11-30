// The recording tab renders one frame at a time. This worker encodes and writes it.
importScripts("vendor/mediabunny-1.65.0.min.js", "mayatnik-video-render.js?v=078", "mayatnik-lossless-video.js?v=001");

let context, movie, stream;

async function cancel() {
  await movie?.cancel().catch(() => {});
  await stream?.abort().catch(() => {});
  movie = stream = null;
}

self.addEventListener("message", async ({data}) => {
  try {
    if (data.type === "start") {
      const canvas = new OffscreenCanvas(data.width, data.height);
      context = canvas.getContext("2d", {alpha: false});
      if (!context) throw Error("Браузер не создал фоновый холст для видео.");
      context.imageSmoothingEnabled = false;
      if (data.destination) stream = await data.destination.createWritable();
      movie = data.codec.lossless
        ? await self.MayatnikLosslessVideo.create(canvas,stream)
        : await self.MayatnikVideoRender.recordCanvas(canvas, data.codec, stream);
    } else if (data.type === "frame") {
      try {
        context.drawImage(data.picture, 0, 0);
      } finally {
        data.picture.close();
      }
      await movie.add(data.time, data.duration);
    } else if (data.type === "finish") {
      const file = await movie.finish();
      await stream?.close();
      movie = stream = null;
      self.postMessage({file});
      return;
    } else if (data.type === "cancel") {
      await cancel();
    }
    self.postMessage({});
  } catch (error) {
    await cancel();
    self.postMessage({error: error.message || String(error)});
  }
});
