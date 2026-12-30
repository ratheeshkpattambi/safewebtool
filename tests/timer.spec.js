// @ts-check
import { test, expect } from '@playwright/test';

/**
 * The timer is used from the floor, mid-plank, on a phone nobody can touch. These tests
 * cover the ways that goes wrong: the screen sleeping, the page being thrown away, a stray
 * touch, missing or late beeps, and the user's music being stopped.
 *
 * Time is faked, so a one-minute plank takes milliseconds.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T09:00:00') });
  await page.addInitScript(() => {
    const log = { tones: [], locks: 0, released: 0, refuse: false, mediaPlays: 0 };
    Object.assign(window, { __log: log });

    // A stand-in audio context whose clock follows the faked Date.
    class FakeAudioContext {
      state = 'suspended';
      latest = { level: 0 };
      destination = {};
      get currentTime() { return Date.now() / 1000; }
      resume() { this.state = 'running'; return Promise.resolve(); }
      close() { this.state = 'closed'; return Promise.resolve(); }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime: (/** @type {number} */ v) => { this.latest.level = Math.max(this.latest.level, v); } }, connect: (/** @type {any} */ x) => x };
      }
      createOscillator() {
        const tone = { at: 0, hz: 0, level: 0, stopped: false };
        this.latest = tone;
        return {
          frequency: { set value(/** @type {number} */ hz) { tone.hz = hz; } },
          connect: (/** @type {any} */ x) => x,
          start: (/** @type {number} */ at) => { tone.at = at; log.tones.push(tone); },
          stop: (/** @type {number | undefined} */ at) => { if (at === undefined && tone.at > Date.now() / 1000) tone.stopped = true; },
        };
      }
    }
    Object.assign(window, { AudioContext: FakeAudioContext, webkitAudioContext: FakeAudioContext });
    HTMLMediaElement.prototype.play = async function () { log.mediaPlays += 1; };

    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
      request: async () => {
        if (log.refuse) throw new DOMException('no', 'NotAllowedError');
        log.locks += 1;
        const lock = Object.assign(new EventTarget(), {
          release: async () => { log.released += 1; lock.dispatchEvent(new Event('release')); },
        });
        Object.assign(window, { __lock: lock });
        return lock;
      },
    } });
    Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { type: 'auto' } });
  });
  await page.goto('/time/timer');
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
});

const display = '#timerDisplay';
const start = '#startPauseBtn';
const log = (/** @type {import('@playwright/test').Page} */ page) => page.evaluate(() => /** @type {any} */ (window).__log);

/** @param {import('@playwright/test').Page} page */
async function choose(page, { preset = '0:30', ready = '0', sets = '1', rest = '15' } = {}) {
  await page.getByRole('button', { name: preset, exact: true }).click();
  await page.selectOption('#readySelect', ready);
  await page.selectOption('#setsSelect', sets);
  if (sets !== '1') await page.selectOption('#restSelect', rest);
}

