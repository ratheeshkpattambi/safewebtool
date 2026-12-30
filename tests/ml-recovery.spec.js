// @ts-check
import { test, expect } from '@playwright/test';

/**
 * AI tools must recover from a stuck or crashed worker without a page reload, and must
 * not leave the old one, with its model, in memory.
 */
test('a stuck or crashed AI worker is stopped, reported and replaced', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    /** @type {any[]} */
    const workers = [];
    Object.assign(window, { __workers: workers, Worker: class extends EventTarget {
      terminated = false;
      /** @type {any[]} */ sent = [];
      constructor() { super(); workers.push(this); }
      postMessage(/** @type {any} */ message) { this.sent.push(message); }
      terminate() { this.terminated = true; }
    } });
  });
  await page.goto('/ml');

  await page.evaluate(async () => {
    // @ts-ignore - served by the dev server
    const { runInference } = await import('/src/common/ml-loader.js');
    const w = /** @type {any} */ (window);
    w.__results = {};
    w.__progress = {};
    w.__run = (/** @type {string} */ name) => {
      runInference('text-generation', 'model', 'hi', { onProgress: (/** @type {any} */ p) => { (w.__progress[name] ??= []).push(p); } })
        .then((/** @type {any} */ r) => { w.__results[name] = r; }, (/** @type {Error} */ e) => { w.__results[name] = `failed: ${e.message}`; });
    };
    w.__reply = (/** @type {number} */ worker, /** @type {any} */ data) => w.__workers[worker].dispatchEvent(new MessageEvent('message', { data }));
    w.__run('slow');
  });
  const state = () => page.evaluate(() => {
    const w = /** @type {any} */ (window);
    return { results: w.__results, terminated: w.__workers.map((/** @type {any} */ x) => x.terminated) };
  });

  // A slow download that keeps reporting is left alone, however long it takes.
  for (let i = 0; i < 4; i += 1) {
    await page.clock.runFor(120000);
    await page.evaluate(() => /** @type {any} */ (window).__reply(0, { type: 'progress', progress: { status: 'progress' } }));
  }
  expect(await state()).toEqual({ results: {}, terminated: [false] });

  // Silence is not.
  await page.clock.runFor(181000);
  expect(await state()).toEqual({ results: { slow: 'failed: The AI model stopped responding. Please try again.' }, terminated: [true] });

  // The next try gets a fresh worker. A crash there is reported and cleaned up as well.
  await page.evaluate(() => /** @type {any} */ (window).__run('second'));
  await page.evaluate(() => /** @type {any} */ (window).__workers[1].dispatchEvent(new ErrorEvent('error', { message: 'out of memory' })));
  expect((await state()).results.second).toBe('failed: out of memory');
  expect((await state()).terminated).toEqual([true, true]);

  // Progress meant for one request does not move another one's bar.
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.__run('a');
    w.__run('b');
    const [a] = w.__workers[2].sent;
    w.__reply(2, { id: a.id, type: 'progress', progress: 1 });
    w.__reply(2, { id: a.id, type: 'result', result: 'ok' });
  });
  expect((await state()).results.a).toBe('ok');
  expect(await page.evaluate(() => /** @type {any} */ (window).__progress)).toEqual({ slow: Array(4).fill({ status: 'progress' }), a: [1] });
});

test('finished files are released when leaving a tool', async ({ page }) => {
  await page.addInitScript(() => {
    const open = new Set();
    const { createObjectURL, revokeObjectURL } = URL;
    URL.createObjectURL = (blob) => { const url = createObjectURL.call(URL, blob); open.add(url); return url; };
    URL.revokeObjectURL = (url) => { open.delete(url); revokeObjectURL.call(URL, url); };
    Object.assign(window, { __openUrls: open });
  });
  await page.goto('/image/compress-to-size');
  await page.locator('#fileInput').setInputFiles('tests/fixtures/card-qr.jpg');
  const openUrls = () => page.evaluate(() => /** @type {any} */ (window).__openUrls.size);
  for (let i = 0; i < 3; i += 1) {
    await page.click('#processBtn');
    await expect(page.locator('#downloadContainer a[download]')).toBeVisible();
    await expect(page.locator('#processBtn')).toBeEnabled();
  }
  expect(await openUrls()).toBe(1); // the latest result replaces the one before
  await page.evaluate(() => {
    window.history.pushState({}, '', '/image');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.locator('[data-tool-grid]')).toBeVisible();
  expect(await openUrls()).toBe(0);
});
