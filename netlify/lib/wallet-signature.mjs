/**
 * The signature Apple Wallet wants on a pass: a detached PKCS#7 signature over manifest.json.
 * Written by hand on node:crypto, because the usual library (node-forge) has open advisories.
 */
import { X509Certificate, createHash, createPrivateKey, sign } from 'node:crypto';
import { WALLET_ICONS } from '../../src/common/wallet-files.js';

const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  let size = Buffer.from([body.length]);
  if (body.length > 127) {
    const hex = body.length.toString(16);
    const bytes = Buffer.from(hex.length % 2 ? `0${hex}` : hex, 'hex');
    size = Buffer.concat([Buffer.from([0x80 | bytes.length]), bytes]);
  }
  return Buffer.concat([Buffer.from([tag]), size, body]);
};
const sequence = (...parts) => tlv(0x30, ...parts);
const set = (...parts) => tlv(0x31, ...parts);
const oid = (hex) => tlv(0x06, Buffer.from(hex, 'hex'));
const NULL = Buffer.from([5, 0]);
const ONE = Buffer.from([2, 1, 1]);
const DATA = oid('2a864886f70d010701');
const SIGNED_DATA = oid('2a864886f70d010702');
const SHA256 = sequence(oid('608648016503040201'), NULL);
const RSA = sequence(oid('2a864886f70d010101'), NULL);

/** Split DER into its top-level elements. */
function elements(der) {
  const found = [];
  for (let at = 0; at < der.length;) {
    let size = der[at + 1];
    let start = at + 2;
    if (size & 0x80) {
      const count = size & 0x7f;
      size = der.readUIntBE(start, count);
      start += count;
    }
    found.push({ tag: der[at], all: der.subarray(at, start + size), body: der.subarray(start, start + size) });
    at = start + size;
  }
  return found;
}

/** Names are read from the certificate, so they can never disagree with it. */
export function identifiers(certificates) {
  if (!certificates?.pass || !certificates?.apple) return null;
  const { subject } = new X509Certificate(Buffer.from(certificates.pass, 'base64'));
  const field = (name) => subject.match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1];
  const passTypeIdentifier = field('UID');
  const teamIdentifier = field('OU');
  return passTypeIdentifier && teamIdentifier ? { passTypeIdentifier, teamIdentifier } : null;
}

/**
 * A manifest is only names and fingerprints. Holding it to exactly these files keeps other
 * people's logos out of passes that carry our signature.
 */
export function isOurManifest(text) {
  try {
    const { 'pass.json': pass, ...icons } = JSON.parse(text);
    return text.length < 1000 && /^[0-9a-f]{40}$/.test(pass)
      && Object.keys(icons).length === Object.keys(WALLET_ICONS).length
      && Object.entries(WALLET_ICONS).every(([name, hash]) => icons[name] === hash);
  } catch {
    return false;
  }
}

/** @param {string} key - PKCS#8 private key, as PEM or as its base64 body on one line */
export function signManifest(manifest, certificates, key, now = new Date()) {
  const privateKey = key.includes('BEGIN')
    ? createPrivateKey(key.replace(/\\n/g, '\n'))
    : createPrivateKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'pkcs8' });
  const passDer = Buffer.from(certificates.pass, 'base64');
  const certificate = new X509Certificate(passDer);
  if (!certificate.checkPrivateKey(privateKey)) throw new Error('The key does not belong to the certificate.');

  const fields = elements(elements(elements(passDer)[0].body)[0].body);
  const from = fields[0].tag === 0xa0 ? 1 : 0; // skip the version
  const [serial, , issuer] = fields.slice(from);

  const time = tlv(0x17, Buffer.from(now.toISOString().replace(/^\d\d|[-:T]|\.\d+/g, ''))); // YYMMDDHHMMSSZ
  const attributes = [
    sequence(oid('2a864886f70d010903'), set(DATA)),
    sequence(oid('2a864886f70d010905'), set(time)),
    sequence(oid('2a864886f70d010904'), set(tlv(0x04, createHash('sha256').update(manifest).digest())))
  ].sort(Buffer.compare);
  const signature = sign('sha256', set(...attributes), privateKey);

  const signer = sequence(ONE, sequence(issuer.all, serial.all), SHA256, tlv(0xa0, ...attributes), RSA, tlv(0x04, signature));
  const signed = sequence(ONE, set(SHA256), sequence(DATA), tlv(0xa0, passDer, Buffer.from(certificates.apple, 'base64')), set(signer));
  return sequence(SIGNED_DATA, tlv(0xa0, signed));
}
