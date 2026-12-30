// @ts-check
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import sharp from 'sharp';

/** The small tools, used the way a visitor uses them. Every check is on the real output. */

/** @param {import('@playwright/test').Page} page @param {string} path */
async function open(page, path) {
  await page.goto(path);
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
}

/** @param {import('@playwright/test').Page} page @param {string} button */
async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(button).click()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

/** 200 × 100: left half red, right half blue. */
const picture = () => sharp({ create: { width: 200, height: 100, channels: 3, background: '#0000ff' } })
  .composite([{ input: { create: { width: 100, height: 100, channels: 3, background: '#ff0000' } }, left: 0, top: 0 }])
  .png().toBuffer();

/** @param {Buffer} bytes @param {number} left @param {number} top */
async function colourAt(bytes, left, top) {
  const [r, , b] = await sharp(bytes).removeAlpha().extract({ left, top, width: 1, height: 1 }).raw().toBuffer();
  return r > b ? 'red' : 'blue';
}

test.describe('Image Rotator', () => {
  for (const [button, width, height, topLeft] of /** @type {[string, number, number, string][]} */ ([
    ['#rotateCwBtn', 100, 200, 'red'], ['#rotateCcwBtn', 100, 200, 'blue'], ['#rotate180Btn', 200, 100, 'blue'],
    ['#flipHBtn', 200, 100, 'blue'], ['#flipVBtn', 200, 100, 'red']
  ])) {
    test(button, async ({ page }) => {
      await open(page, '/image/rotate');
      await page.locator('#fileInput').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: await picture() });
      await expect(page.locator('#preview')).toBeVisible();
      await page.click(button);
      await page.click('#processBtn');
      const { name, bytes } = await download(page, '#downloadContainer a[download]');
      expect(name).toBe('me_rotated.png');
      expect(await sharp(bytes).metadata()).toMatchObject({ width, height, format: 'png' });
      expect(await colourAt(bytes, 5, 5)).toBe(topLeft);
    });
  }
});

test('Image Format Converter makes a real JPG and PNG', async ({ page }) => {
  await open(page, '/image/convert');
  await page.locator('#fileInput').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: await picture() });
  await expect(page.locator('#preview')).toBeVisible();
  for (const [mime, format] of [['image/jpeg', 'jpeg'], ['image/png', 'png']]) {
    await page.selectOption('#formatSelect', mime);
    await page.click('#processBtn');
    await expect(page.locator('#logContent')).toHaveValue(new RegExp(`After: .*\\(${mime}\\)`));
    const { bytes } = await download(page, '#downloadContainer a[download]');
    expect(await sharp(bytes).metadata()).toMatchObject({ width: 200, height: 100, format });
    expect(await colourAt(bytes, 20, 50)).toBe('red');
  }
});

test('Base64 goes there and back, with accents and emoji', async ({ page }) => {
  await open(page, '/text/base64');
  const text = 'Grüße 👋 from Hayward';
  await page.fill('#inputText', text);
  await page.click('#encodeBtn');
  const encoded = Buffer.from(text).toString('base64');
  await expect(page.locator('#outputText')).toHaveValue(encoded);
  await page.fill('#inputText', encoded);
  await page.click('#decodeBtn');
  await expect(page.locator('#outputText')).toHaveValue(text);
  await page.fill('#inputText', '%%%');
  await page.click('#decodeBtn');
  await expect(page.locator('#logContent')).toHaveValue(/Invalid Base64/);
});

test('URL encoder goes there and back', async ({ page }) => {
  await open(page, '/text/url-encode');
  await page.fill('#inputText', 'a b&c=é/?');
  await page.click('#encodeBtn');
  await expect(page.locator('#outputText')).toHaveValue('a%20b%26c%3D%C3%A9%2F%3F');
  await page.fill('#inputText', 'a%20b%26c');
  await page.click('#decodeBtn');
  await expect(page.locator('#outputText')).toHaveValue('a b&c');
});

test('Word counter counts', async ({ page }) => {
  await open(page, '/text/word-count');
  await page.fill('#inputText', 'One two three. Four!\n\nFive six?');
  for (const [id, value] of [['statWords', '6'], ['statSentences', '3'], ['statParagraphs', '2'], ['statChars', '31']]) {
    await expect(page.locator(`#${id}`)).toHaveText(value);
  }
});

test('Remove Extra Spaces cleans the text', async ({ page }) => {
  await open(page, '/text/remove-extra-spaces');
  await page.fill('#inputText', 'one   two     three');
  await page.click('#removeSpacesBtn');
  await expect(page.locator('#outputText')).toHaveValue('one two three');
});

test('Text editor counts and saves', async ({ page }) => {
  await open(page, '/text/editor');
  await page.fill('#editor', 'hello brave new world');
  await expect(page.locator('#wordCount')).toHaveText('4');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /download/i }).click()]);
  expect(readFileSync(await file.path(), 'utf8')).toBe('hello brave new world');
});

test('JSON formatter formats, minifies, converts and reports mistakes', async ({ page }) => {
  await open(page, '/text/json-formatter');
  await page.fill('#jsonInput', '[{"a":1,"b":"x"}]');
  await page.click('#formatBtn');
  await expect(page.locator('#jsonOutput')).toContainText('"a": 1');
  await page.click('#minifyBtn');
  await expect(page.locator('#jsonOutput')).toHaveText('[{"a":1,"b":"x"}]');
  for (const [format, expected] of [['#formatCsv', /"a","b"\s+"1","x"/], ['#formatYaml', /a: 1/], ['#formatXml', /<a type="number">1<\/a>/]]) {
    await page.locator(String(format)).check();
    await page.click('#convertBtn');
    await expect(page.locator('#jsonOutput')).toHaveText(/** @type {RegExp} */ (expected));
  }

  // Values that look like something else in YAML must come back exactly as they were.
  const tricky = [{ empty: '', star: '* x', bracket: '[x', date: '2026-01-01', quote: 'it\'s: "x"', deep: { b: [1, null, true] } }];
  await page.fill('#jsonInput', JSON.stringify(tricky));
  await page.locator('#formatYaml').check();
  await page.click('#convertBtn');
  await expect(page.locator('#jsonStatus')).toHaveText('Converted to YAML');
  expect(yaml.load(await page.locator('#jsonOutput').innerText())).toEqual(tricky);

  await page.fill('#jsonInput', '{"a":');
  await page.click('#validateBtn');
  await expect(page.locator('#errorContainer')).toBeVisible();
});

test('YAML validator reads YAML and reports mistakes', async ({ page }) => {
  await open(page, '/text/yaml');
  await page.fill('#yamlInput', 'name: gym\nitems:\n  - one\n  - two');
  await expect(page.locator('#yamlStatus')).toHaveText('Valid YAML');
  await expect(page.locator('#jsonOutput')).toContainText('gym');
  await page.fill('#yamlInput', 'a: [1, 2');
  await expect(page.locator('#yamlStatus')).toHaveText('Error');
  await expect(page.locator('#errorContainer')).toBeVisible();
});
