const { chromium } = require("playwright-core");
const assert = require("node:assert/strict"),
  path = require("node:path");
async function checkScale(page, dpr) {
  await page.locator("#centered").click();
  await page.locator("#romb-bit-digits").click();
  const check = async (pairs, hidden, turn = 0) =>
    page.evaluate(
      ({ pairs, hidden, turn }) => {
        const canvas = document.getElementById("romb-field"),
          { width: w, height: h } = canvas;
        const ctx = canvas.getContext("2d");
        const s = Number(document.getElementById("romb-zoom-readout").textContent.split("/")[0]);
        if (
          Math.abs(w - canvas.clientWidth * devicePixelRatio) > 1 ||
          Math.abs(h - canvas.clientHeight * devicePixelRatio) > 1
        )
          throw Error("incorrect backing size");
        if (!(s >= 2 && s % 2 === 0)) throw Error("non-integer centered pitch " + s);
        const left = Math.round((w - 64 * s) / 2),
          top = Math.round((h - 64 * s) / 2);
        const data = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
        let covered = 0;
        for (let row = 0; row < 64; row++)
          for (let x = 0; x <= row; x++) {
            const xx = ((63 - row) * s) / 2 + x * s,
              yy = row * s,
              max = 63 * s;
            const X = left + [xx, max - yy, max - xx, yy][turn],
              Y = top + [yy, xx, max - yy, max - xx][turn];
            const bit = Number((x & row) === x);
            for (let y = Y; y < Y + s; y++)
              for (let col = X; col < X + s; col++) {
                const b = bit ^ Number(pairs && col - X >= s / 2);
                const want = b ? 0xffecf2e1 : hidden ? 0 : 0xff7e6221;
                if (data[y * w + col] !== want)
                  throw Error(
                    JSON.stringify({
                      s,
                      row,
                      x,
                      col,
                      y,
                      turn,
                      pairs,
                      hidden,
                      actual: data[y * w + col]?.toString(16),
                      want: want.toString(16),
                    }),
                  );
                if (want) covered++;
              }
          }
        const count = data.reduce((n, v) => n + Number(!!v), 0);
        if (count !== covered) throw Error("extra pixels " + (count - covered));
        return s;
      },
      { pairs, hidden, turn },
    );
  const pitch = await check(true, false);
  await page.locator("#blend").click();
  await check(true, true);
  await page.locator("#blend").click();
  for (let turn = 1; turn <= 4; turn++) {
    await page.locator("#romb-turn-field").click();
    await check(true, false, turn % 4);
  }
  await page.locator("#romb-exact").click();
  await check(true, false);
  await page.locator("#pairs").click();
  await check(false, false);
  await page.locator("#pairs").click();
  await page.locator("#romb-zoom-in").click();
  await check(true, false);
  await page.locator("#romb-zoom-in").click();
  await check(true, false);
  await page.locator("#romb-zoom-out").click();
  await check(true, false);
  await page.locator("#fit").click();
  await page.locator("#romb-field").hover();
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(90);
  const smaller = await check(true, false);
  if (smaller >= pitch) throw Error("wheel did not shrink");
  console.log({ dpr, pitch, smaller });
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const dest =
      process.env.SALUT_URL ||
      require("node:url").pathToFileURL(path.resolve("issledovanie/salut/index.html")).href;
    for (const dpr of [1, 1.1, 1.25, 1.5, 1.75, 2]) {
      const test = await browser.newPage({
        viewport: { width: 1281, height: 883 },
        deviceScaleFactor: dpr,
        reducedMotion: "reduce",
      });
      test.setDefaultTimeout(4500);
      await test.goto(dest, { timeout: 25000 });
      await test.waitForTimeout(150);
      try {
        await checkScale(test, dpr);
      } finally {
        await test.close();
      }
    }
    for (const suite of ["shapes", "share", "sound", "waves", "transport", "view", "field"]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
      let errors = [];
      page.on("pageerror", (e) => {
        console.log(e.stack);
        errors.push(e.message);
      });
      page.on("console", (m) => {
        if (m.type() === "error") console.log(m.text());
      });
      page.setDefaultTimeout(4000);
      const screenshot = (name) =>
        process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + ".png") });
      const click = async (id) => page.locator(id).first().click();
      await page.goto(dest, { timeout: 30000 });
      await page.waitForTimeout(240);
      if (suite === "share") {
        const open = async url => {
          await page.goto(url, { timeout: 30000 });
          await page.waitForFunction(() => +document.getElementById("romb-frame-slider").value > 1);
          assert.equal(await page.locator("#romb-play").getAttribute("aria-pressed"), "true");
          assert.equal(await page.locator("#every-step").getAttribute("aria-pressed"), "true");
        };
        const stored = () => page.evaluate(() => localStorage.getItem("zerk.salut.4"));
        await click("#duet");
        const old = await stored();
        const url = new URL(dest);
        url.search = "?play=1&everyStep=1";
        await open(url.href);
        assert.equal(await page.locator("#duet").getAttribute("aria-pressed"), "false");
        assert.equal(await stored(), old);
        await click("#split-waves");
        await click("#blend");
        await click("#romb-zoom-in");
        const pitch = await page.locator("#romb-zoom-readout").textContent();
        await page.locator("#romb-bit-one").evaluate(el => {
          el.value = "#ff8899";
          el.dispatchEvent(new Event("input"));
        });
        await page.locator("#romb-speed").fill("56");
        await click("#open-mixer");
        await click("#mix-all");
        await page.locator("#mix-bounces input").fill("42");
        await page.keyboard.press("Escape");
        // Test the clipboard path without writing to the machine clipboard.
        await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
          configurable: true, value: { writeText: async value => { window.copied = value; } },
        }));
        await click("#share-play");
        const shared = await page.evaluate(() => window.copied);
        assert.equal(new URL(shared).searchParams.get("collision"), "split");
        await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
        await click("#share-play");
        assert.equal(await page.locator("#play-url").inputValue(), shared);
        assert.equal(await page.locator("#play-open").getAttribute("href"), shared);
        await page.keyboard.press("Escape");
        await open(shared);
        assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "false");
        assert.equal(await page.locator("#blend").getAttribute("aria-pressed"), "true");
        assert.equal(await page.locator("#split-waves").getAttribute("aria-pressed"), "true");
        assert.equal(await page.locator("#romb-bit-one").inputValue(), "#ff8899");
        assert.equal(await page.locator("#romb-speed").inputValue(), "56");
        assert.equal(await page.locator("#romb-zoom-readout").textContent(), pitch);
        await click("#open-mixer");
        assert.equal(await page.locator("#mix-bounces input").inputValue(), "42");
        assert.equal(await page.locator("#mix-meetings .mix-toggle").getAttribute("aria-pressed"), "true");
        assert.equal(await stored(), old);
        assert.deepEqual(errors, []);
      } else if (suite === "shapes") {
        const height = page.locator("#height-rows");
        await click("#rhomb");
        for (const n of [8, 16, 32, 64, 128]) {
          await height.selectOption(String(n));
          const size = 2*n - 1;
          assert.match(await page.locator("#position").textContent(), new RegExp(size+" × "+size+"  ·  Ромб"));
          const valid = await page.evaluate(n => {
            const state = {lattice:true, rhomb:true};
            if (SalutField.lastFrame(state) !== 2*n-2) return false;
            for (const at of [0, 1, n, n+1, 2*n-2]) {
              const {W,H,val} = SalutField.display(at, state);
              for (let row=0; row<n; row++) for (let x=0; x<W; x++)
                if (val[row*W+x] !== val[(H-row-1)*W+x]) return false;
              if (at === 1 && val.filter(b=>b===1).length !== n) return false;
            }
            return true;
          }, n);
          assert.ok(valid, "mirrored rows and single base at " + n);
          await height.blur();
          await page.keyboard.press("End");
          assert.equal(await page.locator("#romb-frame-slider").inputValue(),String(n));
        }
        await height.selectOption("32");
        await click("#every-step");
        await click("#split-waves");
        await page.reload();
        assert.equal(await height.inputValue(),"32");
        assert.equal(await page.locator("#rhomb").getAttribute("aria-pressed"),"true");
        await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{
          configurable:true, value:{writeText:async value=>{window.copied=value;}},
        }));
        await click("#share-play");
        const shared = await page.evaluate(()=>window.copied);
        assert.equal(new URL(shared).searchParams.get("height"), "32");
        assert.equal(new URL(shared).searchParams.get("rhomb"), "1");
        await page.goto(shared);
        await page.waitForFunction(()=>+document.getElementById("romb-frame-slider").value>=2);
        assert.match(await page.locator("#position").textContent(), /63 × 63.*↑/);
        await click("#rhomb");
        assert.match(await page.locator("#position").textContent(), /63 × 32/);
        assert.deepEqual(errors, []);
      } else if (suite === "sound") {
        await require("./sound.cjs")(page);
        assert.deepEqual(errors, []);
      } else if (suite === "waves") {
        const slider = page.locator("#romb-frame-slider");
        const go = (n) =>
          slider.evaluate((input, at) => {
            input.value = at;
            input.dispatchEvent(new Event("input"));
          }, n);
        const checkPosition = async (pattern) =>
          assert.match(await page.locator("#position").textContent(), pattern);
        const bits = () => page.locator("#romb-field").evaluate((canvas) => canvas.toDataURL());
        const tipAlpha = () => page.locator("#romb-field").evaluate((canvas) => {
          const pitch = parseInt(document.getElementById("romb-zoom-readout").textContent);
          const y = Math.round((canvas.height - 64 * pitch) / 2) + Math.floor(pitch / 2);
          return canvas.getContext("2d").getImageData(Math.floor(canvas.width / 2), y, 1, 1).data[3];
        });
        assert.equal(await tipAlpha(), 255);
        await go(64);
        assert.equal(await tipAlpha(), 0);
        await click("#duet");
        await go(127);
        assert.equal(await tipAlpha(), 0);
        await click("#duet");
        await go(0);
        assert.equal(await tipAlpha(), 255);
        await click("#every-step");
        await go(2);
        await checkPosition(/↑ 2.+↓ 0/);
        await go(64);
        await checkPosition(/↑ 64.+↓ 0/);
        assert.equal(await tipAlpha(), 0);
        await go(65);
        await checkPosition(/↑ 64.+↓ 1/);
        await click("#split-waves");
        assert.equal(await page.locator("#launch-settings").isVisible(), false);
        await go(126);
        await click("#romb-play");
        await page.waitForFunction(() => +document.getElementById("romb-frame-slider").value > 126);
        await click("#romb-play");
        await go(126);
        await checkPosition(/↑ 64.+↓ 62.+Встреч [1-9]/);
        await click("#romb-statistics-toggle");
        assert.match(await page.locator("#numbers").textContent(), /Запусков\s+126\s+Волн\s+126/);
        await click("#romb-statistics button");
        await click("#open-mixer");
        assert.equal(await page.locator("#mix-waves .mix-count").innerText(), "126");
        await click("#mixer form button");
        await go(256);
        await page.keyboard.press("ArrowRight");
        assert.equal(await slider.inputValue(), "257");
        await page.reload({timeout: 30000});
        assert.equal(await page.locator("#every-step").getAttribute("aria-pressed"), "true");
        await go(2);
        await checkPosition(/↑ 2.+Встреч [1-9]/);
        await click("#every-step");
        assert.equal(await page.locator("#launch-settings").isVisible(), true);
        await checkPosition(/Волн 1.+Встреч 0/);
        await click("#split-waves");
        await click("#origin");
        await click("#cancel-waves");
        await go(65);
        await checkPosition(/Волн 2.+Встреч 2.+65 \/ ∞/);
        const cancelled = await bits();
        await click("#split-waves");
        assert.ok(cancelled !== (await bits()));
        await go(125);
        await checkPosition(/Волн 5/);
        const first = await bits();
        await screenshot("waves");
        await go(256);
        await page.keyboard.press("ArrowRight");
        assert.equal(await slider.inputValue(), "257");
        await go(510);
        await go(125);
        assert.ok(first === (await bits()), "rewound frame");
        await click("#romb-vertex-meeting");
        await click("#romb-statistics-toggle");
        assert.match(await page.locator("#numbers").textContent(), /Запусков\s+5/);
        await click("#romb-statistics button");
        const interval = page.locator("#launch-interval");
        await interval.fill("8");
        await interval.press("Enter");
        await checkPosition(/Волн 9/);
        await page.reload({ timeout: 30000 });
        assert.equal(await interval.inputValue(), "8");
        assert.equal(await page.locator("#split-waves").getAttribute("aria-pressed"), "true");
        await go(125);
        await checkPosition(/Волн 9/);
        await click("#romb-void-levels");
        await click("#romb-void-levels");
        await click("#centered");
        await click("#blend");
        await go(96);
        await checkPosition(/Встреч [1-9]/);
        await click("#romb-reset");
        await page.setViewportSize({ width: 390, height: 844 });
        await click("#collapse");
        await click("#cancel-waves");
        await click("#collapse");
        await go(125);
        await checkPosition(/Волн 9/);
        await click("#collapse");
        await click("#cancel-waves");
        assert.equal(await slider.getAttribute("max"), "126");
      } else if (suite === "transport") {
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
          let count = 0;
          for (const mode of ["lattice", "dense", "centered"]) {
            for (const duet of [false, true]) {
              const lattice = mode === "lattice",
                centered = mode === "centered";
              const state = { lattice, centered, duet };
              const full = SalutField.frame(0, state);
              const { W, H } = full;
              const last = duet ? 189 : 126;
              check(SalutField.lastFrame(state) === last, "duration");
              check(SalutField.wrap(last + 1, state) === (duet ? 64 : 1), "repeat after intro");
              check(H === 64 && W === (lattice ? 127 : 64), "dimensions");
              check(full.val.filter((b) => b === 1).length === 729, "full ones");
              check(full.val.filter((b) => b === 0).length === 1351, "full zeros");
              for (let n = 0; n <= last; n++) {
                count++;
                const f = SalutField.frame(n, state);
                if (!n) continue;
                const paired = duet && n >= 64;
                const first = n <= 64 ? 64 - n : n <= 127 ? n - 64 : 190 - n;
                const rows = paired ? [first, 63 - first] : [first];
                check(f.at === n && String(f.rows) === String(rows), "wrong launch or return " + n);
                if (duet && !paired) {
                  const solo = SalutField.frame(n, { ...state, duet: false });
                  check(
                    f.val.every((v, i) => v === solo.val[i]),
                    "second wave launched early",
                  );
                }
                const wave = n >= 127 ? 1 : 0;
                const cx = n < 64 || lattice ? -1 : centered || !paired || wave ? 31 : 32;
                if (lattice) check(!f.center, "unexpected lattice centre " + n);
                if (cx >= 0) {
                  const cy = n < 127 ? n - 64 : n - 127;
                  const i = cy * W + cx;
                  check(
                    f.val[i] === 1 && f.center.index === i && f.center.wave === wave,
                    "apex lost " + mode + n,
                  );
                }
                const totals = rows.map(() => 0);
                for (let x = 0; x < W; x++) {
                  let ones = 0,
                    expected = -1;
                  const start = rows[paired ? x % 2 : 0];
                  for (let y = 0; y < H; y++) {
                    const i = y * W + x,
                      b = f.val[i];
                    check(b === -1 || b === 0 || b === 1, "invalid bit");
                    if (centered) {
                      const k = x - ((63 - y) >> 1);
                      const outside = k < 0 || k > y || y < Math.min(...rows);
                      const active = rows.indexOf(y);
                      const bit = outside
                        ? -1
                        : Number(active >= 0 && ((k & y) === k || (x === cx && active === wave)));
                      if (b !== bit) throw Error("centred frame " + n + " at " + x + "," + y);
                      if (b === 1) {
                        totals[active]++;
                        if (paired) check(f.waveOf[i] === active, "wave colour");
                        if (!paired && y < 63) {
                          const child = (y + 1) * W + ((62 - y) >> 1) + k;
                          check(f.val[child] === 0 && f.val[child + 1] === 0, "both children");
                        }
                      }
                    } else {
                      if (b === 1) {
                        ones++;
                        if (lattice && y === start) totals[paired ? x % 2 : 0]++;
                      }
                      if (lattice && y === 0) {
                        check(b === -1, "lattice tip must stay empty at frame " + n);
                        continue;
                      }
                      if (x === cx) continue;
                      if (y < start) check(b === -1, "ahead of wave");
                      if (lattice || !paired) {
                        if (y >= start && full.val[i] === 1 && expected < 0) expected = y;
                        check((b === 1) === (y === expected), "waiting or transfer");
                        if (y >= start) check(full.val[i] < 0 === b < 0, "gap");
                      }
                    }
                  }
                  if (!centered) check(lattice ? ones <= 1 : ones === 1, "column " + x + " frame " + n);
                }
                if (centered || lattice)
                  check(
                    totals.every((v, k) => f.hits[k] === v),
                    "row hits",
                  );
              }
            }
          }
          check(count === 951, "frame coverage");
        });
        console.log("OK: 951 frames");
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
            const lines = vertical ? width : height,
              span = vertical ? height : width;
            const centers = new Set();
            for (let i = 0; i < lines; i++) {
              const drawn = (j) => rgba[4 * (vertical ? j * width + i : i * width + j) + 3];
              let a = 0,
                b = span - 1;
              while (a < span && !drawn(a)) a++;
              if (a === span) continue;
              while (!drawn(b)) b--;
              centers.add((a + b + 1) / 2);
            }
            return centers.size;
          }, vertical);
        await click("#centered");
        assert.equal(await midpoints(false), 1);
        await click("#pairs"); // Also verify the original single-bit rendering below.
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
        // Inspect the rendered axis, including lines where its neighbours
        // are zeros, and the two handovers between successive waves.
        await page.evaluate(() => {
          const slider = document.getElementById("romb-frame-slider");
          const c = document.getElementById("romb-field");
          const ctx = c.getContext("2d");
          const seek = (n) => {
            slider.value = n;
            slider.dispatchEvent(new Event("input"));
          };
          for (let n = 64; n <= 189; n++) {
            seek(n);
            const y = (n - 64) % 63;
            const data = ctx.getImageData(c.width / 2 - 3, c.height / 2 - 320 + y * 10 + 1, 1, 1).data;
            const wanted = n < 127 ? [225, 242, 236, 255] : [255, 172, 98, 255];
            if (!wanted.every((v, k) => data[k] === v)) throw Error("axis colour at " + n);
          }
        });
        await page.keyboard.press("ArrowRight");
        assert.equal(await page.locator("#romb-frame-slider").inputValue(), "64");
        await click("#origin");
        await page.keyboard.press("ArrowRight");
        await visibleOnes(64);
        assert.match(await page.locator("#position").textContent(), /↑ 64  ·  1 \/ 189/);
        await page.keyboard.press("ArrowRight");
        await visibleOnes(32);
        await page.keyboard.press("End");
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
        assert.match(await page.locator("#position").textContent(), /64 × 64.+↑[^↓]+$/);
        await page.keyboard.press("End");
        assert.match(await page.locator("#position").textContent(), /↓ 1.+↑ 64/);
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
