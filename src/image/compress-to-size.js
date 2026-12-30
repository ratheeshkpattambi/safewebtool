/**
 * Compress Image to a Size — get a photo under a form's limit such as 50 KB, optionally
 * at exact pixel dimensions.
 */
import { Tool } from '../common/base.js';
import { COMMON_ELEMENTS, UI, dropZone, processButton, resultArea, setStatus } from '../common/tool-ui.js';
import { describeSize, readSizeTarget, setupSizeTarget, sizeTarget } from '../common/size-target.js';
import { convertHeic, isHeicFile } from '../common/heic.js';

export const template = `
    <div class="tool-container">
      ${dropZone({ icon: '📉', title: 'Drop a photo here', hint: 'JPG, PNG, WebP or HEIC. Never uploaded.', accept: 'image/*,.heic,.heif', button: 'Select photo' })}
      <p id="fileInfo" class="mt-3 text-sm text-slate-600 dark:text-slate-300"></p>
      ${sizeTarget({
        label: 'Make it smaller than', unit: 'KB', selected: '50 KB',
        sizes: [['10 KB'], ['20 KB'], ['30 KB'], ['50 KB'], ['100 KB'], ['200 KB'], ['500 KB'], ['1 MB'], ['2 MB']]
      })}
      <fieldset class="mt-4">
        <legend class="font-medium text-slate-700 dark:text-slate-300">Exact size in pixels <span class="${UI.hint}">(only if the form asks for it)</span></legend>
        <div class="mt-2 flex items-center gap-2">
          <input id="exactWidth" type="number" inputmode="numeric" min="1" max="10000" placeholder="Width" aria-label="Width in pixels" class="${UI.input}">
          <span aria-hidden="true">×</span>
          <input id="exactHeight" type="number" inputmode="numeric" min="1" max="10000" placeholder="Height" aria-label="Height in pixels" class="${UI.input}">
        </div>
        <p class="${UI.hint} mt-2">The photo is cropped around its centre to fit, never stretched.</p>
      </fieldset>
      ${processButton('Compress photo')}
      <img id="result" alt="Compressed photo" class="mx-auto mt-4 max-h-80 max-w-full rounded-lg border border-slate-200 dark:border-slate-600" style="display: none;">
      ${resultArea()}
    </div>
`;

/** Below this, blocks start to show, so shrinking the picture looks better than less quality. */
const GOOD_QUALITY = 0.5;

class CompressToSizeTool extends Tool {
  constructor() {
    super({ id: 'compress-to-size', name: 'Compress Image to Size', category: 'image', needsProcessButton: true, hasOutput: true, template });
  }

  getElementsMap() {
    return { ...COMMON_ELEMENTS, fileInfo: 'fileInfo', exactWidth: 'exactWidth', exactHeight: 'exactHeight', result: 'result' };
  }

  async setup() {
    setupSizeTarget();
    this.initFileUpload({
      acceptTypes: 'image/*,.heic,.heif',
      hideDropZoneOnSelect: false,
      onFileSelected: (file) => {
        this.elements.fileInfo.textContent = `${file.name}: ${describeSize(file.size)}`;
        setStatus(this.elements.status);
      }
    });
    this.log('Ready. Select a photo and the limit it has to fit under.', 'info');
  }

  async processFile(file) {
    const { status, exactWidth, exactHeight, result, downloadContainer } = this.elements;
    const target = readSizeTarget();
    const exact = [Number(exactWidth.value), Number(exactHeight.value)];
    if (!target.bytes) {
      setStatus(status, 'Enter a size in KB.', 'error');
      return;
    }
    if (exact.some(Boolean) && !exact.every((n) => Number.isInteger(n) && n > 0 && n <= 10000)) {
      setStatus(status, 'Enter both width and height in whole pixels, or leave both empty.', 'error');
      return;
    }
    setStatus(status);
    result.style.display = 'none';
    downloadContainer.style.display = 'none';
    this.startProcessing();
    let bitmap;
    try {
      const source = await isHeicFile(file) ? await convertHeic(file) : file;
      bitmap = await createImageBitmap(source).catch(() => {
        throw new Error('This picture cannot be read. Try a JPG or PNG.');
      });
      this.updateProgress(30);
      const { blob, width, height } = await fitUnder(bitmap, target.bytes, exact[0] ? exact : null);
      this.displayOutputMedia(blob, 'result', `${file.name.replace(/\.[^.]+$/, '')}-${target.text.replace(' ', '').toLowerCase()}.jpg`);
      const size = `${describeSize(blob.size)}, ${width} × ${height} pixels`;
      if (blob.size <= target.bytes) setStatus(status, `Done: ${size}. That is under ${target.text}.`);
      else setStatus(status, `${size} is as small as it goes at these exact pixels. Ask for fewer pixels to get under ${target.text}.`, 'warning');
      this.endProcessing();
    } catch (error) {
      setStatus(status, error.message, 'error');
      this.log(`Error: ${error.message}`, 'error');
      this.endProcessing(false);
    } finally {
      bitmap?.close();
    }
  }
}

/**
 * The best-looking JPEG under `limit` bytes: full size at the highest quality that fits,
 * and a smaller picture only when quality would drop too far.
 */
async function fitUnder(bitmap, limit, exact) {
  let [width, height] = exact || [bitmap.width, bitmap.height];
  // Browsers fail quietly on enormous canvases; no form wants more than this.
  if (!exact) {
    const scale = Math.min(1, 4000 / Math.max(width, height));
    [width, height] = [Math.round(width * scale), Math.round(height * scale)];
  }
  for (;;) {
    const canvas = draw(bitmap, width, height);
    const floor = exact ? 0.02 : GOOD_QUALITY;
    const smallest = await toJpeg(canvas, floor);
    if (smallest.size <= limit) return { blob: await bestQuality(canvas, limit, floor, smallest), width, height };
    if (exact || Math.max(width, height) <= 40) return { blob: smallest, width, height };
    // Aim straight for the right size; the margin avoids landing just above it.
    const shrink = Math.min(0.9, Math.sqrt(limit / smallest.size) * 0.98);
    width = Math.max(1, Math.round(width * shrink));
    height = Math.max(1, Math.round(height * shrink));
  }
}

async function bestQuality(canvas, limit, low, fallback) {
  let best = fallback;
  let high = 0.95;
  for (let i = 0; i < 7; i += 1) {
    const quality = i === 0 ? high : (low + high) / 2;
    const blob = await toJpeg(canvas, quality);
    if (blob.size <= limit) {
      best = blob;
      if (i === 0) break;
      low = quality;
    } else {
      high = quality;
    }
  }
  return best;
}

/** Fill the canvas with the centre of the picture, on white so clear areas do not turn black. */
function draw(bitmap, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  context.drawImage(bitmap, (bitmap.width - cropWidth) / 2, (bitmap.height - cropHeight) / 2, cropWidth, cropHeight, 0, 0, width, height);
  return canvas;
}

function toJpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('This picture is too large for this device.'))), 'image/jpeg', quality);
  });
}

export function initTool() {
  return new CompressToSizeTool().init();
}
