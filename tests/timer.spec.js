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
    const log = { segments: /** @type {any[]} */ ([]), locks: 0, released: 0, refuse: false, refuseSound: false, frozen: false };
    Object.assign(window, { __log: log });

    // Plays nothing, but behaves like an <audio> element whose clock follows the faked Date,
    // and keeps every file it was given so the tests can listen to it.
    const blobs = new Map();
    const createObjectURL = URL.createObjectURL;
    URL.createObjectURL = (/** @type {any} */ blob) => {
      const url = createObjectURL.call(URL, blob);
      blobs.set(url, blob);
      return url;
    };
    class FakeAudio extends EventTarget {
      src = '';
      paused = true;
      ended = false;
      base = 0;
      since = 0;
      /** @type {any} */ segment = null;
      get currentTime() { return this.base + (this.paused || log.frozen ? 0 : (Date.now() - this.since) / 1000); }
      setAttribute() {}
      play() {
        this.pause();
        if (log.refuseSound) return Promise.reject(new DOMException('no', 'NotAllowedError'));
        this.paused = false;
        this.ended = false;
        this.base = 0;
        this.since = Date.now();
        this.segment = { at: this.since, until: Infinity, blob: blobs.get(this.src) };
        log.segments.push(this.segment);
        const { segment } = this;
        setTimeout(() => {
          if (this.segment !== segment || this.paused) return;
          this.base = (Date.now() - this.since) / 1000;
          this.paused = true;
          this.ended = true;
          this.dispatchEvent(new Event('ended'));
        }, ((segment.blob.size - 44) / 32000) * 1000);
        this.dispatchEvent(new Event('playing'));
        return Promise.resolve();
      }
      pause() {
        if (this.paused) return;
        this.base = this.currentTime;
        this.paused = true;
        this.segment.until = Math.min(this.segment.until, Date.now());
      }
    }
    const NativeAudio = window.Audio;
    Object.assign(window, { __NativeAudio: NativeAudio, Audio: class extends FakeAudio {
      constructor() { super(); /** @type {any} */ (window).__audio = this; }
    } });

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
const log = (/** @type {import('@playwright/test').Page} */ page) => page.evaluate(() => {
  const { locks, released } = /** @type {any} */ (window).__log;
  return { locks, released };
});

/**
 * Every sound that really came out: when (s), how high (Hz) and how loud (0-1), measured
 * from the samples in the files.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Array<{ at: number, hz: number, level: number }>>}
 */
const heard = (page) => page.evaluate(async () => {
  const tones = [];
  for (const { at, until, blob } of /** @type {any} */ (window).__log.segments) {
    const pcm = new Int16Array((await blob.arrayBuffer()).slice(44));
    for (let i = 0; i < pcm.length; i += 1) {
      if (!pcm[i]) continue;
      const first = i;
      let [last, crossings, level] = [i, 0, 0];
      for (; i < pcm.length && i - last < 160; i += 1) {
        if (!pcm[i]) continue;
        if (pcm[i] > 0 !== pcm[last] > 0) crossings += 1;
        level = Math.max(level, Math.abs(pcm[i]) / 32767);
        last = i;
      }
      const start = at + first / 16;
      if (start < Math.min(until, Date.now())) tones.push({ at: start / 1000, hz: (crossings * 8000) / (last - first), level });
    }
  }
  return tones;
});
const pitched = (/** @type {Array<{ at: number, hz: number, level: number }>} */ tones, /** @type {number} */ hz) =>
  tones.filter((t) => Math.abs(t.hz - hz) < 40);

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

  const tones = await heard(page);
  const [go] = pitched(tones, 1175);
  const beeps = pitched(tones, 740).map((t) => t.at - go.at);
  const expected = [-3, -2, -1, 27, 28, 29];
  expect(beeps).toHaveLength(expected.length);
  beeps.forEach((at, i) => expect(at).toBeCloseTo(expected[i], 1));
  expect(pitched(tones, 1319)[0].at - go.at).toBeCloseTo(30.44, 1);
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
  await page.clock.runFor(4000);
  expect(pitched(await heard(page), 1100).length).toBeGreaterThanOrEqual(3);
});

