const assert = require("node:assert/strict");

module.exports = async function checkSound(page) {
  const click = (selector) => page.locator(selector).click();
  const pressed = (selector) => page.locator(selector).getAttribute("aria-pressed");
  const labels = ["waves", "meetings", "bounces"];
  const signal = await page.evaluate(async () => {
    const frames = Array.from({ length: 127 }, (_, i) => SalutField.frame(i, { lattice: true }));
    const examples = SalutWaves.examples(frames);
    const measurements = [];
    for (const [track, frame] of Object.entries(examples)) {
      const ctx = new OfflineAudioContext(2, 24000, 48000);
      SalutSound.synthesize(ctx, ctx.destination, track, frame, false, 180);
      const rendered = await ctx.startRendering();
      const peaks = [0, 1].map(ch => {
        const samples = rendered.getChannelData(ch);
        if (!samples.every(Number.isFinite) || samples.slice(-2400).some(Boolean)) throw Error("invalid tail");
        return samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
      });
      measurements.push([track, frame.at, ...peaks]);
    }
    const quiet = new OfflineAudioContext(2, 12000, 48000);
    SalutSound.synthesize(quiet, quiet.destination, "meetings", frames[1], false, 180);
    SalutSound.synthesize(quiet, quiet.destination, "bounces", examples.meetings, false, 180);
    SalutSound.synthesize(quiet, quiet.destination, "waves", frames[0], false, 180);
    const silence = await quiet.startRendering();
    if ([0, 1].some(ch => silence.getChannelData(ch).some(Boolean))) throw Error("unexpected sound");
    return measurements;
  });
  assert.deepEqual(signal.map(m => m[1]), [1, 65, 66]);
  for (const [, , left, right] of signal) assert.ok(Math.max(left, right) > .01 && Math.max(left, right) < .3);
  assert.ok(signal[2][2] > signal[2][3]); // first bounce is on the left
  console.log("Web Audio", signal);

  // Observe the oscillators the actual transport starts on each step.
  await page.evaluate(() => {
    window.starts = [];
    const original = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.starts.push(this.frequency.value);
      return original.apply(this, args);
    };
  });
  const starts = () => page.evaluate(() => window.starts.splice(0));
  const seek = n => page.locator("#romb-frame-slider").evaluate((el, n) => {
    el.value = n;
    el.dispatchEvent(new Event("input"));
  }, n);
  await click("#split-waves");
  await click("#open-mixer");
  assert.equal(await pressed("#sound"), "false");
  for (const name of labels) {
    await click("#mix-" + name + " .mix-test");
    await page.waitForFunction(() => window.starts.length > 0);
    assert.ok((await starts()).length);
  }
  assert.equal(await pressed("#sound"), "false");
  assert.equal(await page.locator("#romb-frame-slider").inputValue(), "0");
  await click("#mix-all");
  await click("#mix-bounces .mix-solo");
  await seek(65);
  assert.equal((await starts()).length, 0);
  await seek(66);
  assert.equal((await starts()).length, 2);
  assert.equal(await page.locator("#mix-bounces .mix-count").innerText(), "1");
  await click("#mix-meetings .mix-solo");
  await seek(65);
  assert.equal((await starts()).length, 4);
  await click("#mix-waves .mix-solo");
  await seek(1);
  assert.equal((await starts()).length, 3);
  await click("#mix-waves .mix-solo");
  await seek(66);
  assert.ok((await starts()).length > 4);
  await click("#mix-meetings .mix-toggle");
  assert.equal(await pressed("#mix-meetings .mix-toggle"), "false");
  await page.locator("#mix-bounces input").fill("32");
  await click("#mix-play");
  await page.waitForFunction(() => +document.getElementById("romb-frame-slider").value > 66);
  await click("#mix-play");
  await click("#mix-power");
  await starts();
  await seek(65);
  assert.equal((await starts()).length, 0);
  await page.keyboard.press("Escape");
  await page.reload({ timeout: 30000 });
  await page.setViewportSize({ width: 360, height: 780 });
  await click("#collapse");
  await click("#open-mixer");
  assert.equal(await pressed("#sound"), "false");
  assert.equal(await pressed("#mix-meetings .mix-toggle"), "false");
  assert.equal(await page.locator("#mix-bounces input").inputValue(), "32");
  assert.ok(await page.locator("#mixer").evaluate(el => el.scrollWidth <= el.clientWidth));
  await click("#mix-reset");
  for (const name of labels) {
    assert.equal(await pressed("#mix-" + name + " .mix-toggle"), String(name === "waves"));
  }
  assert.equal(await page.locator("#mix-waves input").inputValue(), "100");
  await click("#mixer form button");
};
