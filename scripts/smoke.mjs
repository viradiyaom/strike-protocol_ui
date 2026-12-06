import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.env.OUT_DIR || join(tmpdir(), 'strike-shots'); // never write screenshots into the repo
mkdirSync(OUT, { recursive: true });

const errors = [];
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

// 1. main menu
const title = await page.textContent('.brand-title');
console.log('menu title:', title);
await page.screenshot({ path: `${OUT}/1-menu.png` });

// 2. mode select
await page.click('text=PLAY');
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/2-modes.png` });

// 3. start 5v5 match -> buy phase (canvas + buy menu)
await page.click('.mode-card >> nth=0');
await page.waitForTimeout(2500);
const canvasVisible = await page.isVisible('canvas.game-canvas');
const buyVisible = await page.isVisible('.buy-panel');
console.log('canvas:', canvasVisible, 'buyMenu:', buyVisible);
await page.screenshot({ path: `${OUT}/3-buy-phase.png` });

// 4. verify economy gating: AK ($2700) must be locked with $800 start money
const akLocked = await page.getAttribute('.buy-card >> nth=2', 'class');
console.log('AK locked at $800:', akLocked?.includes('locked'));

// 5. close buy menu, let round go live, play a bit
await page.click('.panel-foot button', { timeout: 5000 });
await page.waitForTimeout(13000); // freeze time ends -> live, bots move/fight
await page.screenshot({ path: `${OUT}/4-live.png` });

const hud = await page.textContent('.topbar').catch(() => 'HUD MISSING');
console.log('hud topbar:', hud?.replace(/\s+/g, ' '));
const hp = await page.textContent('.hp-num').catch(() => '?');
const ammo = await page.textContent('.ammo').catch(() => '?');
console.log('hp:', hp, 'ammo:', ammo);

// FPS probe
const fps = await page.evaluate(
  () =>
    new Promise((res) => {
      let frames = 0;
      const start = performance.now();
      const loop = () => {
        frames++;
        if (performance.now() - start < 2000) requestAnimationFrame(loop);
        else res(Math.round((frames / (performance.now() - start)) * 1000));
      };
      requestAnimationFrame(loop);
    }),
);
console.log('fps:', fps);

await page.waitForTimeout(8000);
await page.screenshot({ path: `${OUT}/5-later.png` });

console.log('errors:', errors.length === 0 ? 'NONE' : errors.slice(0, 10));
await browser.close();
process.exit(errors.length > 0 ? 1 : 0);
