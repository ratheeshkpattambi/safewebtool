/**
 * Fonts, character maps and image decoders that PDF.js asks for by file name. Vite gives
 * each one a hashed URL on our own site; nothing is fetched until a PDF needs it.
 * Without them, some scans (JPEG 2000, JBIG2) and Asian text would render blank.
 */
const urls = {
  cMapUrl: import.meta.glob('/node_modules/pdfjs-dist/cmaps/*.bcmap', { eager: true, query: '?url&no-inline', import: 'default' }),
  standardFontDataUrl: import.meta.glob('/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}', { eager: true, query: '?url&no-inline', import: 'default' }),
  wasmUrl: import.meta.glob('/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm', { eager: true, query: '?url&no-inline', import: 'default' })
};
const folders = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' };

export class PdfAssets {
  async fetch({ kind, filename }) {
    const url = urls[kind]?.[`/node_modules/pdfjs-dist/${folders[kind]}/${filename}`];
    if (!url) throw new Error(`No PDF resource called ${filename}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${filename}`);
    return new Uint8Array(await response.arrayBuffer());
  }
}
