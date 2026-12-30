// @ts-check
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { PDFDocument, PDFRawStream } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

/** Every check is on the PDF that comes out, not on what the page says about it. */
const fixture = (/** @type {string} */ name) => `tests/fixtures/${name}`;

/** @param {import('@playwright/test').Page} page @param {string} path @param {string} file */
async function open(page, path, file) {
  await page.goto(path);
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
  await page.locator('#fileInput').setInputFiles(fixture(file));
}

/** @param {import('@playwright/test').Page} page */
async function result(page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#downloadContainer a[download]').click()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

/** @param {Buffer} bytes */
async function textOf(bytes) {
  const pdf = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  let text = '';
  for (let i = 1; i <= pdf.numPages; i += 1) {
    text += (await (await pdf.getPage(i)).getTextContent()).items.map((item) => ('str' in item ? item.str : '')).join(' ');
  }
  return text;
}

/** The pictures inside a PDF, in page order. @param {Buffer} bytes */
async function picturesOf(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.context.enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter((object) => object instanceof PDFRawStream && String(object.dict).includes('/DCTDecode'))
    .map((object) => Buffer.from(/** @type {PDFRawStream} */ (object).contents));
}

test.describe('Compress PDF', () => {
  test('gets under the limit by shrinking photos, and keeps the text', async ({ page }) => {
    await open(page, '/pdf/compress', 'photo-report.pdf');
    await page.selectOption('#targetSize', '200 KB');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('under 200 KB', { timeout: 60000 });
    await expect(page.locator('#status')).toContainText('can still be selected');
    const { name, bytes } = await result(page);
    expect(name).toBe('photo-report-compressed.pdf');
    expect(bytes.length).toBeLessThanOrEqual(200_000);
    expect(await textOf(bytes)).toContain('Quarterly report searchable text');
  });

  test('turns pages into pictures only when needed, and says so', async ({ page }) => {
    await open(page, '/pdf/compress', 'photo-report.pdf');
    await page.selectOption('#targetSize', 'custom');
    await page.fill('#customSize', '25');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('pages are now pictures', { timeout: 60000 });
    const { bytes } = await result(page);
    expect((await PDFDocument.load(bytes)).getPage(0).getSize()).toEqual({ width: 595, height: 842 });
    expect(await textOf(bytes)).toBe('');
  });

  test('never does that when it is switched off', async ({ page }) => {
    await open(page, '/pdf/compress', 'photo-report.pdf');
    await page.selectOption('#targetSize', 'custom');
    await page.fill('#customSize', '5');
    await page.uncheck('#allowPictures');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('over 5 KB', { timeout: 60000 });
    expect(await textOf((await result(page)).bytes)).toContain('searchable');
  });

  test('explains a small file, a locked file and a wrong file', async ({ page }) => {
    await open(page, '/pdf/compress', 'one-page.pdf');
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('already');
    await page.locator('#fileInput').setInputFiles(fixture('locked.pdf'));
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('password-protected');
    await page.locator('#fileInput').setInputFiles(fixture('sample.gif'));
    await expect(page.locator('#status')).toContainText('not a file this tool can open');
  });
});

test.describe('Redact PDF', () => {
  test('removes the marked text for good, on every page', async ({ page }) => {
    await open(page, '/pdf/redact', 'statement.pdf');
    await expect(page.locator('#viewer')).toContainText('Page 1 of 2');
    await page.fill('#findText', 'jane example');
    await page.getByRole('button', { name: 'Mark all' }).click();
    await expect(page.locator('#boxCount')).toHaveText('2 boxes on 2 pages');

    // And one by hand, over the account number line.
    const overlay = page.locator('[data-overlay]');
    await overlay.scrollIntoViewIfNeeded();
    const box = await overlay.boundingBox();
    if (!box) throw new Error('no page');
    const at = (/** @type {number} */ x, /** @type {number} */ y) => /** @type {[number, number]} */ ([box.x + (x / 595) * box.width, box.y + ((842 - y) / 842) * box.height]);
    await page.mouse.move(...at(68, 756));
    await page.mouse.down();
    await page.mouse.move(...at(200, 745));
    await page.mouse.move(...at(330, 734));
    await page.mouse.up();
    await expect(page.locator('#boxCount')).toHaveText('3 boxes on 2 pages');

    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('Done', { timeout: 60000 });
    const { name, bytes } = await result(page);
    expect(name).toBe('redacted.pdf');
    expect(await textOf(bytes)).toBe('');

    // Look for the secrets in the raw file and in everything packed inside it.
    const doc = await PDFDocument.load(bytes);
    const parts = [bytes, ...doc.context.enumerateIndirectObjects().map(([, object]) => {
      if (!(object instanceof PDFRawStream)) return Buffer.from(String(object));
      try { return inflateSync(object.contents); } catch { return Buffer.from(object.contents); }
    })].map((part) => part.toString('latin1'));
    for (const secret of ['Jane', 'Example', '4111', 'Statement']) {
      expect(parts.some((part) => part.includes(secret)), secret).toBe(false);
    }

    // The boxes are solid, and the line that was not marked is still readable.
    const [first] = await picturesOf(bytes);
    const { width = 0, height = 0 } = await sharp(first).metadata();
    const region = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => sharp(first).greyscale().extract({
      left: Math.round((x / 595) * width), top: Math.round(((842 - y - h) / 842) * height), width: Math.round((w / 595) * width), height: Math.round((h / 842) * height)
    }).toBuffer().then((cut) => sharp(cut).stats()); // stats() alone would measure the whole page
    expect((await region(180, 767, 60, 10)).channels[0].max, 'name').toBeLessThan(25);
    expect((await region(80, 738, 240, 14)).channels[0].max, 'account number').toBeLessThan(25);
    const kept = (await region(72, 706, 150, 16)).channels[0];
    expect(kept.min).toBeLessThan(80);
    expect(kept.mean).toBeGreaterThan(180);
  });

  test('boxes can be removed and undone', async ({ page }) => {
    await open(page, '/pdf/redact', 'statement.pdf');
    await expect(page.locator('#viewer')).toContainText('Page 1 of 2');
    await expect(page.locator('#processBtn')).toBeDisabled();
    await page.fill('#findText', 'jane');
    await page.getByRole('button', { name: 'Mark all' }).click();
    await page.getByRole('button', { name: 'Remove this box' }).click();
    await expect(page.locator('#boxCount')).toHaveText('1 box on 1 page');
    await page.fill('#findText', 'account');
    await page.getByRole('button', { name: 'Mark all' }).click();
    await expect(page.locator('#boxCount')).toHaveText('3 boxes on 2 pages');
    await page.click('#undoBtn');
    await expect(page.locator('#boxCount')).toHaveText('1 box on 1 page');
    await page.fill('#findText', 'nobody');
    await page.getByRole('button', { name: 'Mark all' }).click();
    await expect(page.locator('#status')).toContainText('No match');
  });
});

test.describe('Sign PDF', () => {
  for (const file of ['statement.pdf', 'sideways.pdf']) {
    test(`a drawn signature lands where it was put (${file})`, async ({ page }) => {
      test.skip(Boolean(process.env.BUILT), 'reads the result with a source module');
      await open(page, '/pdf/sign', file);
      await expect(page.locator('#editor')).toBeVisible();
      const pad = page.locator('#pad');
      await pad.scrollIntoViewIfNeeded();
      const box = await pad.boundingBox();
      if (!box) throw new Error('no pad');
      await page.mouse.move(box.x + 30, box.y + 120);
      await page.mouse.down();
      for (const [x, y] of [[60, 40], [90, 130], [130, 50], [170, 120], [220, 70]]) await page.mouse.move(box.x + x, box.y + y, { steps: 4 });
      await page.mouse.up();
      await page.click('#addSignature');

      const item = page.locator('[data-item="Signature"]');
      await expect(item).toBeVisible();
      await item.press('Shift+ArrowLeft');
      await item.press('Shift+ArrowLeft');
      await item.press('Shift+ArrowDown');
      const wanted = await item.evaluate((el) => [el.style.left, el.style.top, el.style.width, el.style.height].map((v) => parseFloat(v) / 100));

      await page.click('#processBtn');
      await expect(page.locator('#status')).toContainText('Done');
      const { name, bytes } = await result(page);
      expect(name).toBe(file.replace('.pdf', '-signed.pdf'));
      expect(await textOf(bytes)).toContain('Jane Example');

      // Draw the saved page with the site's own renderer and find the blue ink on it.
      const found = await page.evaluate(async (base64) => {
        // @ts-ignore - served by the dev server
        const { openPdf, renderPage } = await import('/src/common/pdf-document.js');
        const { pdf } = await openPdf(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer);
        const canvas = await renderPage(await pdf.getPage(1), 2);
        const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        let [l, t, r, b] = [1, 1, 0, 0];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 2] - data[i] < 30) continue;
          const x = ((i / 4) % width) / width;
          const y = Math.floor(i / 4 / width) / height;
          l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
        }
        return [l, t, r - l, b - t];
      }, bytes.toString('base64'));
      found.forEach((value, i) => expect(Math.abs(value - wanted[i]), `side ${i}`).toBeLessThan(0.015));
    });
  }

  test('typed names, photos of signatures, dates and text', async ({ page }) => {
    await open(page, '/pdf/sign', 'statement.pdf');
    await expect(page.locator('#editor')).toBeVisible();
    await page.click('#addSignature');
    await expect(page.locator('#status')).toContainText('Draw your signature');

    await page.getByRole('tab', { name: 'Type' }).click();
    await page.fill('#typedName', 'Jane Example');
    await page.click('#addSignature');
    await page.click('#addDate');
    await page.fill('#extraText', 'JE');
    await page.getByRole('button', { name: 'Add text' }).click();

    // Blue ink on grey, unevenly lit paper, as a phone would see it.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><defs><linearGradient id="g"><stop offset="0" stop-color="#d8d4cc"/><stop offset="1" stop-color="#bdb9b1"/></linearGradient></defs><rect width="900" height="500" fill="url(#g)"/><path d="M200 300 C300 100 350 400 450 250 S600 200 700 300" fill="none" stroke="#1a2a6c" stroke-width="9"/></svg>`;
    await page.getByRole('tab', { name: 'Photo' }).click();
    await page.locator('#signaturePhoto').setInputFiles({ name: 'sig.png', mimeType: 'image/png', buffer: await sharp(Buffer.from(svg)).png().toBuffer() });
    await page.click('#addSignature');
    await expect(page.locator('[data-item]')).toHaveCount(4);

    // The paper is gone: the picture is cut to the ink, and most of it is see-through.
    const photo = await page.locator('[data-item] img').last().getAttribute('src');
    const { data, info } = await sharp(Buffer.from(String(photo).split(',')[1], 'base64')).raw().toBuffer({ resolveWithObject: true });
    expect(info.width).toBeLessThan(620);
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 10) clear += 1;
    expect(clear / (data.length / 4)).toBeGreaterThan(0.8);

    await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(1);
    await page.locator('[data-item="JE"]').focus();
    await page.getByRole('button', { name: 'Remove JE' }).click();
    await expect(page.locator('[data-item]')).toHaveCount(3);
    await page.click('#processBtn');
    await expect(page.locator('#status')).toContainText('Done');
  });
});
