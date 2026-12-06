// End-to-end test (Playwright) using the ?debug hook (window.__strike = { game, store }).
//   BASE=http://localhost:4175 OUT_DIR=/tmp/e2e node scripts/e2e.mjs
// Serve a build first: npx vite build --outDir <dir> && npx vite preview --outDir <dir> --port 4175
// Env: BASE (default http://localhost:4173), OUT_DIR (screenshots), PLAY_SECS (per mode, default 45),
//      MODES (comma list of mode ids, default all). Headless Chrome has no pointer lock, so pause/lock
//      paths are driven through the store/game API instead of Esc.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.env.BASE || 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.env.OUT_DIR || join(tmpdir(), 'strike-shots'); // never write screenshots into the repo
const PLAY_SECS = Number(process.env.PLAY_SECS || 45);
const MODE_IDS = (process.env.MODES || 'elim5v5,bombDefuse,solo1v5').split(',');
mkdirSync(OUT, { recursive: true });

const failures = [];
const errors = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures.push(`${name} ${detail}`);
};

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`console.${m.type()}: ${m.text()}`);
});
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

const url = `${BASE}/?debug`;
const sleep = (ms) => page.waitForTimeout(ms);
const state = () =>
  page.evaluate(() => {
    const { game, store } = window.__strike;
    const s = store.getState();
    return {
      screen: s.screen, paused: s.paused, hud: s.hud, feed: s.killFeed.length, banner: s.roundBanner,
      matchResult: s.matchResult, botsAlive: game.bots.filter((b) => b.alive).length, bots: game.bots.length,
    };
  });
const boot = async (seed) => {
  await page.goto(url, { waitUntil: 'networkidle' });
  if (seed) {
    await page.evaluate(seed);
    await page.reload({ waitUntil: 'networkidle' });
  }
  await page.waitForFunction(() => !!window.__strike?.game, null, { timeout: 5000 });
};

// ---- menu, settings, career ----
await boot(() =>
  localStorage.setItem(
    'sp_history',
    JSON.stringify([
      { date: new Date().toISOString(), mode: 'elim5v5', won: true, scoreCT: 8, scoreT: 3, kills: 12, deaths: 5 },
      { date: new Date().toISOString(), mode: 'bombDefuse', won: false, scoreCT: 4, scoreT: 8, kills: 7, deaths: 9 },
      { date: new Date().toISOString(), mode: 'solo1v5', won: true, scoreCT: 8, scoreT: 7, kills: 20, deaths: 8 },
    ]),
  ),
);
check('main menu title', (await page.textContent('.brand-title')) === 'STRIKE PROTOCOL');
check('debug hook present', await page.evaluate(() => typeof window.__strike.game.startMatch === 'function'));

