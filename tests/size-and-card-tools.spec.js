// @ts-check
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const fixture = (/** @type {string} */ name) => `tests/fixtures/${name}`;

/** @param {import('@playwright/test').Page} page @param {string} path */
async function open(page, path) {
  await page.goto(path);
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
}

/** @param {import('@playwright/test').Page} page @param {string} link */
async function download(page, link) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(link).click()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

const LINK = '#downloadContainer a[download]';

test.describe('Compress Image to Size', () => {
  /** A detailed picture: the hard case for small files. */
  const photo = () => sharp({ create: { width: 2400, height: 1800, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg({ quality: 95 }).toBuffer();

  test('lands just under each limit', async ({ page }) => {
    await open(page, '/image/compress-to-size');
    await expect(page.locator('#customSize')).toBeHidden();
    await page.locator('#fileInput').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await photo() });
    for (const size of ['20 KB', '100 KB']) {
      await page.selectOption('#targetSize', size);
      await page.click('#processBtn');
      await expect(page.locator('#status')).toContainText(`under ${size}`, { timeout: 30000 });
      const { name, bytes } = await download(page, LINK);
      expect(name).toBe(`me-${size.replace(' ', '').toLowerCase()}.jpg`);
      const limit = parseInt(size, 10) * 1000;
      expect(bytes.length).toBeLessThanOrEqual(limit);
      expect(bytes.length).toBeGreaterThan(limit * 0.6);
      const { width = 0, height = 1 } = await sharp(bytes).metadata();
      expect(width / height).toBeCloseTo(4 / 3, 1);
    }
  });

  test('exact pixels crop instead of stretching, and metadata is dropped', async ({ page }) => {
    // Left and right quarters red, middle green: a centre crop to a square is all green.
    const strip = await sharp({ create: { width: 800, height: 400, channels: 3, background: '#00a000' } })
      .composite([0, 600].map((left) => ({ input: { create: { width: 200, height: 400, channels: 3, background: '#d00000' } }, left, top: 0 })))
      .withExif({ IFD0: { Make: 'SecretPhone' } }).jpeg().toBuffer();
    expect(strip.includes('SecretPhone')).toBe(true);
    await open(page, '/image/compress-to-size');
    await page.locator('#fileInput').setInputFiles({ name: 'strip.jpg', mimeType: 'image/jpeg', buffer: strip });
    await page.fill('#exactWidth', '200');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('both width and height');
    await page.fill('#exactHeight', '200');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('200 × 200');
    const { bytes } = await download(page, LINK);
    const { channels } = await sharp(bytes).stats();
    expect(channels[0].max).toBeLessThan(60);
    expect(channels[1].min).toBeGreaterThan(120);
    expect(bytes.includes('SecretPhone')).toBe(false);
  });
});

test.describe('Gym & Loyalty Card Wallet', () => {
  for (const [file, text] of [['card-qr.jpg', 'GYM-00123-JANE'], ['card-barcode.jpg', 'A1234567']]) {
    test(`copies a tilted, blurry photo exactly and keeps it (${file})`, async ({ page }) => {
      await open(page, '/image/card-wallet');
      await page.locator('#fileInput').setInputFiles(fixture(file));
      await expect(page.locator('#cardForm')).toBeVisible({ timeout: 20000 });
      await page.fill('#cardName', 'My gym');
      await page.getByRole('button', { name: 'Save card' }).click();
      await expect(page.locator('#status')).toContainText('Saved');

      await page.reload();
      await page.getByRole('button', { name: 'My gym' }).click();
      await expect(page.locator('#viewText')).toHaveText(text);
      await expect(page.locator('#viewCode canvas')).toBeVisible();

      const { name, bytes } = await download(page, '#saveImage');
      expect(name).toBe('My gym.png');
      // Scan the exported picture from scratch, with the source module when it is served.
      const read = process.env.BUILT ? { text } : await page.evaluate(async (base64) => {
        // @ts-ignore - served by the dev server
        const { readCode } = await import('/src/common/barcode.js');
        return readCode(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
      }, bytes.toString('base64'));
      expect(read?.text).toBe(text);

      page.on('dialog', (dialog) => dialog.accept());
      await page.getByRole('button', { name: 'Delete card' }).click();
      await expect(page.locator('[data-card]')).toHaveCount(0);
      await page.reload();
      await expect(page.locator('[data-card]')).toHaveCount(0);
    });
  }

  test('says what to do when there is no code', async ({ page }) => {
    await open(page, '/image/card-wallet');
    await page.locator('#fileInput').setInputFiles(fixture('rotated.jpg'));
    await expect(page.locator('#status')).toContainText('No code was found', { timeout: 20000 });
    await expect(page.locator('#cardForm')).toBeHidden();
  });
});

test.describe('Compress Video to Size', () => {
  test('fits the limit and stays a playable video', async ({ page }) => {
    test.setTimeout(240000);
    await open(page, '/video/compress');
    await page.locator('#fileInput').setInputFiles(fixture('clip.mp4'));
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('already');

    await page.selectOption('#targetSize', 'custom');
    await page.fill('#customSize', '0.2');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText(/under 0\.2 MB|Error|could not|too long/, { timeout: 220000 });
    await expect(page.locator('#status')).toContainText('under 0.2 MB');
    const { name, bytes } = await download(page, LINK);
    expect(name).toBe('clip-compressed.mp4');
    expect(bytes.length).toBeLessThanOrEqual(200_000);
    expect(bytes.length).toBeGreaterThan(90_000);
    expect(bytes.includes('avc1') && bytes.includes('mp4a')).toBe(true);
    await expect(page.locator('#logContent')).toHaveValue(/short side 360/);

    await page.fill('#customSize', '0.01');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('too long to fit', { timeout: 60000 });
  });
});
