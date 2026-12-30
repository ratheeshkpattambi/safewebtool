/**
 * Signs Apple Wallet passes. The only server code on the site, needed because Apple requires
 * a signature made with a private key. It is sent fingerprints, never the card: no name, no
 * number, no photo. Nothing is stored or logged.
 */
import certificates from '../wallet-certificates.json' with { type: 'json' };
import { identifiers, isOurManifest, signManifest } from '../lib/wallet-signature.mjs';

export const config = {
  path: '/api/wallet',
  method: ['GET', 'POST'],
  rateLimit: { windowSize: 60, windowLimit: 20, aggregateBy: ['ip', 'domain'] }
};

const plain = (status, text) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } });

export default async function wallet(request) {
  const key = process.env.APPLE_PASS_KEY;
  const names = key && identifiers(certificates);
  if (request.method === 'GET') return Response.json(names || {}, { headers: { 'Cache-Control': 'no-store' } });
  if (!names) return plain(503, 'Not set up');
  if (request.headers.get('origin') !== new URL(request.url).origin) return plain(403, 'Not allowed');
  const manifest = await request.text();
  if (!isOurManifest(manifest)) return plain(400, 'Not a valid manifest');
  return new Response(signManifest(manifest, certificates, key), {
    headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }
  });
}
