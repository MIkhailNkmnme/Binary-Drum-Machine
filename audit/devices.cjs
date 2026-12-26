// node audit/devices.cjs <staged site> <http://127.0.0.1:port/> <output dir> <profile> [path ...]
const fs = require('node:fs'),
  path = require('node:path');
const [root, base, out, key, ...subset] = process.argv.slice(2);
const isolated = process.env.ISOLATED === '1';
const extended = isolated && process.env.EXTENDED === '1';
const profiles = {
  win109: ['chromium', 1366, 768, 'desktop', 109],
  androidOld: ['chromium', 360, 640, 'phone', 109],
  android: ['chromium', 412, 915, 'phone', 158],
  androidTab: ['chromium', 1024, 768, 'tablet', 158],
  iosOld: ['webkit', 375, 667, 'phone', 16],
  ipadOld: ['webkit', 768, 1024, 'tablet', 16],
  ios: ['webkit', 390, 844, 'phone', 26],
  ipad: ['webkit', 1180, 820, 'tablet', 26],
};
if (!Object.hasOwn(profiles, key) || !/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)) {
  throw Error('Use a local server and a profile from ' + Object.keys(profiles).join(', '));
}
const [engine, width, height, form, v] = profiles[key];
const apple = engine === 'webkit',
  mobile = form !== 'desktop';
const driver = apple && v === 16 ? require(process.env.WEBKIT16_DRIVER) : require('playwright-core');
const executablePath = apple
  ? v === 16
    ? process.env.WEBKIT16
    : undefined
  : v === 109
    ? process.env.CHROMIUM109
    : process.env.CHROME;
const tablet = form === 'tablet',
  os = v === 16 ? '16_4' : '26_5';
const userAgent = apple
  ? 'Mozilla/5.0 (' +
    (tablet ? 'iPad; CPU OS ' : 'iPhone; CPU iPhone OS ') +
    os +
    ' like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/' +
    os.replace('_', '.') +
    ' Mobile/15E148 Safari/604.1'
  : 'Mozilla/5.0 (' +
    (mobile ? 'Linux; Android ' + (v === 109 ? '9' : '15') : 'Windows NT 6.1; Win64; x64') +
    ') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' +
    v +
    '.0.0.0 ' +
    (form === 'phone' ? 'Mobile ' : '') +
    'Safari/537.36';
const files = subset.length
  ? subset
  : fs
      .readdirSync(root, { recursive: true })
      .filter((f) => /\.html?$/i.test(f))
      .sort();
