// @ts-check
import { test, expect } from '@playwright/test';
import sharp from 'sharp';

/** Tools that fetch an engine from a CDN, used for real. Needs the internet. */
const READY = '.tool-container[data-tool-ready="true"]';

test('Image to Text reads a printed line', async ({ page }) => {
  test.setTimeout(180000);
  const sign = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="200"><rect width="900" height="200" fill="#fff"/><text x="40" y="125" font-family="Arial, DejaVu Sans, sans-serif" font-size="72">HELLO WORLD 2026</text></svg>')).png().toBuffer();
  await page.goto('/ml/image2text');
  await expect(page.locator(READY)).toBeVisible();
  await page.locator('#fileInput').setInputFiles({ name: 'sign.png', mimeType: 'image/png', buffer: sign });
  await page.click('#processBtn');
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.tool-container textarea:not(#logContent), .tool-container pre, #outputContainer')]
    .map((element) => /** @type {HTMLTextAreaElement} */ (element).value ?? element.textContent).join(' ')), { timeout: 150000 }).toMatch(/HELLO WORLD/i);
});

test('Face Detection starts its engine and gives an answer', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/ml/face_detect');
  await expect(page.locator(READY)).toBeVisible();
  const blank = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#88aacc' } }).png().toBuffer();
  await page.locator('#fileInput').setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: blank });
  await page.click('#processBtn');
  await expect(page.locator('#logContent')).toHaveValue(/No faces detected|Detected 0/, { timeout: 90000 });
});

test('LaTeX to PDF makes a real PDF', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/text/latex-pdf');
  await expect(page.locator(READY)).toBeVisible();
  await page.click('#processBtn');
  const link = page.locator('#downloadContainer a[download]');
  await expect(link).toBeVisible({ timeout: 200000 });
  const start = await link.evaluate(async (a) => (await (await fetch(/** @type {HTMLAnchorElement} */ (a).href)).text()).slice(0, 5));
  expect(start).toBe('%PDF-');
});
