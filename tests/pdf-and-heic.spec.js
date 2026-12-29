// @ts-check
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';

/** Real conversions on small fixtures. Every assertion is on the produced file. */
const fixture = (/** @type {string} */ name) => `tests/fixtures/${name}`;

/** @param {import('@playwright/test').Page} page @param {string} path */
async function open(page, path) {
  await page.goto(path);
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
}

/** @param {import('@playwright/test').Page} page @param {import('@playwright/test').Locator} link */
async function download(page, link) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

test.describe('HEIC to JPG', () => {
  test('converts a HEIC photo to a real JPG with the right pixels', async ({ page }) => {
    await open(page, '/image/heic-to-jpg');
    await page.locator('#fileInput').setInputFiles(fixture('sample.heic'));
    await page.locator('#processBtn').click();
    const link = page.locator('#downloadContainer a[download]');
    await expect(link).toHaveAttribute('download', 'sample.jpg', { timeout: 30000 });

    const image = await link.evaluate(async (/** @type {HTMLAnchorElement} */ a) => {
      const bitmap = await createImageBitmap(await (await fetch(a.href)).blob());
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
      ctx.drawImage(bitmap, 0, 0);
      return { width: bitmap.width, height: bitmap.height, corner: [...ctx.getImageData(20, 20, 1, 1).data], far: [...ctx.getImageData(300, 220, 1, 1).data] };
    });
    expect([image.width, image.height]).toEqual([320, 240]);
    expect(image.corner[0]).toBeGreaterThan(180); // red corner
    expect(image.far[2]).toBeGreaterThan(160);    // blue background

    const { bytes } = await download(page, link);
    expect([...bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
  });

  test('several photos download as a ZIP, and same-named photos are both kept', async ({ page }) => {
    await open(page, '/image/heic-to-jpg');
    const buffer = readFileSync(fixture('sample.heic'));
    // An empty type is what Windows and Android report for .heic.
    await page.locator('#fileInput').setInputFiles([1, 2].map(() => ({ name: 'IMG_1.heic', mimeType: '', buffer })));
    await page.locator('#processBtn').click();
    const { bytes } = await download(page, page.locator('#downloadAllBtn'));
    expect(Object.keys(unzipSync(new Uint8Array(bytes))).sort()).toEqual(['IMG_1-2.jpg', 'IMG_1.jpg']);
  });

  test('a file that is not HEIC is skipped with a reason', async ({ page }) => {
    await open(page, '/image/heic-to-jpg');
    await page.locator('#fileInput').setInputFiles(fixture('rotated.jpg'));
    await expect(page.locator('#logContent')).toHaveValue(/Skipped rotated\.jpg/);
    await expect(page.locator('#processBtn')).toBeDisabled();
  });
});

test.describe('JPG to PDF', () => {
  test('mixes HEIC and JPG, and turns a rotated phone photo upright', async ({ page }) => {
    await open(page, '/pdf/jpg-to-pdf');
    await page.locator('#fileInput').setInputFiles([fixture('sample.heic'), fixture('rotated.jpg')]);
    await page.locator('#pageSize').selectOption('fit');
    await page.locator('#processBtn').click();
    const { name, bytes } = await download(page, page.locator('#downloadContainer a[download]'));
    expect(name).toBe('images.pdf');
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPages().map((p) => [p.getWidth(), p.getHeight()])).toEqual([[240, 180], [180, 240]]);
  });

  test('A4 pages follow each image, and order can be changed', async ({ page }) => {
    await open(page, '/pdf/jpg-to-pdf');
    await page.locator('#fileInput').setInputFiles([fixture('sample.heic'), fixture('rotated.jpg')]);
    await page.getByRole('button', { name: 'Move rotated.jpg up' }).click();
    await page.locator('#processBtn').click();
    const { bytes } = await download(page, page.locator('#downloadContainer a[download]'));
    const pages = (await PDFDocument.load(bytes)).getPages();
    expect(pages[0].getHeight()).toBeGreaterThan(pages[0].getWidth());
    expect(pages[1].getWidth()).toBeGreaterThan(pages[1].getHeight());
  });
});

test.describe('Merge PDF', () => {
  test('joins files in the chosen order', async ({ page }) => {
    await open(page, '/pdf/merge');
    await page.locator('#fileInput').setInputFiles(fixture('two-pages.pdf'));
    await expect(page.locator('#fileList li')).toHaveCount(1);
    await expect(page.locator('#processBtn')).toBeDisabled();
    await page.locator('#fileInput').setInputFiles(fixture('one-page.pdf'));
    await page.getByRole('button', { name: 'Move one-page.pdf up' }).click();
    await page.locator('#processBtn').click();
    const { name, bytes } = await download(page, page.locator('#downloadContainer a[download]'));
    expect(name).toBe('merged.pdf');
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPages().map((p) => p.getWidth())).toEqual([400, 300, 300]);
  });

  test('a locked PDF and a fake PDF are refused with a reason', async ({ page }) => {
    await open(page, '/pdf/merge');
    await page.locator('#fileInput').setInputFiles([
      { name: 'locked.pdf', mimeType: 'application/pdf', buffer: readFileSync(fixture('locked.pdf')) },
      { name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') }
    ]);
    await expect(page.locator('#logContent')).toHaveValue(/locked\.pdf: it is password-protected/);
    await expect(page.locator('#logContent')).toHaveValue(/fake\.pdf: it is not a valid PDF/);
    await expect(page.locator('#fileList li')).toHaveCount(0);
  });
});