test('counts you in, then counts down, by default', async ({ page }) => {
  await expect(page.locator('#readySelect')).toHaveValue('2');
  await expect(page.locator('#minutesWheel')).toHaveAttribute('aria-valuenow', '2');

  await page.click(start);
  await expect(page.locator('#timerPhase')).toHaveText('Get ready');
  await expect(page.locator(display)).toHaveText(/^[12]$/);

  await page.clock.runFor(2000);
  await expect(page.locator('#timerPhase')).toHaveText('Go');
  await page.clock.runFor(10000);
  await expect(page.locator(display)).toHaveText(/^1:(50|49)$/);

  await page.clock.runFor(111000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
  await expect(page.locator(display)).toHaveText('2:00');
});

test('can show time passed instead', async ({ page }) => {
  await choose(page);
  await page.selectOption('#directionSelect', 'up');
  await page.click(start);
  await page.clock.runFor(10000);
  await expect(page.locator(display)).toHaveText(/^0:1[01]$/);
});

test('beeps on the exact second for the last three seconds and at the end', async ({ page }) => {
  await choose(page, { ready: '5' });
  await page.locator('#tickToggle').uncheck();
  await page.click(start);
  await page.clock.runFor(37000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');

  const { tones } = await log(page);
  const go = tones.find((/** @type {any} */ t) => t.hz === 1175).at;
  const countdown = tones.filter((/** @type {any} */ t) => t.hz === 740).map((/** @type {any} */ t) => t.at - go);
  const expected = [-3, -2, -1, 27, 28, 29];
  expect(countdown).toHaveLength(expected.length);
  countdown.forEach((/** @type {number} */ at, /** @type {number} */ i) => expect(at).toBeCloseTo(expected[i], 1));
  expect(tones.find((/** @type {any} */ t) => t.hz === 1109).at - go).toBeCloseTo(30.22, 1);
});

test('runs sets with rest between them', async ({ page }) => {
  await choose(page, { sets: '2', rest: '10' });
  await page.click(start);
  await expect(page.locator('#timerSet')).toHaveText('Set 1 of 2');
  await page.clock.runFor(31000);
  await expect(page.locator('#timerPhase')).toHaveText('Rest');
  await expect(page.locator('#timerSet')).toHaveText('Next: set 2 of 2');
  await page.clock.runFor(10000);
  await expect(page.locator('#timerPhase')).toHaveText('Go');
  await expect(page.locator('#timerSet')).toHaveText('Set 2 of 2');
  await page.clock.runFor(31000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
  await expect(page.locator(display)).toHaveText('1:00');
});

test('a stray touch can pause a set but not lose it', async ({ page }) => {
  await choose(page);
  await page.click(start);
  await expect(page.locator('#endBtn')).toBeHidden();
  await page.clock.runFor(10000);
  await page.click(start);
  await expect(page.locator('#timerPhase')).toHaveText('Paused');
  const held = await page.locator(display).textContent();
  await page.clock.runFor(60000);
  await expect(page.locator(display)).toHaveText(held || 'missing');
  await page.click(start);
  await page.clock.runFor(5000);
  await expect(page.locator(display)).toHaveText(/^0:1[45]$/);
  await page.click(start);
  await page.click('#endBtn');
  await expect(page.locator(start)).toHaveText('Start');
});

test('keeps the screen on, and takes the lock back after losing it', async ({ page }) => {
  await choose(page, { preset: '5:00' });
  await page.click(start);
  await expect(page.locator('#timerStatus')).toHaveText('Screen stays on');
  const before = (await log(page)).locks;

  // Switching apps drops the lock, and iOS may refuse to give it back outside a tap.
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.__log.refuse = true;
    w.__lock.dispatchEvent(new Event('release'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(200);
  await expect(page.locator('#timerStatus')).toContainText('Tap anywhere to keep it on');

  await page.evaluate(() => { /** @type {any} */ (window).__log.refuse = false; });
  await page.locator('#timerPhase').click();
  await page.clock.runFor(200);
  await expect(page.locator('#timerStatus')).toHaveText('Screen stays on');
  expect((await log(page)).locks).toBe(before + 1);

  // Longer than the idle limit: a running timer must never let go.
  await page.clock.runFor(280000);
  expect((await log(page)).released).toBe(0);
});

test('picks the workout up where it is after the phone reloads the page', async ({ page }) => {
  await choose(page, { preset: '3:00' });
  await page.click(start);
  await page.clock.runFor(20000);
  await page.reload();
  await expect(page.locator('#timerPhase')).toHaveText('Go');
  await expect(page.locator(display)).toHaveText(/^2:(3\d|40)$/);
  await expect(page.locator('#timerStatus')).toHaveText('Tap anywhere to turn the sound on');
});

test('says so when it finished while the phone was locked, without a burst of old beeps', async ({ page }) => {
  await choose(page);
  await page.click(start);
  await page.clock.runFor(1000);
  const before = (await log(page)).tones.length;
  await page.clock.fastForward(90000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
  await expect(page.locator('#timerStatus')).toContainText('Finished 1 min ago');
  expect((await log(page)).tones.length - before).toBeLessThanOrEqual(1);
});

test('ticks every second, loudly, without changing any setting', async ({ page }) => {
  // Anyone who tried an earlier version gets it too, whatever that version stored.
  await page.evaluate(() => {
    localStorage.setItem('safewebtool.timer.tickEnabled', 'false');
    localStorage.setItem('safewebtool.timer.settings', JSON.stringify({ version: 2, tick: false, silent: false }));
  });
  await page.reload();
  await expect(page.locator('#tickToggle')).toBeChecked();
  await expect(page.locator('#silentToggle')).toBeChecked();
  await page.click(start);
  await page.clock.runFor(12000);

  const ticks = (await log(page)).tones.filter((/** @type {any} */ t) => t.hz === 1100);
  expect(ticks.length).toBeGreaterThanOrEqual(9);
  ticks.slice(1).forEach((/** @type {any} */ t, /** @type {number} */ i) => expect(t.at - ticks[i].at).toBeCloseTo(1, 1));
  // 0.12 was inaudible on a real iPhone.
  for (const tick of ticks) expect(tick.level).toBeGreaterThanOrEqual(0.5);
});

test('sounds in silent mode by default, or over music when that is switched off', async ({ page }) => {
  const session = () => page.evaluate(() => /** @type {any} */ (navigator).audioSession.type);
  await choose(page);
  // Setting up must not stop anyone's music; only Start may.
  await page.locator('#timerSetup strong').click();
  expect(await session()).toBe('auto');

  await page.click(start);
  await page.clock.runFor(3000);
  expect(await session()).toBe('playback');
  const isIphone = await page.evaluate(() => /iPhone/.test(navigator.userAgent));
  // The silent <audio> loop is what gets past the switch when audioSession is missing.
  expect((await log(page)).mediaPlays > 0).toBe(isIphone);

  await page.click(start);
  await page.click('#endBtn');
  await page.locator('#silentToggle').uncheck();
  const before = (await log(page)).mediaPlays;
  await page.click(start);
  await page.clock.runFor(3000);
  expect(await session()).toBe('ambient');
  expect((await log(page)).mediaPlays).toBe(before);
});

test('wheels set the time and settings are remembered', async ({ page }) => {
  await page.locator('#minutesWheel').evaluate((el) => { el.scrollTop = 40 * 2; });
  await page.locator('#secondsWheel').evaluate((el) => { el.scrollTop = 40 * 15; });
  await expect(page.locator('#minutesWheel')).toHaveAttribute('aria-valuenow', '2');
  await expect(page.locator('#secondsWheel')).toHaveAttribute('aria-valuenow', '15');
  await page.selectOption('#readySelect', '10');
  await page.reload();
  await expect(page.locator('#minutesWheel')).toHaveAttribute('aria-valuenow', '2');
  await expect(page.locator('#secondsWheel')).toHaveAttribute('aria-valuenow', '15');
  await expect(page.locator('#readySelect')).toHaveValue('10');

  await page.locator('#minutesWheel').evaluate((el) => { el.scrollTop = 0; });
  await page.locator('#secondsWheel').evaluate((el) => { el.scrollTop = 0; });
  await expect(page.locator(start)).toBeDisabled();
});

test('saves a workout, loads it again, and removes it', async ({ page }) => {
  await choose(page, { preset: '1:00', sets: '3', rest: '20' });
  await expect(page.locator(start)).toHaveText('Start · 3:40');
  await page.click('#saveBtn');
  await page.reload();
  await choose(page, { preset: '5:00' });
  await page.getByRole('button', { name: '3 × 1:00 / 0:20' }).click();
  await expect(page.locator('#minutesWheel')).toHaveAttribute('aria-valuenow', '1');
  await expect(page.locator('#setsSelect')).toHaveValue('3');
  await expect(page.locator('#restSelect')).toHaveValue('20');
  await page.click('#saveBtn');
  await expect(page.locator('#favorites button')).toHaveCount(1);
});

test('adds time mid-set and beeps at the new end only', async ({ page }) => {
  await choose(page);
  await page.click(start);
  await page.clock.runFor(26900);
  await page.click('#extraBtn');
  await page.clock.runFor(3500);
  await expect(page.locator('#timerPhase')).toHaveText('Go');
  await page.clock.runFor(10500);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
  await expect(page.locator(display)).toHaveText('0:40');
  const { tones } = await log(page);
  const kept = tones.filter((/** @type {any} */ t) => !t.stopped);
  const go = kept.find((/** @type {any} */ t) => t.hz === 1175).at;
  const beeps = kept.filter((/** @type {any} */ t) => t.hz === 740).map((/** @type {any} */ t) => Math.round(t.at - go));
  expect(beeps).toEqual([37, 38, 39]);
});

test('rest can be skipped, a set cannot', async ({ page }) => {
  await choose(page, { sets: '2', rest: '180' });
  await page.click(start);
  await expect(page.locator('#skipBtn')).toBeHidden();
  await page.clock.runFor(31000);
  await page.click('#skipBtn');
  await expect(page.locator('#timerPhase')).toHaveText('Go');
  await expect(page.locator('#timerSet')).toHaveText('Set 2 of 2');
  await page.clock.runFor(31000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
});

test('signals halfway, and stays silent when sound is off', async ({ page }) => {
  await choose(page);
  await page.selectOption('#soundSelect', 'off');
  await page.click(start);
  await page.clock.runFor(15500);
  await expect(page.locator('#timerPhase')).toHaveText('Halfway');
  await page.clock.runFor(16000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
  expect((await log(page)).tones).toHaveLength(0);
});

test('gets its sound back by itself after a phone call', async ({ page }) => {
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    const Original = w.AudioContext;
    w.AudioContext = class extends Original { constructor() { super(); w.__context = this; } };
  });
  await choose(page);
  await page.click(start);
  await page.clock.runFor(5000);
  await page.evaluate(() => { /** @type {any} */ (window).__context.state = 'interrupted'; });
  await page.clock.runFor(2000);
  expect(await page.evaluate(() => /** @type {any} */ (window).__context.state)).toBe('running');
});

test('people with the first version\u2019s saved defaults get the new ones', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('safewebtool.timer.settings', JSON.stringify({ seconds: 60, ready: 5, sets: 3 })));
  await page.reload();
  await expect(page.locator('#minutesWheel')).toHaveAttribute('aria-valuenow', '2');
  await expect(page.locator('#readySelect')).toHaveValue('2');
  await expect(page.locator('#setsSelect')).toHaveValue('3');
});

test('Start is on screen without scrolling on a small iPhone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await expect(page.locator(start)).toBeInViewport({ ratio: 1 });
});

/**
 * router.js swaps pages without reloading, so a timer that is not told to stop keeps
 * beeping on the next page.
 */
test('goes quiet and lets the screen sleep after leaving the page', async ({ page }) => {
  await choose(page, { preset: '5:00' });
  await page.click(start);
  await page.clock.runFor(2000);
  await page.evaluate(() => {
    window.history.pushState({}, '', '/time');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.locator('#timerApp')).toHaveCount(0);
  const after = await log(page);
  expect(after.released).toBe(1);
  await page.clock.runFor(10000);
  expect((await log(page)).tones).toHaveLength(after.tones.length);
  await expect(page.locator('header')).toBeVisible();
});
