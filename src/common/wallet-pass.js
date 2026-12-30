/**
 * Apple Wallet passes, built in the browser. Only manifest.json (file names and SHA-1
 * fingerprints) goes to /api/wallet to be signed. The random serial number inside pass.json
 * means a card number cannot be guessed back from its fingerprint.
 */
import { zipSync } from 'fflate';
import { WALLET_ICONS } from './wallet-files.js';

const ENDPOINT = '/api/wallet';
/** ZXing name to Apple's name. The second group needs iOS 27. */
const ALWAYS = { QRCode: 'QR', QRCodeModel2: 'QR', PDF417: 'PDF417', Aztec: 'Aztec', AztecCode: 'Aztec', Code128: 'Code128' };
const SINCE_IOS_27 = { EAN13: 'EAN13', UPCA: 'EAN13', Code39: 'Code39', Code39Std: 'Code39', Codabar: 'Codabar', ITF: 'I2of5', ITF14: 'I2of5' };

/** The barcodes for pass.json in order of preference, or null if Wallet cannot show this code. */
export function walletBarcodes({ format, text, bytes }) {
  const make = (name, message, altText) => ({ format: `PKBarcodeFormat${name}`, message, messageEncoding: 'iso-8859-1', ...(altText && { altText }) });
  const readable = /^[\x20-\x7e]{1,40}$/.test(text) ? text : '';
  // Latin-1 keeps every byte as it is, whatever alphabet the code uses.
  if (['QR', 'PDF417', 'Aztec'].includes(ALWAYS[format])) return [make(ALWAYS[format], String.fromCharCode(...bytes), readable)];
  if (!readable) return null;
  if (ALWAYS[format]) return [make(ALWAYS[format], text, text)];
  if (!SINCE_IOS_27[format]) return null;
  // Older iPhones show the same number as Code 128 instead, which most scanners read too.
  return [make(SINCE_IOS_27[format], format === 'UPCA' ? text.padStart(13, '0') : text, text), make('Code128', text, text)];
}

/** @returns {Promise<{ passTypeIdentifier: string, teamIdentifier: string } | null>} null when signing is not set up */
export async function walletSigner() {
  try {
    const names = await (await fetch(ENDPOINT)).json();
    return names.passTypeIdentifier ? names : null;
  } catch {
    return null;
  }
}

/** @returns {Promise<Blob>} */
export async function makePass(card, signer) {
  const rgb = [1, 3, 5].map((at) => parseInt(card.color.slice(at, at + 2), 16));
  const ink = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 150 ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)';
  const barcodes = walletBarcodes(card);
  const pass = {
    formatVersion: 1,
    ...signer,
    organizationName: 'SafeWebTool',
    serialNumber: card.id,
    description: `${card.name} card`,
    backgroundColor: `rgb(${rgb.join(', ')})`,
    foregroundColor: ink,
    labelColor: ink,
    logoText: card.name,
    storeCard: { backFields: [{ key: 'about', label: 'About this card', value: 'Made by you from your own card with safewebtool.com. Not issued by the business named on it.' }] },
    barcodes,
    barcode: barcodes.at(-1)
  };
  const files = { 'pass.json': new TextEncoder().encode(JSON.stringify(pass)) };
  await Promise.all(Object.keys(WALLET_ICONS).map(async (name) => {
    const response = await fetch(`/wallet/${name}`);
    if (!response.ok) throw new Error('The card could not be prepared. Please try again.');
    files[name] = new Uint8Array(await response.arrayBuffer());
  }));
  const manifest = JSON.stringify(Object.fromEntries(await Promise.all(Object.entries(files).map(async ([name, bytes]) =>
    [name, Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('')]))));

  const response = await fetch(ENDPOINT, { method: 'POST', body: manifest });
  if (!response.ok) throw new Error(response.status === 429 ? 'Too many cards at once. Wait a minute and try again.' : 'The card could not be signed for Apple Wallet. Please try again.');
  files['manifest.json'] = new TextEncoder().encode(manifest);
  files.signature = new Uint8Array(await response.arrayBuffer());
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/vnd.apple.pkpass' });
}
