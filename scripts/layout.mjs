// Layout audit: every screen must fit its window with no scrolling or clipped content, and span the full width.
// Usage: BASE=http://localhost:4173 OUT_DIR=/tmp/shots node scripts/layout.mjs
import { chromium } from 'playwright';

const BASE = (process.env.BASE || 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.env.OUT_DIR || '';
const SIZES = [[1280, 720], [1366, 768], [1440, 900], [1536, 864], [1600, 900], [1920, 1080], [2560, 1080], [2560, 1440], [1024, 768]];
const SHOT_SIZES = new Set(['1280x720', '1920x1080', '2560x1080']);

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
let failures = 0;

/** Runs inside the page: returns problems for the current screen. */
function audit() {
  const vw = innerWidth, vh = innerHeight;
  const problems = [];
  const root = document.querySelector('.screen, .buy-overlay') || document.body;
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ')[0]}`;
  for (const e of root.querySelectorAll('*')) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // decorative full-bleed layers and the SVG art are allowed to bleed
    if (e.closest('.home-bg, .hero-art, .map-thumb, .mode-art, .toasts, svg')) continue;
    if (e.matches('.ladder, .ladder *, .arsenal ul')) continue;
    const clipped = (cs.overflowY === 'hidden' || cs.overflowY === 'auto' || cs.overflowY === 'scroll') && e.scrollHeight > e.clientHeight + 2;
    if (clipped) problems.push(`clipped ${name(e)} (${e.scrollHeight}>${e.clientHeight})`);
    const clippedX = (cs.overflowX === 'hidden' || cs.overflowX === 'auto' || cs.overflowX === 'scroll') && e.scrollWidth > e.clientWidth + 2 && !e.matches('.ladder, .arsenal ul');
    if (clippedX) problems.push(`clipped-x ${name(e)} (${e.scrollWidth}>${e.clientWidth})`);
    if (r.bottom > vh + 1) problems.push(`below fold ${name(e)} bottom=${Math.round(r.bottom)} vh=${vh}`);
    if (r.right > vw + 1) problems.push(`off right ${name(e)} right=${Math.round(r.right)} vw=${vw}`);
  }
  // gutters: how far in is the outermost visible content?
  const panels = [...root.querySelectorAll('.panel-block, .rank-hero, .mode-card, .poster, .buy-list, .buy-detail, .arsenal, .settings-col, .career-layout > *, .brand, .home-cta, .shell-head, .buy-head, .panel-foot, .home-left, .home-right')].filter((e) => e.getBoundingClientRect().width > 0);
  const left = Math.min(...panels.map((e) => e.getBoundingClientRect().left));
  const right = Math.max(...panels.map((e) => e.getBoundingClientRect().right));
  return { problems: [...new Set(problems)].slice(0, 8), leftGap: Math.round(left), rightGap: Math.round(vw - right), pageScroll: document.documentElement.scrollHeight > vh + 1 || document.body.scrollHeight > vh + 1 };
}

const seedDemo = '?demo=force&debug';

for (const [w, h] of SIZES) {
  const tag = `${w}x${h}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const check = async (label, setup, shot) => {
    await setup();
    await page.waitForTimeout(900);
    const r = await page.evaluate(audit);
    const gutterOk = r.leftGap <= 40 && r.rightGap <= 40;
    const ok = r.problems.length === 0 && gutterOk && !r.pageScroll;
    if (!ok) failures++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${tag}  ${label}  gutters L${r.leftGap}/R${r.rightGap}${r.pageScroll ? ' PAGE-SCROLL' : ''}${r.problems.length ? '  ' + r.problems.join(' | ') : ''}`);
    if (OUT && SHOT_SIZES.has(tag) && shot) await page.screenshot({ path: `${OUT}/layout-${tag}-${shot}.png` });
  };

  await page.goto(`${BASE}/${seedDemo}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__strike);
  await check('home', async () => {}, 'home');
  await check('modes', async () => { await page.click('text=PLAY'); }, 'modes');
  await page.click('.back-btn');
  await check('settings', async () => { await page.click('text=SETTINGS'); }, 'settings');
  await page.click('.back-btn');
  await check('career', async () => { await page.click('text=CAREER'); }, 'career');
  await page.click('.back-btn');
  await check('buy menu', async () => {
    await page.click('text=PLAY'); await page.click('.mode-card >> nth=0');
    await page.waitForSelector('.buy-panel');
    await page.evaluate(() => { window.__strike.game.player.money = 6000; window.__strike.store.getState().setHud({ money: 6000 }); });
  }, 'buy');
  // empty profile variants
  await page.evaluate(() => { window.__strike.game.quitToMenu(); });
  await page.goto(`${BASE}/?demo=clear&debug`, { waitUntil: 'networkidle' });
  await check('home (new player)', async () => {}, 'home-new');
  await check('career (new player)', async () => { await page.click('text=CAREER'); }, 'career-new');
  if (errors.length) { failures++; console.log(`FAIL  ${tag}  console errors: ${errors.slice(0, 3).join(' | ')}`); }
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures} layout problem(s)` : '\nALL LAYOUTS FIT');
process.exit(failures ? 1 : 0);
