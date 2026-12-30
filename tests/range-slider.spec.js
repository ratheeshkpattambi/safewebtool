// @ts-check
import { test, expect, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/**
 * Drags the start and end handles with real touch events. Video Trim and Reverse listened
 * for mouse events only, so on a phone the handles did not move at all.
 */
// Has no duration in its header, like every browser recording, so it covers that case too.
const SAMPLE = fileURLToPath(new URL('./fixtures/sample.webm', import.meta.url));
const { viewport, userAgent } = devices['Pixel 5'];
test.use({ viewport, userAgent, hasTouch: true, isMobile: true });

const sliders = [
  { route: '/video/trim', track: '#trim-slider' },
  { route: '/video/reverse', track: '#reverse-slider' },
  { route: '/video/gif', track: '#trimTrack' },
];

for (const { route, track } of sliders) {
  test(`${route} handles follow a finger`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'touch events are sent through the Chromium debugger');
    await page.goto(route);
    await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
    await page.setInputFiles('#fileInput', SAMPLE);

    const handles = page.locator(`${track} [data-range-handle]`);
    await expect(handles).toHaveCount(2);
    /** Handle centres as fractions of the track. */
    const positions = () => page.locator(track).evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return [...el.querySelectorAll('[data-range-handle]')].map((handle) => {
        const box = handle.getBoundingClientRect();
        return (box.left + box.width / 2 - rect.left) / rect.width;
      });
    });
    await expect.poll(async () => (await positions())[1]).toBeGreaterThan(0.95);
    await page.locator(track).evaluate((el) => el.scrollIntoView({ block: 'center' }));

    const cdp = await page.context().newCDPSession(page);
    const swipe = async (/** @type {number} */ from, /** @type {number} */ to) => {
      const box = await page.locator(track).boundingBox();
      if (!box) throw new Error('slider not visible');
      // 12px below centre: a fingertip is rarely exactly on the dot.
      const y = box.y + box.height / 2 + 12;
      const x = (/** @type {number} */ f) => box.x + box.width * f;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x(from), y }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x(from + ((to - from) * i) / 8), y }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };

    await swipe(0, 0.3);
    expect((await positions())[0]).toBeCloseTo(0.3, 1);
    await swipe(1, 0.7);
    const [start, end] = await positions();
    expect(start).toBeCloseTo(0.3, 1);
    expect(end).toBeCloseTo(0.7, 1);

    // Dragging one handle past the other must stop, not cross.
    await swipe(start, 1);
    const crossed = await positions();
    expect(crossed[0]).toBeLessThan(crossed[1]);
  });
}
