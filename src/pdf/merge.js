/**
 * Merge PDF — join several PDFs into one, in the browser.
 */
import { Tool } from '../common/base.js';
import { formatFileSize } from '../common/utils.js';
import { FileList } from '../common/file-list.js';

export const template = `
    <div class="tool-container">
      <div id="dropZone" class="flex flex-col items-center justify-center p-8 text-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors">
        <div class="text-5xl mb-3" aria-hidden="true">📄</div>
        <p class="text-slate-600 dark:text-slate-300 text-lg mb-1">Drop PDF files here</p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-3">Two or more. Merged on your device, never uploaded.</p>
        <input type="file" id="fileInput" class="hidden" accept="application/pdf,.pdf" multiple>
        <button type="button" class="file-select-btn min-h-[44px] px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">Select PDFs</button>
      </div>
      <ul id="fileList" class="mt-4 space-y-2"></ul>

      <button type="button" id="processBtn" class="mt-4 w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Merge PDFs</button>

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

class MergePdfTool extends Tool {
  constructor() {
    super({
      id: 'merge', name: 'Merge PDF', category: 'pdf',
      needsFileUpload: true, needsProcessButton: false, hasOutput: true, template
    });
    this.url = null;
  }

  getElementsMap() {
    return {
      dropZone: 'dropZone', fileInput: 'fileInput', fileList: 'fileList',
      processBtn: 'processBtn', progress: 'progress', downloadContainer: 'downloadContainer',
      logHeader: 'logHeader', logContent: 'logContent'
    };
  }

  async setup() {
    this.list = new FileList(this.elements.fileList, {
      onChange: (items) => { this.elements.processBtn.disabled = this.isProcessing || items.length < 2; }
    });
    this.initFileUpload({ acceptTypes: 'application/pdf,.pdf', onFilesSelected: (files) => this.addFiles(files) });
    this.elements.processBtn.addEventListener('click', () => this.merge());
    this.log('Ready. Select at least two PDFs, put them in order, then merge.', 'info');
  }

  async addFiles(files) {
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    for (const file of files) {
      try {
        // Open each file now, so a locked or damaged PDF is reported before merging.
        const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
        const pages = doc.getPageCount();
        this.list.add(file, { doc, note: `${pages} page${pages === 1 ? '' : 's'}` });
        this.log(`Added ${file.name} (${pages} page${pages === 1 ? '' : 's'})`, 'info');
      } catch (error) {
        const reason = /encrypt|password/i.test(error.message)
          ? 'it is password-protected. Save an unlocked copy first.'
          : 'it is not a valid PDF, or it is damaged.';
        this.log(`Error: could not add ${file.name}: ${reason}`, 'error');
      }
    }
  }

  async merge() {
    if (this.isProcessing || this.list.items.length < 2) return;
    const items = [...this.list.items];
    this.startProcessing();
    let current = '';
    try {
      const { PDFDocument } = await import('@cantoo/pdf-lib');
      const merged = await PDFDocument.create();
      for (const [index, { file, doc }] of items.entries()) {
        current = file.name;
        const pages = await merged.copyPages(doc, doc.getPageIndices());
        pages.forEach((page) => merged.addPage(page));
        this.updateProgress(((index + 1) / items.length) * 90);
      }
      current = '';
      const blob = new Blob([await merged.save()], { type: 'application/pdf' });
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = this.displayOutputMedia(blob, null, 'merged.pdf');
      this.log(`Merged ${items.length} files into ${merged.getPageCount()} pages (${formatFileSize(blob.size)}).`, 'success');
      this.endProcessing();
    } catch (error) {
      this.log(`Error: ${current ? `${current}: ` : ''}${error.message}`, 'error');
      this.endProcessing(false);
    }
  }

  destroy() {
    if (this.url) URL.revokeObjectURL(this.url);
  }
}

export function initTool() {
  return new MergePdfTool().init();
}
