/**
 * Compress PDF — get a PDF under an upload limit, in the browser.
 *
 * First it shrinks only the photos inside, so text stays text. Only if that is not
 * enough, and the visitor allows it, are whole pages turned into pictures.
 */
import { Tool } from '../common/base.js';
import { COMMON_ELEMENTS, dropZone, processButton, resultArea, setStatus } from '../common/tool-ui.js';
import { canvasToBlob, describePdfError, openPdf, picturePdf } from '../common/pdf-document.js';
import { describeSize, readSizeTarget, setupSizeTarget, sizeTarget } from '../common/size-target.js';

export const template = `
    <div class="tool-container">
      ${dropZone({ icon: '🗜️', title: 'Drop a PDF here', hint: 'Made smaller on your device, never uploaded.', accept: 'application/pdf,.pdf', button: 'Select PDF' })}
      <p id="fileInfo" class="mt-3 text-sm text-slate-600 dark:text-slate-300"></p>
      ${sizeTarget({
        label: 'Make it smaller than', unit: 'KB', selected: '1 MB',
        sizes: [['100 KB'], ['200 KB'], ['300 KB'], ['500 KB'], ['1 MB'], ['2 MB'], ['5 MB'], ['10 MB'], ['20 MB']]
      })}
      <label class="mt-4 flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
        <input id="allowPictures" type="checkbox" checked class="mt-0.5 h-5 w-5">
        <span>If it still does not fit, turn the pages into pictures. The text can then no longer be selected or searched.</span>
      </label>
      ${processButton('Compress PDF')}
      ${resultArea()}
    </div>
`;

/** Tried in order until the file fits: longest side of a photo in pixels, JPEG quality. */
const PHOTO_STEPS = [[2400, 0.8], [1800, 0.7], [1400, 0.6], [1100, 0.5], [850, 0.42]];
const PAGE_STEPS = [[150, 0.7], [120, 0.6], [100, 0.5], [85, 0.42], [70, 0.35]];

class CompressPdfTool extends Tool {
  constructor() {
    super({ id: 'compress', name: 'Compress PDF', category: 'pdf', needsProcessButton: true, hasOutput: true, template });
  }

  getElementsMap() {
    return { ...COMMON_ELEMENTS, fileInfo: 'fileInfo', allowPictures: 'allowPictures' };
  }

  async setup() {
    setupSizeTarget();
    this.initFileUpload({
      acceptTypes: 'application/pdf,.pdf',
      hideDropZoneOnSelect: false,
      onFileSelected: (file) => {
        this.elements.fileInfo.textContent = `${file.name}: ${describeSize(file.size)}`;
        setStatus(this.elements.status);
      }
    });
    this.log('Ready. Select a PDF and the size it has to fit under.', 'info');
  }

  async processFile(file) {
    const target = readSizeTarget();
    if (!target.bytes) {
      setStatus(this.elements.status, 'Enter a size in KB.', 'error');
      return;
    }
    setStatus(this.elements.status);
    this.elements.downloadContainer.style.display = 'none';
    this.startProcessing();
    try {
      const original = await file.arrayBuffer();
      let result;
      try {
        result = await this.compress(original, target.bytes);
      } catch (error) {
        this.log(`Error: ${error.message}`, 'error');
        throw new Error(`Could not open ${file.name}: ${describePdfError(error)}`);
      }
      this.report(file, target, result);
      this.endProcessing();
    } catch (error) {
      setStatus(this.elements.status, error.message, 'error');
      this.endProcessing(false);
    }
  }

