// @ts-check
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { WALLET_ICONS } from '../src/common/wallet-files.js';
import { identifiers, isOurManifest, signManifest } from '../netlify/lib/wallet-signature.mjs';

/** A stand-in for Apple's authority and our certificate, so the real signer runs in the test. */
const dir = mkdtempSync(join(tmpdir(), 'wallet-'));
const openssl = (/** @type {string[]} */ ...args) => execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' });
/** @type {{ pass: string, apple: string }} */ let certificates;
let key = '';

test.beforeAll(() => {
  openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.pem', '-subj', '/CN=Test Authority', '-days', '30');
  openssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'key.pem', '-out', 'req.pem', '-subj', '/UID=pass.com.example.card/CN=Pass Type ID/OU=TEAM123456/O=Example');
  openssl('x509', '-req', '-in', 'req.pem', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'pass.pem', '-days', '30');
  const der = (/** @type {string} */ name) => openssl('x509', '-in', name, '-outform', 'DER').toString('base64');
  certificates = { pass: der('pass.pem'), apple: der('ca.pem') };
  key = openssl('pkcs8', '-topk8', '-nocrypt', '-in', 'key.pem', '-outform', 'DER').toString('base64');
});

test('the signer only signs our own kind of pass', () => {
  const good = { 'pass.json': 'a'.repeat(40), ...WALLET_ICONS };
  expect(isOurManifest(JSON.stringify(good))).toBe(true);
  for (const bad of [{ ...good, 'logo.png': 'b'.repeat(40) }, { ...good, 'icon.png': 'b'.repeat(40) }, { ...good, 'pass.json': 'GYM' }, null]) {
    expect(isOurManifest(JSON.stringify(bad))).toBe(false);
  }
  for (const [name, hash] of Object.entries(WALLET_ICONS)) {
    expect(createHash('sha1').update(readFileSync(`public/wallet/${name}`)).digest('hex')).toBe(hash);
  }
  expect(identifiers({ pass: '', apple: '' })).toBeNull();
});

for (const [photo, format, text] of [['card-qr.jpg', 'PKBarcodeFormatQR', 'GYM-00123-JANE'], ['card-barcode.jpg', null, 'A1234567']]) {
  test(`makes a signed pass and sends only fingerprints (${photo})`, async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'iPhone' }));
    /** @type {string[]} */ const sent = [];
    page.on('request', (request) => { if (request.method() === 'POST') sent.push(request.postData() || ''); });
    await page.route('**/api/wallet', (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: identifiers(certificates) });
      const manifest = route.request().postData() || '';
      return isOurManifest(manifest) ? route.fulfill({ body: signManifest(manifest, certificates, key) }) : route.fulfill({ status: 400 });
    });
    await page.goto('/image/card-wallet');
    await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
    await page.locator('#fileInput').setInputFiles(`tests/fixtures/${photo}`);
    await expect(page.locator('#cardForm')).toBeVisible({ timeout: 20000 });
    await page.fill('#cardName', 'Gym Zürich');
    await page.getByRole('button', { name: 'Save card' }).click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to Apple Wallet' }).click()]);
    const files = unzipSync(readFileSync(await file.path()));

    const pass = JSON.parse(new TextDecoder().decode(files['pass.json']));
    expect(pass).toMatchObject({ passTypeIdentifier: 'pass.com.example.card', teamIdentifier: 'TEAM123456', logoText: 'Gym Zürich' });
    expect(pass.barcodes[0].message).toBe(text);
    if (format) expect(pass.barcodes[0].format).toBe(format);
    expect(Object.keys(files).sort()).toEqual(['icon.png', 'icon@2x.png', 'icon@3x.png', 'manifest.json', 'pass.json', 'signature']);
    const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']));
    for (const [name, hash] of Object.entries(manifest)) expect(createHash('sha1').update(files[name]).digest('hex')).toBe(hash);

    // OpenSSL, not our own code, decides whether the signature is good.
    writeFileSync(join(dir, 'manifest.json'), files['manifest.json']);
    writeFileSync(join(dir, 'signature'), files.signature);
    const verify = () => openssl('smime', '-verify', '-binary', '-inform', 'DER', '-in', 'signature', '-content', 'manifest.json', '-CAfile', 'ca.pem', '-purpose', 'any');
    verify();
    writeFileSync(join(dir, 'manifest.json'), '{}');
    expect(verify).toThrow();

    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toMatch(/gym|jane|1234567|rich/i);
  });
}

test('without a certificate the button stays away', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'iPhone' }));
  await page.route('**/api/wallet', (route) => route.fulfill({ json: {} }));
  await page.goto('/image/card-wallet');
  await page.locator('#fileInput').setInputFiles('tests/fixtures/card-qr.jpg');
  await expect(page.locator('#cardForm')).toBeVisible({ timeout: 20000 });
  await page.fill('#cardName', 'Gym');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(page.locator('#viewCode canvas')).toBeVisible();
  await expect(page.locator('#addToWallet')).toBeHidden();
});
