/**
 * JPG to PDF — combine JPG, PNG, WebP and HEIC images into one PDF, in the browser.
 */
import { Tool } from '../common/base.js';
import { formatFileSize } from '../common/utils.js';
import { FileList } from '../common/file-list.js';
import { convertHeic, isHeicFile } from '../common/heic.js';

export const template = `
    <div class="tool-container">
      <div id="dropZone" class="flex flex-col items-center justify-center p-8 text-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors">
        <div class="text-5xl mb-3" aria-hidden="true">🖼️</div>
        <p class="text-slate-600 dark:text-slate-300 text-lg mb-1">Drop images here</p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-3">JPG, PNG, WebP or HEIC. Combined on your device, never uploaded.</p>
        <input type="file" id="fileInput" class="hidden" accept="image/*,.heic,.heif" multiple>
        <button type="button" class="file-select-btn min-h-[44px] px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">Select Images</button>
      </div>
      <ul id="fileList" class="mt-4 space-y-2"></ul>

      <div class="mt-4 grid gap-4 md:grid-cols-3">
        <label class="flex flex-col gap-2 font-medium text-slate-700 dark:text-slate-300">Page size
          <select id="pageSize" class="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-base font-normal bg-white dark:bg-gray-700 text-slate-900 dark:text-slate-100">
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
            <option value="fit">Same as image</option>
          </select>
        </label>
        <label class="flex flex-col gap-2 font-medium text-slate-700 dark:text-slate-300">Orientation
          <select id="orientation" class="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-base font-normal bg-white dark:bg-gray-700 text-slate-900 dark:text-slate-100">
            <option value="auto">Match each image</option>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>
        <label class="flex flex-col gap-2 font-medium text-slate-700 dark:text-slate-300">Margin
          <select id="margin" class="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-base font-normal bg-white dark:bg-gray-700 text-slate-900 dark:text-slate-100">
            <option value="0">None</option>
            <option value="24">Small</option>
            <option value="48">Large</option>
          </select>
        </label>
      </div>
      <button type="button" id="processBtn" class="mt-4 w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Create PDF</button>

      <div id="progress" class="my-4 bg-slate-200 dark:bg-gray-700 rounded-full overflow-hidden" style="display: none;">
        <div class="h-5 bg-blue-600 dark:bg-blue-500 rounded-full transition-all duration-300 ease-in-out" style="width: 0%;"></div>
        <div class="text-center text-xs font-medium text-slate-700 dark:text-slate-300 -mt-4 leading-5 progress-text">0%</div>
      </div>

      <div id="downloadContainer" class="mt-4" style="display: none;"></div>

      <div id="logHeader" class="mt-6 bg-slate-100 dark:bg-gray-700 p-2.5 rounded-md cursor-pointer flex justify-between items-center transition-colors hover:bg-slate-200 dark:hover:bg-gray-600">
        <span class="font-medium text-slate-700 dark:text-slate-300">Logs</span>
        <span id="logToggle" class="text-slate-500 dark:text-slate-400 transform transition-transform">▼</span>
      </div>
      <textarea id="logContent" class="w-full h-48 p-4 rounded-b-md mt-px font-mono text-xs resize-none bg-slate-100 dark:bg-gray-700 text-slate-700 dark:text-slate-300 border-0 focus:outline-none transition-colors" readonly placeholder="Logs will appear here..."></textarea>
    </div>
`;

// Page sizes in PDF points (72 per inch).
const PAGES = { a4: [595.28, 841.89], letter: [612, 792] };
// "Same as image" treats images as 96 pixels per inch, the usual screen assumption.
const POINTS_PER_PIXEL = 72 / 96;

class JpgToPdfTool extends Tool {
  constructor() {
    super({
      id: 'jpg-to-pdf', name: 'JPG to PDF', category: 'pdf',
      needsFileUpload: true, needsProcessButton: false, hasOutput: true, template
    });
    this.url = null;
  }

  getElementsMap() {
    return {
      dropZone: 'dropZone', fileInput: 'fileInput', fileList: 'fileList',
      pageSize: 'pageSize', orientation: 'orientation', margin: 'margin',
      processBtn: 'processBtn', progress: 'progress', downloadContainer: 'downloadContainer',
      logHeader: 'logHeader', logContent: 'logContent'
    };
  }