  async compress(original, limit) {
    let best = { bytes: new Uint8Array(original), pictures: false };
    const consider = (bytes, pictures) => {
      if (bytes.length < best.bytes.length) best = { bytes, pictures };
      return best.bytes.length <= limit;
    };

    const { shrinkPhotos, countPhotos } = await openForShrinking(original);
    this.log(`Found ${countPhotos} photo${countPhotos === 1 ? '' : 's'} that can be made smaller.`, 'info');
    if (best.bytes.length <= limit) return best;
    for (const [index, [side, quality]] of PHOTO_STEPS.entries()) {
      const bytes = await shrinkPhotos(side, quality);
      this.updateProgress(5 + ((index + 1) / PHOTO_STEPS.length) * 45);
      this.log(`Photos at up to ${side} pixels, quality ${quality}: ${describeSize(bytes.length)}`, 'info');
      if (consider(bytes, false)) return best;
      if (!countPhotos) break;
    }
    if (!this.elements.allowPictures.checked) return best;

    const { pdf, close } = await openPdf(original);
    try {
      for (const [index, [dpi, quality]] of PAGE_STEPS.entries()) {
        const bytes = await picturePdf(pdf, {
          dpi, quality,
          onPage: (done, total) => this.updateProgress(50 + ((index + done / total) / PAGE_STEPS.length) * 48)
        });
        this.log(`Pages as pictures at ${dpi} dpi, quality ${quality}: ${describeSize(bytes.length)}`, 'info');
        if (consider(bytes, true)) return best;
      }
    } finally {
      close();
    }
    return best;
  }

  report(file, target, { bytes, pictures }) {
    const size = describeSize(bytes.length);
    if (bytes.length >= file.size) {
      const fits = file.size <= target.bytes;
      setStatus(this.elements.status, fits
        ? `This PDF is already ${size}, which is under ${target.text}. You can use it as it is.`
        : `This PDF could not be made smaller than ${size}. Try splitting it, or allow pages to become pictures.`, fits ? 'success' : 'warning');
      return;
    }
    this.displayOutputMedia(new Blob([bytes], { type: 'application/pdf' }), null, file.name.replace(/(\.pdf)?$/i, '-compressed.pdf'));
    const note = pictures ? 'The pages are now pictures, so the text cannot be selected.' : 'The text can still be selected and searched.';
    if (bytes.length <= target.bytes) {
      setStatus(this.elements.status, `Done: ${describeSize(file.size)} is now ${size}, under ${target.text}. ${note}`);
    } else {
      setStatus(this.elements.status, `${size} is the smallest this PDF will go while staying readable. That is over ${target.text}, so send fewer pages or split it. ${note}`, 'warning');
    }
  }
}

/** Load with pdf-lib and return a function that re-saves it with smaller photos. */
async function openForShrinking(original) {
  const lib = await import('@cantoo/pdf-lib');
  const { PDFDocument, PDFName, PDFRawStream } = lib;
  const doc = await PDFDocument.load(original, { updateMetadata: false });
  const name = (key) => PDFName.of(key);

  // Transparency masks are pictures too, but JPEG noise in them shows as dirty edges.
  const masks = new Set();
  const photos = [];
  for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.dict.lookup(name('Subtype')) !== name('Image')) continue;
    const mask = object.dict.get(name('SMask'));
    if (mask) masks.add(String(mask));
    photos.push([ref, object]);
  }
  const usable = photos.filter(([ref, object]) => !masks.has(String(ref)) && canReencode(object, lib));

  return {
    countPhotos: usable.length,
    async shrinkPhotos(side, quality) {
      for (const [ref, object] of usable) {
        doc.context.assign(ref, object); // always start from the original, never from a copy
        const smaller = await reencode(object, side, quality, lib, doc.context).catch(() => null);
        if (smaller && smaller.contents.length < object.contents.length) doc.context.assign(ref, smaller);
      }
      return doc.save({ useObjectStreams: true });
    }
  };
}

/** What we can decode exactly: 8-bit grey or RGB, as JPEG or deflate. Others stay as they are. */
function canReencode(image, { PDFName, PDFNumber }) {
  const { dict } = image;
  const name = (key) => PDFName.of(key);
  if (dict.has(name('ImageMask')) || dict.has(name('Mask')) || dict.has(name('Decode'))) return false;
  const filter = filterName(dict.lookup(name('Filter')));
  const bits = dict.lookup(name('BitsPerComponent'));
  if (bits instanceof PDFNumber && bits.asNumber() !== 8) return false;
  return (filter === '/DCTDecode' || filter === '/FlateDecode') && channelCount(dict, name) > 0;
}

