const { chromium } = require("playwright-core");
const assert = require("node:assert/strict"),
  path = require("node:path");
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const suite of ["transport", "view", "field"]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
      let errors = [];
      page.on("pageerror", (e) => {
        console.log(e.stack);
        errors.push(e.message);
      });
      page.on("console", (m) => {
        if (m.type() === "error") console.log(m.text());
      });
      const dest =
        process.env.SALUT_URL ||
        require("node:url").pathToFileURL(path.resolve("issledovanie/salut/index.html")).href;
      page.setDefaultTimeout(4000);
      const screenshot = (name) =>
        process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + ".png") });
      const click = async (id) => page.locator(id).first().click();
      await page.goto(dest, { timeout: 30000 });
      await page.waitForTimeout(240);
      if (suite === "transport") {
        const at = () => page.locator("#romb-frame-slider").evaluate((e) => +e.value);
        const frame = async (n) => {
          assert.equal(await at(), n);
        };

        await frame(0);
        await click("#romb-play");
        await page.waitForTimeout(440);
        await click("#romb-play");
        assert.ok((await at()) > 1);
        await click("#romb-reset");
        await frame(0);
        await click("#romb-step-plus");
        await click(".romb-brand-label[data-direction=forward]");
        await frame(2);
        await click("[data-romb-field-action=forward]");
        await frame(4);
        await click("[data-romb-field-action=back]");
        await frame(2);
        await click(".romb-wave-row-steps [data-direction=forward]");
        await frame(4);
        await click(".romb-brand-label[data-direction=back]");
        await frame(2);
        await click("#romb-adjacent-manual");
        await frame(4);
        await click("#romb-adjacent-manual");
        await frame(2);
        await page.locator("#romb-adjacent-manual").hover();
        await click("#romb-adjacent-loop");
        await page.waitForTimeout(300);
        assert.ok([2, 3].includes(await at()));
        await click("#romb-play");
        await click("#romb-step-minus");
        const bb = await page.locator("#romb-brand-target-frame").boundingBox();
        await page.mouse.move(bb.x + bb.width / 2, bb.y + 5);
        await page.mouse.down();
        await page.mouse.move(bb.x + bb.width / 2 + 145, bb.y + 5, { steps: 10 });
        await page.mouse.up();
        console.log("scrub", await at());
        assert.ok((await at()) > 40);
        await click(".romb-strobe-manual");
        await click("#romb-strobe-paint");
        await click("#romb-strobe-bits");
        await click(".romb-strobe-auto");
        await click("#romb-reset");
        await frame(0);
        await click("#romb-field-unfold-picker summary");
        await screenshot("unfold");
        await click('[data-field-unfold="up"]');
        await click('[data-field-unfold="xor"]');
        await click("#romb-column-picker summary");
        await click("[data-romb-column-parity=even]");
        await click("[data-romb-column-action=pack]");
        await screenshot("columns");
        assert.deepEqual(errors, []);
        const b = await page.locator("#romb-speed").boundingBox();
        await page.mouse.click(b.x + b.width - 10, b.y + 17);
        assert.equal(await page.locator("#romb-speed").inputValue(), "116");
        await page.mouse.move(b.x + b.width - 14, b.y + 16);
        await page.mouse.down();
        await page.mouse.move(b.x + b.width + 16, b.y + 16, { steps: 5 });
        await page.mouse.up();
        assert.equal(await page.locator("#romb-speed").inputValue(), "117");
        await page.keyboard.press("Home");
        await frame(0);
        await page.keyboard.press("End");
        await frame(64);
      } else if (suite === "view") {
        const fail = [];
        const go = async (sel) => {
          try {
            await page.locator(sel).first().click({ timeout: 2000 });
          } catch (e) {
            fail.push([sel, e.message.slice(-235)]);
          }
        };
        for (const selector of [
          "#duet",
          "#lattice",
          "#blend",
          "#blend",
          "#origin",
          "#fit",
          "#sound",
          "#sound",
          "#about",
          "#help button",
          "#romb-void-levels",
          "#romb-void-levels",
          '[data-romb-hide-checker="0"]',
          '[data-romb-hide-checker="0"]',
          '[data-romb-hide-checker="1"]',
          '[data-romb-hide-checker="1"]',
          "#romb-field-axis-a",
          "#romb-turn-field",
          "#romb-vertex-flash",
          "#romb-vertex-meeting",
          "#romb-vertex-outline",
          "#romb-bit-palette-swap",
          "[data-romb-background=white]",
          "[data-romb-background=black]",
          "[data-romb-background=default]",
          "#romb-row-swap",
          "#romb-pack-rows",
          "[data-row-fill=down]",
          "#romb-row-previous",
          "#romb-row-pin",
          "#romb-row-pin",
          "#romb-board-swap",
          "#romb-board-previous",
          "#romb-trim-columns",
        ])
          await go(selector);
        await go("#romb-field-unfold-picker summary");
        for (const b of await page.locator("[data-field-unfold]").all())
          await go('[data-field-unfold="' + (await b.getAttribute("data-field-unfold")) + '"]');
        await go("#romb-field-unfold-picker summary");
        await go("#romb-column-picker summary");
        for (const a of ["data-romb-column-parity", "data-romb-column-action"])
          for (const b of await page.locator("[" + a + "]").all())
            await go("[" + a + '="' + (await b.getAttribute(a)) + '"]');
        await go("#romb-column-picker summary");
        await go("#romb-settings-reset");
        await page.waitForTimeout(180);
        for (const id of [
          "corner-phases",
          "corner-tips-down",
          "phase-grid",
          "phase-cycle",
          "phase-rhombs",
          "copy-rhombs",
          "phase-blend-xor",
          "phase-blend-xnor",
          "phase-blend-xnor",
          "zoom-in",
          "zoom-out",
          "exact",
          "reduced-zoom",
          "reduced-zoom",
          "plain-zoom",
          "fixed-exact-zoom",
          "fixed-exact-zoom",
          "overview-toggle",
          "loupe",
          "loupe",
          "bit-digits",
          "bit-centers",
          "bit-grid",
          "statistics-toggle",
        ])
          await go("#romb-" + id);
        await go("#romb-statistics button");
        await go("#romb-zen");
        await go("#romb-zen");
        await go("#fit");
        await screenshot("test2");
        console.log({ fail, errors });
        assert.deepEqual(fail, []);
        assert.deepEqual(errors, []);
      } else {
        await page.evaluate(() => {
          function check(value, label) {
            if (!value) throw Error(label);
          }
          for (const lattice of [true, false])
            for (const duet of [true, false]) {
              const state = { lattice, duet };
              const full = SalutField.frame(0, state);
              const { W, H } = full;
              check(H === 64 && W === (lattice ? 127 : 64), "dimensions");
              check(full.val.filter((b) => b === 1).length === 729, "full ones");
              check(full.val.filter((b) => b === 0).length === 1351, "full zeros");
              for (let n = 1; n <= 126; n++) {
                const f = SalutField.frame(n, state);
                const row = Math.abs(64 - n);
                check(f.rows[0] === row && (!duet || f.rows[1] === 63 - row), "wave position");
                for (let x = 0; x < W; x++) {
                  let count = 0,
                    expected = -1;
                  const start = f.rows[duet ? x % 2 : 0];
                  for (let y = 0; y < H; y++) {
                    const i = y * W + x,
                      b = f.val[i];
                    check(b === -1 || b === 0 || b === 1, "invalid bit");
                    if (y < start) check(b === -1, "ahead of wave");
                    if (b === 1) count++;
                    if (lattice || !duet) {
                      if (y >= start && full.val[i] === 1 && expected < 0) expected = y;
                      check((b === 1) === (y === expected), "waiting or transfer");
                      if (y >= start) check(full.val[i] < 0 === b < 0, "gap");
                    }
                  }
                  check(lattice ? count <= 1 : count === 1, "column " + x + " frame " + n);
                }
                if (n > 64) {
                  const back = SalutField.frame(128 - n, state);
                  check(
                    f.val.every((v, i) => v === back.val[i]),
                    "reverse",
                  );
                }
              }
            }
          // Independent Pascal parity check for every centred frame. The
          // two lower neighbours of an upper bit k are k and k+1. Pascal
          // XOR ensures every previous 1 has exactly one lit parent.
          for (const duet of [false, true]) {
            const state = { lattice: false, centered: true, duet };
            for (let n = 0; n <= 126; n++) {
              const f = SalutField.frame(n, state);
              const row = Math.abs(64 - n);
              const waves = duet ? [row, 63 - row] : [row];
              const totals = waves.map(() => 0);
              for (let y = 0; y < 64; y++) {
                const first = (63 - y) >> 1;
                const wave = waves.indexOf(y);
                for (let x = 0; x < 64; x++) {
                  const i = y * 64 + x, k = x - first;
                  const outside = k < 0 || k > y || (n > 0 && y < Math.min(...waves));
                  const expected = outside ? -1 : Number((!n || wave >= 0) && (k & y) === k);
                  if (f.val[i] !== expected) throw Error("centred frame " + n + " at " + x + "," + y);
                  if (n && expected === 1) {
                    totals[wave]++;
                    if (duet) check(f.waveOf[i] === wave, "wave colour");
                    if (!duet && y < 63) {
                      const child = (y + 1) * 64 + ((62 - y) >> 1) + k;
                      check(f.val[child] === 0 && f.val[child + 1] === 0, "both children");
                    }
                  }
                }
              }
              if (n) check(totals.every((count, k) => f.hits[k] === count), "row hits");
              if (n > 64) {
                const back = SalutField.frame(128 - n, state);
                check(f.val.every((v, i) => v === back.val[i]), "centred reverse");
              }
            }
          }
        });
        console.log("OK: 762 frames");
        const read = () =>
          page.evaluate(() => {
            const canvas = document.getElementById("romb-field");
            const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
            return new Uint32Array(data.buffer).reduce((n, v) => n + Number(!!v), 0);
          });
        // At this viewport a compact cell is ten pixels wide. Every row
        // should have the same midpoint, even after rotating the view.
        const midpoints = (vertical) =>
          page.locator("#romb-field").evaluate((canvas, vertical) => {
            const { width, height } = canvas;
            const rgba = canvas.getContext("2d").getImageData(0, 0, width, height).data;
            const lines = vertical ? width : height, span = vertical ? height : width;
            const centers = new Set();
            for (let i = 0; i < lines; i++) {
              const drawn = (j) => rgba[4 * (vertical ? j * width + i : i * width + j) + 3];
              let a = 0, b = span - 1;
              while (a < span && !drawn(a)) a++;
              if (a === span) continue;
              while (!drawn(b)) b--;
              centers.add((a + b + 1) / 2);
            }
            return centers.size;
          }, vertical);
        await click("#centered");
        assert.equal(await midpoints(false), 1);
        await click("#centered");
        assert.equal(await page.locator("#lattice").getAttribute("aria-pressed"), "true");
        await click("#lattice");
        assert.equal(await midpoints(false), 2);
        await click("#centered");
        for (let turn = 0; turn < 4; turn++) {
          assert.equal(await midpoints(Boolean(turn % 2)), 1);
          await click("#romb-turn-field");
        }
        await click("#blend");
        assert.equal(await midpoints(false), 1);
        const visibleOnes = async (count) => {
          // Zeros are transparent. Count opaque pixels on the real canvas.
          assert.equal(await read(), count * 100);
        };
        await page.keyboard.press("ArrowRight");
        await visibleOnes(64);
        await page.keyboard.press("ArrowRight");
        await visibleOnes(32);
        await page.keyboard.press("ArrowLeft");
        await visibleOnes(64);
        await page.keyboard.press("End");
        await visibleOnes(1);
        await page.keyboard.press("ArrowRight");
        await visibleOnes(2);
        await click("#duet");
        await visibleOnes(34);
        await page.keyboard.press("ArrowLeft");
        await visibleOnes(65);
        await click("#duet");
        await click("#origin");
        await click("#blend");
        await click("#duet");
        await page.keyboard.press("End");
        assert.equal(await midpoints(false), 1);
        await click("#centered");
        assert.equal(await page.locator("#romb-frame-slider").inputValue(), "64");
        await click("#duet");
        await click("#origin");
        await click("#lattice");
        const pixels = await read();
        assert.ok(pixels > 0);
        for (const mode of [
          "phase-grid",
          "phase-rhombs",
          "phase-blend-xor",
          "phase-blend-xnor",
          "phase-cycle",
        ]) {
          await click("#romb-" + mode);
          const shown = await read();
          assert.ok(shown > 0);
          await click("#blend");
          assert.ok((await read()) < shown);
          await click("#blend");
          await click("#romb-" + mode);
        }
        await click("#blend");
        assert.equal((await read()) * 2080, pixels * 729);
        await page.locator("#romb-bit-zero").evaluate((el) => {
          el.value = "#f05020";
          el.dispatchEvent(new Event("input"));
        });
        assert.equal(await read(), pixels);
        await click("#romb-reduced-zoom");
        assert.ok((await read()) > 0);
        await click("#romb-reduced-zoom");
        await click("#romb-void-levels");
        assert.ok((await read()) > pixels);
        await click("#romb-void-levels");
        await click("#expand");
        await page.waitForFunction(() => !!document.fullscreenElement);
        await click("#expand");
        await page.waitForFunction(() => !document.fullscreenElement);
        await page.setViewportSize({ width: 390, height: 844 });
        await click("#collapse");
        await click("#duet");
        await click("#lattice");
        await click("#collapse");
        await click("#romb-play");
        await page.waitForTimeout(420);
        await click("#romb-play");
        assert.match(await page.locator("#position").textContent(), /64 × 64.+↑.+↓/);
        await screenshot("mobile");
        assert.deepEqual(errors, []);
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log("OK", suite);
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
