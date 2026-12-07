// Browser walk-through of the whole tool. Needs Playwright (not installed by this
// project): run `npm run test:e2e` on a machine that has it.
//
// Starts its own copy of the server with a throwaway tally file, then checks the
// ZIP lookup, the script, reporting a call, the hidden scoreboard, the page for
// advocates outside the 9 states, and the fallback when no shared counter exists.
// Set SHOTS=some/folder to save screenshots there.

import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 41000 + Math.floor(Math.random() * 1000);
const BASE = `http://localhost:${PORT}`;
const SHOTS = process.env.SHOTS || '';
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const tmp = await mkdtemp(path.join(tmpdir(), 'asap-call-e2e-'));
const server = spawn(process.execPath, [path.join(ROOT, 'server', 'server.js')], {
  env: { ...process.env, PORT: String(PORT), COUNTS_FILE: path.join(tmp, 'calls.json') },
  stdio: 'ignore',
});
await new Promise((r) => setTimeout(r, 800));

const browser = await chromium.launch();
let failed = false;
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok    ${name}`);
  } catch (err) {
    failed = true;
    console.log(`FAIL  ${name}\n      ${err.message.split('\n')[0]}`);
  }
};
const shot = async (page, name, opts = {}) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), ...opts });
};
const tapLogo = async (page, times) => {
  for (let i = 0; i < times; i++) await page.click('#aim-logo', { delay: 20 });
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  // The licensed brand font files are left out of the repository on purpose
  // (see assets/fonts/README.md), so a missing font is not a failure. Anything
  // else that fails to load is.
  page.on('response', (r) => r.status() >= 400 && !r.url().includes('/assets/fonts/') && errors.push(`${r.status()} ${r.url()}`));

  await page.goto(BASE);
  await page.waitForSelector('#hero-states strong');
  await shot(page, 'desktop-start');

  await step('the alert bar and hero clock count down to the end of December 11', async () => {
    assert.match(await page.textContent('#alert-clock'), /^(\d+d )?\d{2}h \d{2}m \d{2}s$/);
    assert.equal(await page.textContent('#alert-what'), ' left before the December 11 funding deadline.');
    assert.match(await page.textContent('#alert-spoken'), /left before the December 11 funding deadline\.$/);
    assert.equal(await page.isVisible('#stat-days'), true);
    assert.equal(await page.textContent('#stat-days-label'), 'left before the December 11 funding deadline');
    assert.ok(await page.getAttribute('#clock', 'aria-label'));
    const before = await page.textContent('#clock-seconds');
    await page.waitForFunction((s) => document.getElementById('clock-seconds').textContent !== s, before, { timeout: 3000 });
    assert.equal(await page.getAttribute('#alert-cta', 'href'), '#lookup-zip');
  });

  await step('the page names the 9 states', async () => {
    assert.match(await page.textContent('#hero-states'), /Idaho, Kentucky, Louisiana, Massachusetts, Missouri, New Jersey, New York, Oregon, and South Dakota/);
  });

  await step('a ZIP code in a target state shows the call card as soon as it is typed', async () => {
    await page.locator('#lookup-zip').pressSequentially('42101');
    await page.waitForSelector('.call-card');
    assert.equal(await page.locator('.call-card').count(), 1);
    assert.equal(await page.textContent('.call-card__name'), 'Brett Guthrie');
    assert.match(await page.textContent('.call-card .alz-badge'), /Your Member of Congress/);
    assert.equal(await page.getAttribute('.call-card__phone', 'href'), 'tel:+12022253501');
    assert.match(await page.textContent('.call-card__phone'), /\(202\) 225-3501/);
    assert.match(await page.textContent('#calls-title'), /Call Chair Guthrie Now/);
  });

  await step('the script shows bracketed blanks, with no boxes to fill in', async () => {
    assert.equal(await page.locator('#calls input, #calls textarea').count(), 0);
    const script = await page.textContent('.script__body');
    assert.match(script, /Hi, my name is \[Your name\], and I'm a constituent from \[Your town\], Kentucky\./);
    assert.match(script, /ask Chair Guthrie to include .*H\.R\. 6130, in the year-end package/);
    assert.match(script, /\[Optional: share in 1 sentence why this matters to you\.\]/);
  });

  await step('copy script puts the script on the clipboard', async () => {
    await page.click('.script__copy');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /^Hi, my name is \[Your name\], and I'm a constituent from \[Your town\], Kentucky\./);
    assert.ok(!copied.includes('Optional'));
  });
  await shot(page, 'desktop-kentucky', { fullPage: true });

  await step('reporting a call counts it once and thanks the caller', async () => {
    await page.click('.call-card__report button');
    await page.waitForSelector('.call-card__done');
    assert.match(await page.textContent('.call-card__done'), /Thank you! Your call to Chair Guthrie is counted\./);
    assert.match(await page.getAttribute('.call-card', 'class'), /is-done/);
    assert.equal(await page.getAttribute('#alert-cta', 'href'), '#calls');
    const tally = await (await fetch(`${BASE}/api/calls`)).json();
    assert.equal(tally.counts.G000558, 1);
    assert.equal(tally.total, 1);
  });

  await step('the report stays done after a reload the same day', async () => {
    await page.reload();
    await page.waitForSelector('.call-card__done');
    assert.match(await page.textContent('.call-card__done'), /counted for today/);
    assert.equal(await page.inputValue('#lookup-zip'), '42101');
  });

  await step('3 taps on the logo do not open the scoreboard', async () => {
    await tapLogo(page, 3);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.getElementById('scoreboard').open), false);
  });

  await step('taps spread out do not open it either', async () => {
    await page.waitForTimeout(1400);
    for (let i = 0; i < 4; i++) {
      await page.click('#aim-logo');
      await page.waitForTimeout(1300);
    }
    assert.equal(await page.evaluate(() => document.getElementById('scoreboard').open), false);
  });

  await step('4 quick taps on the logo open the scoreboard with the live tally', async () => {
    await page.waitForTimeout(1400);
    await tapLogo(page, 4);
    await page.waitForSelector('#scoreboard[open]');
    await page.waitForFunction(() => document.getElementById('score-total').textContent === '1');
    assert.equal(await page.textContent('#score-today'), '1');
    assert.match(await page.textContent('#score-mode'), /shared counter/);
    assert.equal(await page.locator('.score-row').count(), 11);
    assert.match(await page.textContent('.score-row'), /Chair Guthrie.*1/s);
  });
  await shot(page, 'desktop-scoreboard');

  await step('the open scoreboard picks up new calls on refresh', async () => {
    await fetch(`${BASE}/api/calls`, { method: 'POST', body: JSON.stringify({ member: 'S000148' }) });
    await page.click('#score-refresh');
    await page.waitForFunction(() => document.getElementById('score-total').textContent === '2');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.getElementById('scoreboard').open), false);
  });

  await step('New York shows both leaders, Jeffries above Schumer', async () => {
    await page.fill('#lookup-zip', '');
    await page.locator('#lookup-zip').pressSequentially('10001');
    await page.waitForFunction(() => document.querySelectorAll('.call-card').length === 2);
    const names = await page.locator('.call-card__name').allTextContents();
    assert.deepEqual(names, ['Hakeem Jeffries', 'Chuck Schumer']);
    const scripts = await page.locator('.script__body').allTextContents();
    assert.match(scripts[0], /I live in \[Your town\], New York/);
    assert.match(scripts[0], /H\.R\. 6130/);
    assert.match(scripts[1], /constituent from \[Your town\], New York/);
    assert.match(scripts[1], /S\. 3267/);
    assert.match(await page.textContent('#calls-title'), /Make Your 2 Calls Now/);
  });

  await step('a ZIP code outside the 9 states points to the regular call page', async () => {
    await page.fill('#lookup-zip', '');
    await page.locator('#lookup-zip').pressSequentially('43215');
    await page.waitForSelector('#elsewhere:not([hidden])');
    assert.equal(await page.isHidden('#calls'), true);
    assert.match(await page.textContent('#elsewhere-text'), /your ZIP code is in Ohio/);
    assert.equal(await page.getAttribute('#elsewhere-link', 'href'), 'https://alz-action.quorum.us/CallASAP/');
  });
  await shot(page, 'desktop-ohio');

  await step('an unknown ZIP code offers the state list', async () => {
    await page.fill('#lookup-zip', '');
    await page.locator('#lookup-zip').pressSequentially('00000');
    await page.waitForSelector('#zip-fallback:not([hidden])');
    assert.match(await page.textContent('#zip-status'), /couldn't find that ZIP code/);
    await page.selectOption('#state-pick', 'LA');
    await page.waitForSelector('.call-card');
    assert.equal(await page.textContent('.call-card__name'), 'Mike Johnson');
    assert.match(await page.textContent('.call-card .alz-badge'), /Leader from your state/);
  });

  await step('?zip= in the link fills in the ZIP code', async () => {
    const p2 = await ctx.newPage();
    await p2.goto(`${BASE}/?zip=02155`);
    await p2.waitForFunction(() => document.querySelectorAll('.call-card').length === 2);
    assert.deepEqual(await p2.locator('.call-card__name').allTextContents(), ['Katherine Clark', 'Richard Neal']);
    assert.match(await p2.textContent('.call-card .alz-badge'), /partly in this district/);
    await p2.close();
  });

  await step('no errors in the console', async () => {
    assert.deepEqual(errors, [], errors.join(' | '));
  });

  // -------------------------------------------------------- phone size
  const phone = await browser.newContext({ ...devices['iPhone 13'] });
  const m = await phone.newPage();
  await m.goto(`${BASE}/?zip=11224`);
  await m.waitForFunction(() => document.querySelectorAll('.call-card').length === 2);
  await step('on a phone both NY cards show, Jeffries first for NY-8', async () => {
    assert.deepEqual(await m.locator('.call-card__name').allTextContents(), ['Hakeem Jeffries', 'Chuck Schumer']);
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, 'the page scrolls sideways');
  });
  await shot(m, 'phone-new-york', { fullPage: true });
  await step('on a phone 4 taps on the logo open the scoreboard', async () => {
    await m.evaluate(() => window.scrollTo(0, 0));
    for (let i = 0; i < 4; i++) await m.tap('#aim-logo');
    await m.waitForSelector('#scoreboard[open]');
    await m.waitForFunction(() => document.getElementById('score-total').textContent === '2');
  });
  await shot(m, 'phone-scoreboard');
  await phone.close();

  // ------------------------------------------ no shared counter available
  const offline = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await offline.route('**/api/calls', (route) => route.abort());
  const o = await offline.newPage();
  await o.goto(`${BASE}/?zip=83702`);
  await o.waitForSelector('.call-card');
  await step('without the shared counter, a report still counts in this browser and the scoreboard says so', async () => {
    await o.click('.call-card__report button');
    await o.waitForSelector('.call-card__done');
    for (let i = 0; i < 4; i++) await o.click('#aim-logo', { delay: 20 });
    await o.waitForSelector('#scoreboard[open]');
    await o.waitForFunction(() => document.getElementById('score-total').textContent === '1');
    assert.match(await o.textContent('#score-mode'), /this browser only/);
  });
  await shot(o, 'desktop-scoreboard-local');
  await offline.close();

  // ------------------------------------------ the last seconds of December 11
  const late = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const l = await late.newPage();
  await l.clock.install({ time: new Date('2026-12-11T23:59:57-05:00') });
  await l.goto(BASE);
  await step('the clock runs out at midnight Eastern and the countdown hides', async () => {
    await l.waitForSelector('#stat-days:not([hidden])');
    assert.match(await l.textContent('#alert-clock'), /^00h 00m 0[1-3]s$/);
    assert.equal(await l.textContent('#clock-days'), '0');
    await l.clock.runFor(4000);
    assert.equal(await l.isVisible('#stat-days'), false);
    assert.equal(await l.isVisible('#alert-days'), false);
    assert.equal(await l.isVisible('.alert-bar'), true);
  });
  await late.close();
} finally {
  await browser.close();
  server.kill();
  await rm(tmp, { recursive: true, force: true });
}

if (failed) {
  console.log('\nSome checks failed.');
  process.exit(1);
}
console.log('\nAll browser checks passed.');
