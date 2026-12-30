/**
 * Reading and drawing barcodes and QR codes with ZXing (WebAssembly, about 1.4 MB, from
 * our own site). Loaded on first use.
 */
import wasmUrl from 'zxing-wasm/full/zxing_full.wasm?url';

let zxing = null;

function loadZxing() {
  zxing ??= import('zxing-wasm/full').then((module) => {
    module.prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
    return module;
  }).catch((error) => { zxing = null; throw error; }); // so a network blip can be retried
  return zxing;
}

const FLAT = new Set(['QRCode', 'MicroQRCode', 'Aztec', 'DataMatrix']);
/** Square codes, as opposed to wide barcodes. */
export const isSquareCode = (format) => FLAT.has(format);

/**
 * Find the largest code in a picture.
 * @param {ImageData | Blob} image
 * @returns {Promise<{ format: string, text: string, bytes: number[] } | null>}
 */
export async function readCode(image) {
  const { readBarcodes } = await loadZxing();
  const results = (await readBarcodes(image, { tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true }))
    .filter((result) => result.isValid);
  const size = ({ position: p }) => Math.hypot(p.topRight.x - p.bottomLeft.x, p.topRight.y - p.bottomLeft.y);
  const [best] = results.sort((a, b) => size(b) - size(a));
  return best ? { format: best.format, text: best.text, bytes: [...best.bytes] } : null;
}

/**
 * Draw a code crisply: every bar a whole number of pixels wide, with the white border
 * scanners need. Reads its own drawing back, and throws if the contents differ in any way.
 *
 * @param {{ format: string, text: string, bytes: number[] }} code
 * @param {number} width - Wanted width in pixels; the result is the nearest that stays sharp
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function drawCode(code, width = 900) {
  const { writeBarcode } = await loadZxing();
  // Bytes, unless that would lose what the text says: some codes hold more than letters.
  const plain = /^[\x20-\x7e]*$/.test(code.text);
  const { symbol, error } = await writeBarcode(plain ? code.text : new Uint8Array(code.bytes), { format: code.format, scale: 1 });
  if (error || !symbol) throw new Error('This kind of code cannot be redrawn.');

  const border = isSquareCode(code.format) ? 4 : 10;
  const unit = Math.max(1, Math.floor(width / (symbol.width + border * 2)));
  // Rows of a wide barcode repeat, so its height is free to choose. PDF417 has real rows.
  const canvas = document.createElement('canvas');
  canvas.width = (symbol.width + border * 2) * unit;
  canvas.height = (symbol.height + border * 2) * unit;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000000';
  for (let y = 0; y < symbol.height; y += 1) {
    for (let x = 0; x < symbol.width; x += 1) {
      if (symbol.data[y * symbol.width + x] < 128) context.fillRect((x + border) * unit, (y + border) * unit, unit, unit);
    }
  }

  const check = await readCode(context.getImageData(0, 0, canvas.width, canvas.height));
  if (!check || check.format !== code.format || check.bytes.join() !== code.bytes.join()) {
    throw new Error('This code could not be copied exactly, so it was not saved.');
  }
  return canvas;
}
