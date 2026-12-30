/**
 * Merge PDF — join several PDFs into one, in the browser.
 */
import { Tool } from '../common/base.js';
import { COMMON_ELEMENTS, dropZone, processButton, resultArea } from '../common/tool-ui.js';
import { formatFileSize } from '../common/utils.js';
import { FileList } from '../common/file-list.js';

export const template = `
    <div class="tool-container">
      ${dropZone({ icon: '📄', title: 'Drop PDF files here', hint: 'Two or more. Merged on your device, never uploaded.', accept: 'application/pdf,.pdf', button: 'Select PDFs', multiple: true })}
      <ul id="fileList" class="mt-4 space-y-2"></ul>

      ${processButton('Merge PDFs')}

      ${resultArea()}
    </div>
`;

class MergePdfTool extends Tool {
  constructor() {
    super({
      id: 'merge', name: 'Merge PDF', category: 'pdf',
      needsFileUpload: true, needsProcessButton: false, hasOutput: true, template
    });
  }

  getElementsMap() {
    return { ...COMMON_ELEMENTS, fileList: 'fileList' };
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
      this.displayOutputMedia(blob, null, 'merged.pdf');
      this.log(`Merged ${items.length} files into ${merged.getPageCount()} pages (${formatFileSize(blob.size)}).`, 'success');
      this.endProcessing();
    } catch (error) {
      this.log(`Error: ${current ? `${current}: ` : ''}${error.message}`, 'error');
      this.endProcessing(false);
    }
  }
}

export function initTool() {
  return new MergePdfTool().init();
}