  async setup() {
    this.list = new FileList(this.elements.fileList, {
      onChange: (items) => { this.elements.processBtn.disabled = this.isProcessing || items.length === 0; }
    });
    this.initFileUpload({ acceptTypes: 'image/*,.heic,.heif', onFilesSelected: (files) => this.addFiles(files) });
    this.elements.pageSize.addEventListener('change', () => {
      this.elements.orientation.disabled = this.elements.pageSize.value === 'fit';
    });
    this.elements.processBtn.addEventListener('click', () => this.createPdf());
    this.log('Ready. Select images, put them in order, then create the PDF.', 'info');
  }

  async addFiles(files) {
    for (const file of files) {
      if (file.type.startsWith('image/') || await isHeicFile(file)) this.list.add(file);
      else this.log(`Skipped ${file.name}: it is not an image.`, 'warning');
    }
  }

  async createPdf() {
    if (this.isProcessing || !this.list.items.length) return;
    const items = [...this.list.items];
    this.startProcessing();
    let current = '';
    try {
      const { PDFDocument } = await import('@cantoo/pdf-lib');
      const pdf = await PDFDocument.create();
      for (const [index, { file }] of items.entries()) {
        current = file.name;
        const image = await embedImage(pdf, file);
        this.addPage(pdf, image);
        this.log(`Page ${index + 1}: ${file.name}`, 'info');
        this.updateProgress(((index + 1) / items.length) * 90);
      }
      current = '';
      const blob = new Blob([await pdf.save()], { type: 'application/pdf' });
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = this.displayOutputMedia(blob, null, 'images.pdf');
      this.log(`Created a ${items.length}-page PDF (${formatFileSize(blob.size)}).`, 'success');
      this.endProcessing();
    } catch (error) {
      this.log(`Error: ${current ? `${current}: ` : ''}${error.message}`, 'error');
      this.endProcessing(false);
    }
  }

  addPage(pdf, image) {
    const margin = Number(this.elements.margin.value);
    const size = this.elements.pageSize.value;
    if (size === 'fit') {
      const width = image.width * POINTS_PER_PIXEL;
      const height = image.height * POINTS_PER_PIXEL;
      pdf.addPage([width + margin * 2, height + margin * 2]).drawImage(image, { x: margin, y: margin, width, height });
      return;
    }
    const [short, long] = PAGES[size];
    const choice = this.elements.orientation.value;
    const landscape = choice === 'landscape' || (choice === 'auto' && image.width > image.height);
    const [pageWidth, pageHeight] = landscape ? [long, short] : [short, long];
    const scale = Math.min((pageWidth - margin * 2) / image.width, (pageHeight - margin * 2) / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    pdf.addPage([pageWidth, pageHeight]).drawImage(image, {
      x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height
    });
  }

  destroy() {
    if (this.url) URL.revokeObjectURL(this.url);
  }
}

/** Embed a file. JPG and PNG go in untouched; everything else is converted first. */
async function embedImage(pdf, file) {
  if (await isHeicFile(file)) {
    return pdf.embedJpg(await (await convertHeic(file)).arrayBuffer());
  }
  const bytes = await file.arrayBuffer();
  const head = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
  const isJpeg = head[0] === 0xff && head[1] === 0xd8;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  if (isPng) return pdf.embedPng(bytes);
  // PDF viewers ignore the EXIF rotation tag, so a tagged phone photo would lie on its
  // side. Redraw only those; other JPGs keep their exact original quality.
  if (isJpeg && jpegOrientation(bytes) === 1) return pdf.embedJpg(bytes);
  return isJpeg
    ? pdf.embedJpg(await redraw(file, 'image/jpeg'))
    : pdf.embedPng(await redraw(file, 'image/png'));
}

async function redraw(file, type) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('this image format is not supported by your browser');
  }
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
  if (!blob) throw new Error('the image is too large for this device');
  return blob.arrayBuffer();
}

/** Read the EXIF orientation (1-8) of a JPEG; 1 means "as stored". */
export function jpegOrientation(buffer) {
  const view = new DataView(buffer);
  try {
    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset);
      if (marker === 0xffda || (marker & 0xff00) !== 0xff00) return 1;
      if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) {
        const tiff = offset + 10;
        const little = view.getUint16(tiff) === 0x4949;
        const ifd = tiff + view.getUint32(tiff + 4, little);
        const count = view.getUint16(ifd, little);
        for (let i = 0; i < count; i += 1) {
          const entry = ifd + 2 + i * 12;
          if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little) || 1;
        }
        return 1;
      }
      offset += 2 + view.getUint16(offset + 2);
    }
  } catch { /* truncated EXIF: treat as unrotated */ }
  return 1;
}

export function initTool() {
  return new JpgToPdfTool().init();
}
