/**
 * Reading and drawing PDF pages with PDF.js. Writing PDFs is @cantoo/pdf-lib's job.
 * Both libraries are imported on first use, so opening a tool page stays light.
 */
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

/** Phones refuse larger canvases, some of them by silently drawing nothing. */
const MAX_CANVAS_PIXELS = 12_000_000;
export const POINTS_PER_INCH = 72;

/**
 * Open a PDF for viewing. Call `close()` on the result when done with it.
 * @param {ArrayBuffer} bytes - Copied, so the caller's buffer stays usable
 */
export async function openPdf(bytes) {
  const [pdfjs, { PdfAssets }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.min.mjs'),
    import('./pdf-assets.js')
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes.slice(0)),
    BinaryDataFactory: PdfAssets,
    useWorkerFetch: false
  });
  const pdf = await task.promise;
  return { pdf, pageCount: pdf.numPages, close: () => task.destroy() };
}

/** Explain a PDF that will not open, for either library's errors. */
export function describePdfError(error) {
  return /encrypt|password/i.test(`${error?.name} ${error?.message}`)
    ? 'it is password-protected. Save an unlocked copy first.'
    : 'it is not a valid PDF, or it is damaged.';
}

/**
 * Draw a page on a white canvas.
 * @param {object} page - PDF.js page
 * @param {number} scale - 1 means 72 pixels per inch; lowered if the canvas would be too big
 * @param {HTMLCanvasElement} [canvas]
 */
export async function renderPage(page, scale, canvas = document.createElement('canvas')) {
  const full = page.getViewport({ scale });
  const shrink = Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / (full.width * full.height)));
  const viewport = page.getViewport({ scale: scale * shrink });
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  // PDF.js would ask for an opaque canvas, on which some systems draw letters with coloured
  // edges meant for screens. Asking first for a normal one keeps saved pages clean.
  canvas.getContext('2d');
  await page.render({ canvas, viewport, background: '#ffffff' }).promise;
  return canvas;
}

export function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('the image is too large for this device'))), type, quality);
  });
}

/**
 * Build a PDF whose pages are pictures of the original pages. Nothing else from the
 * original file is carried over: no text, layers, form values, notes or metadata.
 *
 * @param {object} pdf - PDF.js document
 * @param {{ dpi: number, quality: number, paint?: Function, onPage?: Function }} options -
 *   `paint(context, canvas, index)` can draw on a page before it is stored
 * @returns {Promise<Uint8Array>}
 */
export async function picturePdf(pdf, { dpi, quality, paint, onPage }) {
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const output = await PDFDocument.create();
  const canvas = document.createElement('canvas');
  for (let index = 0; index < pdf.numPages; index += 1) {
    const page = await pdf.getPage(index + 1);
    const { width, height } = page.getViewport({ scale: 1 });
    await renderPage(page, dpi / POINTS_PER_INCH, canvas);
    paint?.(canvas.getContext('2d'), canvas, index);
    const jpeg = await (await canvasToBlob(canvas, 'image/jpeg', quality)).arrayBuffer();
    output.addPage([width, height]).drawImage(await output.embedJpg(jpeg), { x: 0, y: 0, width, height });
    page.cleanup();
    onPage?.(index + 1, pdf.numPages);
  }
  canvas.width = 0; // gives the memory back at once on iOS
  return output.save();
}