fs.mkdirSync(out, { recursive: true });
const dest = path.join(out, key + '.jsonl');
const done = new Set(
  fs.existsSync(dest)
    ? fs
        .readFileSync(dest, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((s) => JSON.parse(s).file)
    : [],
);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function limit(p, ms) {
  let timer;
  try {
    return await Promise.race([
      p,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('timeout')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
const message = (e) =>
  String(e.message || e)
    .split('\n')[0]
    .replaceAll(base, '/')
    .slice(0, 180);
let context, page, active;
async function inspect(browser, file) {
  const row = { file, version: browser.version(), js: [], http: [], external: 0 };
  active = row;
  const scene =
    (file.startsWith('issledovanie/video-scenes/') && !file.endsWith('/index.html')) ||
    file === 'tools/youtube/romb-68-strobe-2026-12-17/scene.html';
  if (scene) row.scene = true;
  try {
    if (!page || page.isClosed()) {
      context = await browser.newContext({
        viewport: { width, height },
        hasTouch: mobile,
        isMobile: mobile,
        deviceScaleFactor: 1,
        userAgent,
        locale: 'ru-RU',
        serviceWorkers: 'block',
        acceptDownloads: false,
      });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => {
        active.external++;
        return route.abort().catch(() => {});
      });
      // Scene links all open the same large player. Check the real URL, fragment
      // and target HTTP status without starting playback on every redirect.
      const scenePath = 'mayatnik/romb-2.html';
      const checkTarget = async (route) => {
        if (!active.scene || !route.request().isNavigationRequest()) return route.fallback().catch(() => {});
        const response = await fetch(base + scenePath);
        await response.body.cancel();
        await route
          .fulfill({ status: response.status, contentType: 'text/html', body: '<body></body>' })
          .catch(() => {});
      };
      await context.route(base + scenePath + '*', checkTarget);
      await context.route('https://1001100.online/' + scenePath + '*', checkTarget);
      await context.addInitScript(() => {
        try {
          localStorage.clear();
          sessionStorage.clear();
        } catch {}
      });
      page = await context.newPage();
      page.on('pageerror', (e) => {
        const msg = message(e);
        if (active.js.length < 5 && !active.js.includes(msg)) active.js.push(msg);
      });
      page.on('response', (r) => {
        if (r.status() >= 400 && active.http.length < 6)
          active.http.push(r.status() + ' ' + r.url().replace(base, '/').slice(0, 165));
      });
      page.on('crash', () => (active.crash = true));
    }
    const url = new URL(
      file
        .split('/')
        .map(encodeURIComponent)
        .join('/')
        .replace(/(^|\/)index\.html$/, '$1'),
      base,
    ).href;
    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: extended ? 150000 : isolated ? 60000 : 20000,
    });
    row.status = response?.status();
    if (scene) {
      const href = fs
        .readFileSync(path.join(root, file), 'utf8')
        .match(/<a (?:id="scene" )?href="([^"]+)"/)[1];
      const target = new URL(href, url);
      if (
        ![base, 'https://1001100.online/'].includes(target.origin + '/') ||
        !target.hash.startsWith('#romb=') ||
        target.pathname !== '/mayatnik/romb-2.html'
      )
        throw Error('Unexpected scene link');
      await page.waitForURL((u) => u.href === target.href, {
        waitUntil: 'domcontentloaded',
        timeout: isolated ? 30000 : 10000,
      });
      row.redirect = target.pathname;
      row.content = true;
      return row;
    }
    if (isolated) {
      if (process.env.RETRY_DOM === '1') {
        // A blocked media request can hold the load event even when the app
        // has rendered. Keep that distinction in the recorded result.
        row.domOnly = true;
        await pause(1500);
      } else await page.waitForLoadState('load', { timeout: 45000 });
      await pause(850);
      await page.waitForLoadState('domcontentloaded', { timeout: extended ? 150000 : 45000 });
    } else await pause(160);
    if (page.url() !== url) row.redirect = page.url().replace(base, '/').split('#')[0].slice(0, 160);
    Object.assign(
      row,
      await limit(
        page.evaluate(() => {
          const d = document.documentElement,
            b = document.body;
          return {
            ready: d.ownerDocument.readyState,
            inner: innerWidth,
            client: d.clientWidth,
            scroll: d.scrollWidth,
            viewport: !!document.querySelector('meta[name=viewport]'),
            content: !!(
              b &&
              (b.innerText.trim() || b.querySelector('canvas,svg,img,video,iframe,input,button'))
            ),
            controls: b?.querySelectorAll('button,input,select').length,
            canvases: b?.querySelectorAll('canvas').length,
          };
        }),
        extended ? 100000 : isolated ? 40000 : 10000,
      ),
    );
    if (isolated && row.scroll > row.client + 2) {
      row.overflow = await limit(
        page.evaluate(() => {
          const width = document.documentElement.clientWidth;
          return [...document.body.querySelectorAll('*')]
            .filter((n) => n.getBoundingClientRect().right > width + 2)
            .slice(0, 5)
            .map(
              (n) =>
                n.tagName.toLowerCase() +
                (n.id ? '#' + n.id : '') +
                (n.classList.length ? '.' + [...n.classList].join('.') : ''),
            );
        }),
        10000,
      );
    }
  } catch (e) {
    row.error = message(e);
  } finally {
    if (context && (isolated || row.error || row.crash || done.size % 32 === 31)) {
      await limit(context.close(), 3000).catch(() => {});
      page = null;
      context = null;
    }
  }
  return row;
}
(async () => {
  let browser;
  try {
    for (const file of files) {
      if (done.has(file)) continue;
      if (!browser?.isConnected())
        browser = await driver[engine].launch({
          executablePath,
          headless: true,
          args: apple ? [] : ['--mute-audio', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
        });
      const row = await inspect(browser, file);
      fs.appendFileSync(dest, JSON.stringify(row) + '\n');
      done.add(file);
      if (done.size % 20 === 0 || row.error) console.log(key, done.size, file, row.error || '');
    }
  } finally {
    await browser?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