await page.click('text=SETTINGS');
await sleep(200);
check('settings screen', (await state()).screen === 'settings');
const sliders = await page.$$('.settings-grid input[type=range]');
check('settings has sliders', sliders.length >= 3, `n=${sliders.length}`);
await sliders[0].evaluate((el) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  set.call(el, '1.5');
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await sleep(100);
check('sensitivity persisted', await page.evaluate(() => JSON.parse(localStorage.getItem('sp_settings')).sensitivity === 1.5));
await page.screenshot({ path: `${OUT}/e2e-settings.png` });
await page.click('.back-btn');

await page.click('text=CAREER');
await sleep(200);
const rows = await page.$$('.history-table tbody tr');
check('career shows seeded history', rows.length === 3, `rows=${rows.length}`);
await page.screenshot({ path: `${OUT}/e2e-career.png` });
await page.click('.back-btn');

// ---- each mode ----
for (const [i, id] of MODE_IDS.entries()) {
  console.log(`\n== mode ${id} ==`);
  if (i > 0) await boot();
  errors.length = 0;
  await page.click('text=PLAY');
  await sleep(200);
  // card order follows MODES; click until store.mode matches id
  const cards = await page.$$eval('.mode-card', (els) => els.length);
  let started = false;
  for (let k = 0; k < cards && !started; k++) {
    await page.click(`.mode-card >> nth=${k}`);
    await sleep(300);
    if ((await page.evaluate(() => window.__strike.store.getState().mode)) === id) started = true;
    else {
      await page.evaluate(() => window.__strike.game.quitToMenu());
      await page.click('text=PLAY');
      await sleep(200);
    }
  }
  check(`${id}: started`, started);
  if (!started) continue;
  await sleep(1200);

  let s = await state();
  check(`${id}: playing screen`, s.screen === 'playing');
  check(`${id}: buy phase + buy panel`, s.hud.phase === 'buy' && (await page.isVisible('.buy-panel')), `phase=${s.hud.phase}`);
  check(`${id}: bots spawned`, s.bots >= 5, `bots=${s.bots}`);
  check(`${id}: hud topbar`, await page.isVisible('.topbar'));
  const buyTimer0 = s.hud.timer;
  await page.screenshot({ path: `${OUT}/e2e-${id}-buy.png` });
  await sleep(2000);
  s = await state();
  check(`${id}: buy timer counts down`, s.hud.timer < buyTimer0, `${buyTimer0.toFixed(1)} -> ${s.hud.timer.toFixed(1)}`);

  await page.click('.panel-foot button').catch(() => {});
  // wait for live
  const liveOk = await page.waitForFunction(() => window.__strike.store.getState().hud.phase === 'live', null, { timeout: 20000 }).then(() => true, () => false);
  check(`${id}: transitions to live`, liveOk);
  s = await state();
  const liveT0 = s.hud.timer;
  const alive0 = s.hud.aliveCT + s.hud.aliveT;
  const feed0 = s.feed;
  let minAlive = alive0, maxFeed = feed0, sawBombPhase = new Set([s.hud.bombPhase]), roundSeen = s.hud.round;

  // simulated input (only effective if the game accepts input without lock)
  await page.mouse.move(640, 360);
  await page.keyboard.down('w');
  const t0 = Date.now();
  let mx = 0;
  while ((Date.now() - t0) / 1000 < PLAY_SECS) {
    mx += 40;
    await page.mouse.move(640 + (mx % 300), 360, { steps: 2 });
    if (Math.random() < 0.3) { await page.mouse.down(); await sleep(80); await page.mouse.up(); }
    // contact is rare on the large map: every ~6s move the player to ~9m from the nearest living T bot
    if (Math.floor((Date.now() - t0) / 1000) % 6 === 0 && !s.hud.dead) {
      await page.evaluate(() => {
        const g = window.__strike.game;
        const t = g.bots.filter((b) => b.alive && b.team === 'T').sort((a, b) => a.pos.distanceTo(g.player.pos) - b.pos.distanceTo(g.player.pos))[0];
        if (t) g.player.pos.set(t.pos.x - 9, t.pos.y, t.pos.z);
      });
    }
    await sleep(500);
    s = await state();
    minAlive = Math.min(minAlive, s.hud.aliveCT + s.hud.aliveT);
    maxFeed = Math.max(maxFeed, s.feed);
    sawBombPhase.add(s.hud.bombPhase);
    roundSeen = Math.max(roundSeen, s.hud.round);
    if (s.matchResult) break;
  }
  await page.keyboard.up('w');
  await page.screenshot({ path: `${OUT}/e2e-${id}-live.png` });
  const ended = s.hud.round > 1 || s.matchResult;
  check(`${id}: round timer counts down`, ended || s.hud.timer < liveT0, `${liveT0.toFixed(1)} -> ${s.hud.timer.toFixed(1)}`);
  check(`${id}: alive count changed (combat happened)`, minAlive < alive0, `start=${alive0} min=${minAlive}`);
  check(`${id}: kill feed entries appeared`, maxFeed > feed0, `max=${maxFeed}`);
  console.log(`   info: round=${roundSeen} score=${s.hud.scoreCT}:${s.hud.scoreT} bomb=${[...sawBombPhase]} hp=${s.hud.hp} money=${s.hud.money}`);
  check(`${id}: no console/page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));

  // pause / resume / quit via API
  await page.evaluate(() => window.__strike.store.getState().setPaused(true));
  await sleep(200);
  check(`${id}: pause menu visible`, await page.isVisible('.pause-panel').catch(() => false));
  await page.evaluate(() => window.__strike.store.getState().setPaused(false));
  await page.evaluate(() => window.__strike.game.quitToMenu());
  await sleep(300);
  check(`${id}: quit returns to menu`, (await state()).screen === 'menu' && (await page.isVisible('.brand-title')));
  await sleep(1500);
  errors.length === 0 || check(`${id}: no errors after quit`, false, errors.slice(0, 3).join(' | '));

  // restart a different/same mode without reload
  await page.click('text=PLAY');
  await page.click('.mode-card >> nth=0');
  await sleep(1500);
  s = await state();
  check(`${id}: second match after quit starts fresh`, s.screen === 'playing' && s.hud.phase === 'buy' && s.hud.round === 1 && s.hud.scoreCT === 0 && s.hud.scoreT === 0, `phase=${s.hud.phase} round=${s.hud.round} score=${s.hud.scoreCT}:${s.hud.scoreT}`);
  check(`${id}: no errors after restart`, errors.length === 0, errors.slice(0, 3).join(' | '));
}

await browser.close();
console.log(`\n${failures.length === 0 ? 'ALL PASSED' : failures.length + ' FAILED'}`);
for (const f of failures) console.log(' - ' + f);
process.exit(failures.length ? 1 : 0);