function filterName(filter) {
  return String(filter?.asArray ? (filter.size() === 1 ? filter.lookup(0) : '') : filter);
}

/** 1 for grey, 3 for RGB, 0 for anything a browser canvas would get wrong, such as CMYK. */
function channelCount(dict, name) {
  const space = dict.lookup(name('ColorSpace'));
  const text = String(space?.asArray ? space.lookup(0) : space);
  if (text === '/DeviceGray' || text === '/CalGray') return 1;
  if (text === '/DeviceRGB' || text === '/CalRGB') return 3;
  if (text === '/ICCBased') {
    const channels = space.lookup(1)?.dict?.lookup(name('N'))?.asNumber?.();
    return channels === 1 || channels === 3 ? channels : 0;
  }
  return 0;
}

async function reencode(image, side, quality, { PDFName, PDFRawStream, decodePDFRawStream }, context) {
  const name = (key) => PDFName.of(key);
  const number = (key) => image.dict.lookup(name(key)).asNumber();
  const width = number('Width');
  const height = number('Height');
  const scale = Math.min(1, side / Math.max(width, height));

  let source;
  if (filterName(image.dict.lookup(name('Filter'))) === '/DCTDecode') {
    source = await createImageBitmap(new Blob([image.contents], { type: 'image/jpeg' }), { imageOrientation: 'none' });
  } else {
    const params = image.dict.lookup(name('DecodeParms'));
    const predictor = (params?.asArray ? params.lookup(0) : params)?.lookup?.(name('Predictor'))?.asNumber() || 1;
    source = await createImageBitmap(pixelsFrom(decodePDFRawStream(image).decode(), width, height, channelCount(image.dict, name), predictor));
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const drawing = canvas.getContext('2d');
  drawing.imageSmoothingQuality = 'high';
  drawing.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();
  const jpeg = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', quality)).arrayBuffer());

  const dict = image.dict.clone(context);
  dict.delete(name('DecodeParms'));
  dict.set(name('Filter'), name('DCTDecode'));
  dict.set(name('ColorSpace'), name('DeviceRGB')); // canvas JPEGs always have three channels
  dict.set(name('BitsPerComponent'), context.obj(8));
  dict.set(name('Width'), context.obj(canvas.width));
  dict.set(name('Height'), context.obj(canvas.height));
  dict.set(name('Length'), context.obj(jpeg.length));
  return PDFRawStream.of(dict, jpeg);
}

/** Raw samples to ImageData, undoing the PNG row filters that PDFs may use. */
function pixelsFrom(data, width, height, channels, predictor) {
  if (predictor !== 1 && predictor < 10) throw new Error('unsupported predictor');
  const stride = width * channels;
  const filtered = predictor >= 10;
  if (data.length < (stride + (filtered ? 1 : 0)) * height) throw new Error('image data is too short');
  const image = new ImageData(width, height);
  let above = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const start = y * (stride + (filtered ? 1 : 0)) + (filtered ? 1 : 0);
    const row = data.slice(start, start + stride);
    const filter = filtered ? data[start - 1] : 0;
    if (filter) {
      for (let i = 0; i < stride; i += 1) {
        const a = i >= channels ? row[i - channels] : 0;
        const b = above[i];
        const c = i >= channels ? above[i - channels] : 0;
        row[i] += filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth(a, b, c);
      }
    }
    for (let x = 0; x < width; x += 1) {
      const from = x * channels;
      const to = (y * width + x) * 4;
      image.data[to] = row[from];
      image.data[to + 1] = row[from + (channels === 3 ? 1 : 0)];
      image.data[to + 2] = row[from + (channels === 3 ? 2 : 0)];
      image.data[to + 3] = 255;
    }
    above = row;
  }
  return image;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

export function initTool() {
  return new CompressPdfTool().init();
}