test('says so when it finished while the phone was locked, without a burst of old beeps', async ({ page }) => {
  await choose(page);
  await page.click(start);
  await page.clock.runFor(1000);
  const before = (await heard(page)).length;
  // The phone slept: sound and page stood still while real time went on.
  await page.evaluate(() => { /** @type {any} */ (window).__audio.pause(); });
  await page.clock.fastForward(90000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
  await expect(page.locator('#timerStatus')).toContainText('Finished 1 min ago');
  await page.clock.runFor(3000);
  expect((await heard(page)).length - before).toBeLessThanOrEqual(1);
});

test('ticks every second, loudly, without changing any setting', async ({ page }) => {
  // Anyone who tried an earlier version gets it too, whatever that version stored.
  await page.evaluate(() => {
    localStorage.setItem('safewebtool.timer.tickEnabled', 'false');
    localStorage.setItem('safewebtool.timer.settings', JSON.stringify({ version: 3, tick: false, silent: false, sound: 'off' }));
  });
  await page.reload();
  await expect(page.locator('#tickToggle')).toBeChecked();
  await expect(page.locator('#silentToggle')).toBeChecked();
  await page.click(start);
  await page.clock.runFor(12000);

  const ticks = pitched(await heard(page), 1100);
  expect(ticks.length).toBeGreaterThanOrEqual(9);
  ticks.slice(1).forEach((t, i) => expect(t.at - ticks[i].at).toBeCloseTo(1, 1));
  // 0.12 was inaudible on a real iPhone.
  for (const tick of ticks) expect(tick.level).toBeGreaterThanOrEqual(0.6);
});

test('sounds in silent mode by default, or over music when that is switched off', async ({ page }) => {
  const session = () => page.evaluate(() => /** @type {any} */ (navigator).audioSession.type);
  await choose(page);
  // Setting up must not stop anyone's music; only Start may.
  await page.locator('#timerSetup strong').click();
  expect(await page.evaluate(() => !(/** @type {any} */ (window).__audio))).toBe(true);

  // "auto" with an <audio> element is what gets past the silent switch.
  await page.click(start);
  expect(await session()).toBe('auto');
  await page.click(start);
  await page.click('#endBtn');
  await page.locator('#silentToggle').uncheck();
  await page.click(start);
  expect(await session()).toBe('ambient');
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
  const tones = await heard(page);
  const [go] = pitched(tones, 1175);
  const beeps = pitched(tones, 740).map((t) => Math.round(t.at - go.at));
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
  expect(await heard(page)).toHaveLength(0);
});

/** Whole seconds between the first and last tick that had no sound at all. */
const silentSeconds = (/** @type {Array<{ at: number }>} */ tones) => {
  const seconds = new Set(tones.map((t) => Math.round(t.at)));
  const gaps = [];
  for (let s = Math.min(...seconds); s <= Math.max(...seconds); s += 1) if (!seconds.has(s)) gaps.push(s);
  return gaps;
};

test('never misses a second in a normal run, across sets and long workouts', async ({ page }) => {
  await choose(page, { preset: '3:00', ready: '5', sets: '3', rest: '10' });
  await page.click(start);
  // 5 + 3 x 180 + 2 x 10 seconds: longer than one sound file, so this crosses a join.
  await page.clock.runFor(567000);
  await expect(page.locator('#timerPhase')).toHaveText('Done');
  const tones = await heard(page);
  expect(silentSeconds(tones)).toEqual([]);
  expect(tones.at(-1).at - tones[0].at).toBeCloseTo(565.4, 0);
});

test('ticks again straight after every kind of tapping about', async ({ page }) => {
  await choose(page, { preset: '5:00' });
  const ticksNow = async (/** @type {string} */ after) => {
    const from = (await heard(page)).length;
    await page.clock.runFor(3000);
    expect((await heard(page)).length - from, after).toBeGreaterThanOrEqual(2);
  };
  await page.click(start);
  await ticksNow('start');
  for (let i = 0; i < 5; i += 1) await page.click(start);
  await page.click(start);
  await ticksNow('pausing and resuming three times');
  await page.click('#extraBtn');
  await page.click('#extraBtn');
  await ticksNow('+10 twice');
  await page.click(start);
  await page.click('#endBtn');
  await page.locator('#silentToggle').uncheck();
  await page.locator('#tickToggle').uncheck();
  await page.locator('#tickToggle').check();
  await page.selectOption('#soundSelect', 'off');
  await page.selectOption('#soundSelect', 'loud');
  await page.locator('#silentToggle').check();
  await page.click(start);
  await ticksNow('changing every sound setting');
});

test('gets its sound back by itself, whatever stopped it', async ({ page }) => {
  await choose(page, { preset: '5:00' });
  await page.click(start);
  const set = (/** @type {object} */ values) => page.evaluate((v) => { Object.assign(/** @type {any} */ (window).__log, v); }, values);
  const ticksWithin = async (/** @type {number} */ ms, /** @type {string} */ after) => {
    const from = (await heard(page)).length;
    await page.clock.runFor(ms);
    expect((await heard(page)).length - from, after).toBeGreaterThanOrEqual(2);
  };
  await page.clock.runFor(5000);

  // A call, Siri, or headphones coming out pauses the element.
  await page.evaluate(() => { /** @type {any} */ (window).__audio.pause(); });
  await ticksWithin(4000, 'interruption');

  // "Playing", but not moving.
  await set({ frozen: true });
  await page.clock.runFor(1500);
  await set({ frozen: false });
  await ticksWithin(4000, 'stall');

  // Refused until a tap: say so, and one tap anywhere is enough.
  await set({ refuseSound: true });
  await page.evaluate(() => { /** @type {any} */ (window).__audio.pause(); });
  await page.clock.runFor(3000);
  await expect(page.locator('#timerStatus')).toHaveText('Tap anywhere to turn the sound on');
  await set({ refuseSound: false });
  await page.locator('#timerPhase').click();
  await ticksWithin(3000, 'tap');
  await expect(page.locator('#timerStatus')).toHaveText('Screen stays on');
});

test('the browser can really play the file', async ({ page }) => {
  await page.clock.resume();
  await page.evaluate(() => { window.Audio = /** @type {any} */ (window).__NativeAudio; });
  await page.evaluate(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { /** @type {any} */ (window).__real = this; return play.call(this); };
  });
  await page.click(start);
  await expect.poll(() => page.evaluate(() => {
    const audio = /** @type {any} */ (window).__real;
    return audio.error ? `error ${audio.error.message}` : audio.currentTime > 1.5;
  }), { timeout: 20000 }).toBe(true);
  expect(await page.evaluate(() => /** @type {any} */ (window).__real.src.slice(0, 5))).toBe('blob:');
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
  const sounds = (await heard(page)).length;
  expect(after.released).toBe(1);
  await page.clock.runFor(10000);
  expect(await heard(page)).toHaveLength(sounds);
  await expect(page.locator('header')).toBeVisible();
});
