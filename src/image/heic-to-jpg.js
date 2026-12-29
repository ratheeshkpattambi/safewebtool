/**
 * HEIC to JPG — batch-convert iPhone photos with libheif (WebAssembly), in the browser.
 */
import { Tool } from '../common/base.js';
import { formatFileSize } from '../common/utils.js';
import { FileList } from '../common/file-list.js';
import { convertHeic, isHeicFile } from '../common/heic.js';

export const template = `
    <div class="tool-container">
      <div id="dropZone" class="flex flex-col items-center justify-center p-8 text-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors">
        <div class="text-5xl mb-3" aria-hidden="true">📱</div>
        <p class="text-slate-600 dark:text-slate-300 text-lg mb-1">Drop HEIC photos here</p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-3">One or many. Converted on your device, never uploaded.</p>
        <input type="file" id="fileInput" class="hidden" accept=".heic,.heif,image/heic,image/heif" multiple>
        <button type="button" class="file-select-btn min-h-[44px] px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">Select Photos</button>
      </div>
      <ul id="fileList" class="mt-4 space-y-2"></ul>

      <div class="mt-4 grid gap-4 md:grid-cols-2">
        <label class="flex flex-col gap-2 font-medium text-slate-700 dark:text-slate-300">Output format
          <select id="formatSelect" class="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-base font-normal bg-white dark:bg-gray-700 text-slate-900 dark:text-slate-100">
            <option value="image/jpeg">JPG</option>
            <option value="image/png">PNG</option>
            <option value="image/webp">WebP</option>
          </select>
        </label>
        <label id="qualityRow" class="flex flex-col gap-2 font-medium text-slate-700 dark:text-slate-300"><span>Quality: <span id="qualityValue">90</span>%</span>
          <input type="range" id="qualitySlider" min="50" max="100" step="5" value="90" class="mt-2 w-full accent-blue-600">
        </label>
      </div>
      <button type="button" id="processBtn" class="mt-4 w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Convert to JPG</button>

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

const FORMATS = {
  'image/jpeg': { ext: 'jpg', label: 'JPG' },
  'image/png': { ext: 'png', label: 'PNG' },
  'image/webp': { ext: 'webp', label: 'WebP' }
};

class HeicToJpgTool extends Tool {
  constructor() {
    super({
      id: 'heic-to-jpg', name: 'HEIC to JPG', category: 'image',
      needsFileUpload: true, needsProcessButton: false, hasOutput: true, template
    });
    this.urls = [];
  }

  getElementsMap() {
    return {
      dropZone: 'dropZone', fileInput: 'fileInput', fileList: 'fileList',
      formatSelect: 'formatSelect', qualityRow: 'qualityRow', qualitySlider: 'qualitySlider', qualityValue: 'qualityValue',
      processBtn: 'processBtn', progress: 'progress', downloadContainer: 'downloadContainer',
      logHeader: 'logHeader', logContent: 'logContent'
    };
  }

  async setup() {
    this.list = new FileList(this.elements.fileList, {
      onChange: (items) => { this.elements.processBtn.disabled = this.isProcessing || items.length === 0; }
    });
    this.initFileUpload({
      acceptTypes: '.heic,.heif,image/heic,image/heif',
      onFilesSelected: (files) => this.addFiles(files)
    });
    this.elements.processBtn.addEventListener('click', () => this.convertAll());
    this.elements.qualitySlider.addEventListener('input', () => {
      this.elements.qualityValue.textContent = this.elements.qualitySlider.value;
    });
    this.elements.formatSelect.addEventListener('change', () => {
      const type = this.elements.formatSelect.value;
      this.elements.qualityRow.style.visibility = type === 'image/png' ? 'hidden' : 'visible';
      this.elements.processBtn.textContent = `Convert to ${FORMATS[type].label}`;
    });
    this.log('Ready. Select one or more HEIC photos.', 'info');
  }

  async addFiles(files) {
    for (const file of files) {
      if (await isHeicFile(file)) {
        this.list.add(file);
      } else {
        this.log(`Skipped ${file.name}: it is not a HEIC photo. Your phone may have converted it already, in which case you can use it as it is.`, 'warning');
      }
    }
  }

  async convertAll() {
    if (this.isProcessing || !this.list.items.length) return;
    const type = this.elements.formatSelect.value;
    const quality = Number(this.elements.qualitySlider.value) / 100;
    const items = [...this.list.items];
    const results = [];

    this.startProcessing();
    this.releaseUrls();
    this.elements.downloadContainer.replaceChildren();
    this.log('Loading the HEIC decoder (first photo only)...', 'info');

    for (const [index, { file }] of items.entries()) {
      try {
        const blob = await convertHeic(file, type, quality);
        const name = uniqueName(file.name.replace(/\.[^.]+$/, ''), FORMATS[type].ext, results);
        results.push({ name, blob });
        this.log(`${file.name} (${formatFileSize(file.size)}) → ${name} (${formatFileSize(blob.size)})`, 'success');
      } catch (error) {
        this.log(`Error: ${file.name}: ${error?.message || error}`, 'error');
      }
      this.updateProgress(((index + 1) / items.length) * 100);
    }

    this.showResults(results);
    this.endProcessing(results.length === items.length);
  }

  showResults(results) {
    const container = this.elements.downloadContainer;
    container.style.display = results.length ? 'block' : 'none';
    if (!results.length) return;

    if (results.length > 1) container.append(this.zipButton(results));
    const grid = document.createElement('div');
    grid.className = 'mt-3 grid grid-cols-2 gap-3 md:grid-cols-4';
    for (const { name, blob } of results) {
      const url = this.trackUrl(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.className = 'block rounded-md border border-slate-200 p-2 text-center text-sm font-medium text-green-700 hover:bg-slate-50 dark:border-gray-600 dark:text-green-400 dark:hover:bg-gray-700';
      const image = document.createElement('img');
      image.src = url;
      image.alt = '';
      image.className = 'mx-auto mb-2 h-28 w-full rounded object-contain';
      const label = document.createElement('span');
      label.className = 'block truncate';
      label.textContent = `Download ${name}`;
      link.append(image, label);
      grid.append(link);
    }
    container.append(grid);
  }

  zipButton(results) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'downloadAllBtn';
    button.className = 'w-full rounded-lg bg-green-600 px-6 py-3 font-medium text-white transition-colors hover:bg-green-700 disabled:opacity-50';
    button.textContent = `Download all ${results.length} as ZIP`;
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const { zipSync } = await import('fflate');
        const entries = {};
        for (const { name, blob } of results) entries[name] = new Uint8Array(await blob.arrayBuffer());
        // level 0: photos are already compressed.
        const url = this.trackUrl(new Blob([zipSync(entries, { level: 0 })], { type: 'application/zip' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'converted-photos.zip';
        link.click();
      } catch (error) {
        this.log(`Error: could not create the ZIP: ${error.message}. Download the photos one by one.`, 'error');
      }
      button.disabled = false;
    });
    return button;
  }

  trackUrl(blob) {
    const url = URL.createObjectURL(blob);
    this.urls.push(url);
    return url;
  }

  releaseUrls() {
    this.urls.forEach((url) => URL.revokeObjectURL(url));
    this.urls = [];
  }

  destroy() {
    this.releaseUrls();
  }
}

/** Two photos called IMG_0001 from different folders must not overwrite each other. */
function uniqueName(base, ext, results) {
  let name = `${base}.${ext}`;
  for (let n = 2; results.some((result) => result.name === name); n += 1) name = `${base}-${n}.${ext}`;
  return name;
}

export function initTool() {
  return new HeicToJpgTool().init();
}
