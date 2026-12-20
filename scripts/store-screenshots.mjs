// App Store / Google Play screenshots of the reviewer demo salon (see scripts/seed-demo.js).
// Needs: local stack running (backend + a production build of beauty-flow served at BASE_URL),
// the demo salon seeded, and Playwright with its Chromium installed (not a repo dependency).
// Usage:
//   DEMO_PASSWORD='…' [DEMO_EMAIL=demo@saloneo.app] [BASE_URL=http://localhost:3000] [SALON_SLUG=studio-lumiere] \
//   [DEVICES=iphone-6.9,ipad-13] [LANGS=fr,ar] [PLAYWRIGHT=/path/to/node_modules/playwright] \
//   node scripts/store-screenshots.mjs
// Output: docs/store/screenshots/<device>/<lang>/NN-name.png (gitignored).
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs/store/screenshots');
const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const EMAIL = process.env.DEMO_EMAIL || 'demo@saloneo.app';
const PASSWORD = process.env.DEMO_PASSWORD;
const SLUG = process.env.SALON_SLUG || 'studio-lumiere';
if (!PASSWORD) { console.error('DEMO_PASSWORD is required'); process.exit(1); }

// CSS viewport × scale = the exact pixel size each store asks for
const DEVICES = {
  'iphone-6.9': { width: 440, height: 956, scale: 3 }, // 1320×2868
  'ipad-13': { width: 1032, height: 1376, scale: 2 }, // 2064×2752
  'android-phone': { width: 360, height: 800, scale: 3 }, // 1080×2400
  'android-tablet': { width: 800, height: 1280, scale: 2 }, // 1600×2560
};
const LANGS = ['fr', 'en', 'ar', 'es', 'pt', 'tr'];
const only = (all, env) => (env ? all.filter((x) => env.split(',').includes(x)) : all);

// Scroll just enough to show the element (keeps the page title when it fits), at most up to under the sticky top bar
const scrollUnderNav = (page, locator) =>
  locator.evaluate((el) => {
    const nav = document.querySelector('nav');
    const r = el.getBoundingClientRect();
    const toTop = r.top - (nav ? nav.getBoundingClientRect().height : 0) - 12;
    const toBottom = r.bottom - window.innerHeight + 24;
    if (toBottom > 0) window.scrollBy(0, Math.min(toTop, toBottom));
  });

const SCREENS = [
  ['01-dashboard', async (page) => {
    await page.goto(`${BASE}/dashboard`);
  }],
  ['02-calendar', async (page) => {
    await page.goto(`${BASE}/appointments`);
    const tabs = page.getByRole('tablist').last();
    await tabs.getByRole('tab').nth(1).evaluate((el) => el.click()); // list · calendar · waitlist (DOM click: no hover state)
    await page.waitForTimeout(500);
    if (page.viewportSize().width >= 768) return scrollUnderNav(page, tabs); // week grid fits
    // Phones stack the week: start at today, or the next day that has appointments
    const cells = page.locator('[class*="md:grid-cols-7"] > div');
    const first = await cells.evaluateAll((els) => {
      const today = Math.max(0, els.findIndex((c) => c.className.includes('bg-orange-50')));
      const i = els.findIndex((c, j) => j >= today && c.querySelector('button'));
      return i >= 0 ? i : 0;
    });
    await scrollUnderNav(page, cells.nth(first));
  }],
  ['03-new-appointment', async (page) => {
    await page.goto(`${BASE}/appointments`);
    await page.waitForFunction(() => document.querySelector('header .btn-primary')?.disabled === false); // disabled while loading
    await page.locator('header .btn-primary').first().evaluate((el) => el.click()); // no hover/focus ring
    const form = page.locator('form:has(#clientId)');
    await form.waitFor();
    // A filled form reads better than placeholders: pick a client, service, stylist and a free slot
    await page.selectOption('#clientId', { index: 3 });
    // List order follows the data, so try service × stylist pairs until today has a free slot
    const count = (sel) => page.$eval(sel, (el) => el.options.length);
    let free = [];
    for (let sv = 1; sv < (await count('#serviceId')) && !free.length; sv++) {
      await page.selectOption('#serviceId', { index: sv });
      for (let st = 1; st < (await count('#stylistId')) && !free.length; st++) {
        await page.selectOption('#stylistId', { index: st });
        await page.waitForTimeout(300);
        free = await page.$$eval('#startTime option', (os) => os.filter((o) => /^\d\d:\d\d$/.test(o.textContent.trim())).map((o) => o.value));
      }
    }
    if (!free.length) throw new Error('new-appointment: no free slot today for any service/stylist');
    await page.selectOption('#startTime', free[Math.min(2, free.length - 1)]);
    await page.waitForTimeout(600); // the page smooth-scrolls to the form
    await scrollUnderNav(page, form);
  }],
  ['04-clients', async (page) => {
    await page.goto(`${BASE}/clients`);
  }],
  ['05-booking-page', async (page) => {
    await page.goto(`${BASE}/salon/${SLUG}`);
  }],
];

const browser = await chromium.launch();
let count = 0;
try {
  for (const device of only(Object.keys(DEVICES), process.env.DEVICES)) {
    const { width, height, scale } = DEVICES[device];
    const ctx = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: scale, isMobile: true, hasTouch: true,
      reducedMotion: 'reduce', timezoneId: 'Africa/Algiers',
    });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/auth/login`);
    await page.fill('input[type=email]', EMAIL);
    await page.fill('input[type=password]', PASSWORD);
    await page.click('button[type=submit]');
    await page.waitForURL(/\/dashboard/, { timeout: 20000 });

    for (const lang of only(LANGS, process.env.LANGS)) {
      // Same storage key the in-app language switch writes; a reload applies it (and RTL for ar)
      await page.evaluate((l) => localStorage.setItem('beauty-flow-language', l), lang);
      const dir = join(OUT, device, lang);
      mkdirSync(dir, { recursive: true });
      for (const [name, open] of SCREENS) {
        await open(page);
        await page.waitForLoadState('networkidle').catch(() => {});
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(900);
        const want = lang === 'ar' ? 'rtl' : 'ltr';
        const got = await page.evaluate(() => document.documentElement.dir || 'ltr');
        if (got !== want) throw new Error(`${device}/${lang}/${name}: dir=${got}, expected ${want}`);
        await page.screenshot({ path: join(dir, `${name}.png`) });
        count++;
      }
      console.log(`${device}/${lang} done`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`${count} screenshots in ${OUT}`);
