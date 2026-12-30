/**
 * Redact PDF — black out parts of a PDF so that what was underneath is gone.
 *
 * Drawing a box over text leaves the text in the file. So the saved PDF is built from
 * pictures of the pages with the boxes painted in, and nothing else is copied across.
 */
import { Tool } from '../common/base.js';
import { COMMON_ELEMENTS, UI, dropZone, processButton, resultArea, setStatus } from '../common/tool-ui.js';
import { describePdfError, openPdf, picturePdf } from '../common/pdf-document.js';
import { PdfViewer, placeElement, trackPointer } from '../common/pdf-viewer.js';
import { formatFileSize } from '../common/utils.js';

export const template = `
    <div class="tool-container">
      ${dropZone({ icon: '⬛', title: 'Drop a PDF here', hint: 'Stays on your device. Never uploaded.', accept: 'application/pdf,.pdf', button: 'Select PDF' })}
      <div id="editor" hidden>
        <p class="${UI.hint} mb-3">Drag over anything you want gone. Or find a name or number and mark every match.</p>
        <form id="findForm" class="mb-4 flex gap-2">
          <input id="findText" type="search" aria-label="Text to find" placeholder="Name, number, address…" class="${UI.input}">
          <button type="submit" class="${UI.secondary} shrink-0">Mark all</button>
        </form>
        <div id="viewer"></div>
        <div class="mt-3 flex items-center justify-between gap-2">
          <span id="boxCount" class="${UI.hint}"></span>
          <button type="button" id="undoBtn" class="${UI.secondary}" disabled>Undo last</button>
        </div>
        ${processButton('Redact and save')}
      </div>
      ${resultArea()}
    </div>
`;

const SAVE = { dpi: 200, quality: 0.85 };

class RedactPdfTool extends Tool {
  constructor() {
    super({ id: 'redact', name: 'Redact PDF', category: 'pdf', needsProcessButton: false, hasOutput: true, template });
    /** @type {Array<{ page: number, x: number, y: number, w: number, h: number, group?: number }>} */
    this.boxes = [];
  }

  getElementsMap() {
    return {
      ...COMMON_ELEMENTS, editor: 'editor', viewer: 'viewer', findForm: 'findForm', findText: 'findText',
      boxCount: 'boxCount', undoBtn: 'undoBtn'
    };
  }

  async setup() {
    const el = this.elements;
    this.viewer = new PdfViewer(el.viewer, { onPage: () => this.renderBoxes() });
    this.viewer.overlay.style.touchAction = 'none';
    this.viewer.overlay.style.cursor = 'crosshair';
    this.viewer.overlay.addEventListener('pointerdown', (event) => this.drawBox(event));
    this.initFileUpload({ acceptTypes: 'application/pdf,.pdf', hideDropZoneOnSelect: false, onFileSelected: (file) => this.open(file) });
    el.findForm.addEventListener('submit', (event) => { event.preventDefault(); this.markMatches(); });
    el.undoBtn.addEventListener('click', () => this.undo());
    el.processBtn.addEventListener('click', () => this.save());
    this.log('Ready. Select a PDF.', 'info');
  }

  async open(file) {
    const el = this.elements;
    setStatus(el.status);
    el.processBtn.disabled = true;
    try {
      const opened = await openPdf(await file.arrayBuffer());
      this.source?.close();
      this.source = opened;
      this.boxes = [];
      el.downloadContainer.style.display = 'none';
      el.dropZone.style.display = 'none';
      el.editor.hidden = false;
      await this.viewer.open(opened.pdf);
      this.log(`Opened ${file.name} (${opened.pageCount} pages).`, 'success');
    } catch (error) {
      setStatus(el.status, `Could not open ${file.name}: ${describePdfError(error)}`, 'error');
      this.log(`Error: ${error.message}`, 'error');
    }
  }

  drawBox(event) {
    if (event.button !== 0 || event.target !== this.viewer.overlay || this.isProcessing) return;
    const start = this.viewer.pointAt(event);
    const box = { page: this.viewer.index, x: start.x, y: start.y, w: 0, h: 0 };
    const element = this.boxElement(box);
    this.viewer.overlay.append(element);
    trackPointer(event, {
      onMove: (move) => {
        const end = this.viewer.pointAt(move);
        Object.assign(box, { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) });
        placeElement(element, box);
      },
      onEnd: (cancelled) => {
        // A tap or a slip is not a box.
        if (!cancelled && box.w > 0.005 && box.h > 0.003) this.boxes.push(box);
        this.renderBoxes();
      }
    });
  }

  boxElement(box) {
    const element = document.createElement('div');
    element.dataset.box = '';
    // Slightly see-through here so a wrong box can be noticed. Solid in the saved file.
    element.style.background = 'rgba(0, 0, 0, 0.82)';
    placeElement(element, box);
    return element;
  }

  renderBoxes() {
    const el = this.elements;
    const here = this.boxes.filter((box) => box.page === this.viewer.index);
    this.viewer.overlay.replaceChildren(...here.map((box) => {
      const element = this.boxElement(box);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '✕';
      remove.setAttribute('aria-label', 'Remove this box');
      // Beside the box, so it can still be seen whether the box covers everything.
      const side = box.x + box.w < 0.88 ? 'left-full ml-1' : 'right-full mr-1';
      remove.className = `absolute ${side} top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-red-600 text-xs text-white`;
      remove.addEventListener('click', () => {
        this.boxes = this.boxes.filter((other) => other !== box);
        this.renderBoxes();
      });
      element.append(remove);
      return element;
    }));
    const pages = new Set(this.boxes.map((box) => box.page)).size;
    el.boxCount.textContent = this.boxes.length
      ? `${this.boxes.length} box${this.boxes.length === 1 ? '' : 'es'} on ${pages} page${pages === 1 ? '' : 's'}`
      : 'Nothing marked yet';
    el.processBtn.disabled = this.isProcessing || !this.boxes.length;
    el.undoBtn.disabled = !this.boxes.length;
  }

  undo() {
    const last = this.boxes.pop();
    // "Mark all" is one action, so it is undone as one.
    if (last?.group) this.boxes = this.boxes.filter((box) => box.group !== last.group);
    this.renderBoxes();
  }

  async markMatches() {
    const { status, findText } = this.elements;
    const query = findText.value.trim().toLowerCase();
    if (!query || !this.source) return;
    const group = Date.now();
    const found = [];
    let hasText = false;
    for (let index = 0; index < this.source.pageCount; index += 1) {
      const page = await this.source.pdf.getPage(index + 1);
      const { items } = await page.getTextContent();
      hasText ||= items.some((item) => item.str.trim());
      found.push(...findInPage(items, page.getViewport({ scale: 1 }), query).map((box) => ({ ...box, page: index, group })));
    }
    this.boxes.push(...found);
    this.renderBoxes();
    if (found.length) {
      const pages = [...new Set(found.map((box) => box.page + 1))];
      setStatus(status, `Marked every match, on page ${pages.join(', ')}. Look at each box before saving, and check for other spellings.`);
      if (!pages.includes(this.viewer.index + 1)) await this.viewer.show(pages[0] - 1);
    } else {
      setStatus(status, hasText
        ? 'No match. Text can be split up or spelled differently inside a PDF, so look through the pages too.'
        : 'This PDF is a scan, so its text cannot be searched. Draw the boxes by hand.', 'warning');
    }
  }

  async save() {
    if (this.isProcessing || !this.boxes.length) return;
    const { status, downloadContainer } = this.elements;
    setStatus(status);
    downloadContainer.style.display = 'none';
    this.startProcessing();
    try {
      const bytes = await picturePdf(this.source.pdf, {
        ...SAVE,
        paint: (context, canvas, index) => {
          context.fillStyle = '#000000';
          for (const { x, y, w, h } of this.boxes.filter((box) => box.page === index)) {
            // Rounded outwards, so no sliver of a letter is left at an edge.
            const left = Math.floor(x * canvas.width);
            const top = Math.floor(y * canvas.height);
            context.fillRect(left, top, Math.ceil((x + w) * canvas.width) - left, Math.ceil((y + h) * canvas.height) - top);
          }
        },
        onPage: (done, total) => this.updateProgress((done / total) * 95)
      });
      // A plain name: the original one may itself give something away.
      this.displayOutputMedia(new Blob([bytes], { type: 'application/pdf' }), null, 'redacted.pdf');
      setStatus(status, `Done (${formatFileSize(bytes.length)}). What was under the boxes is not in this file. Open it and check every page before you share it.`);
      this.endProcessing();
    } catch (error) {
      setStatus(status, `Could not save the PDF: ${error.message}`, 'error');
      this.endProcessing(false);
    }
    this.renderBoxes();
  }

  destroy() {
    this.source?.close();
  }
}

/**
 * Boxes over every match. PDFs store text in runs, so a match may span several; the
 * place inside a run is estimated from its length, with a margin on both sides.
 */
export function findInPage(items, viewport, query) {
  let text = '';
  const runs = [];
  for (const item of items) {
    runs.push({ item, start: text.length });
    text += item.str + (item.hasEOL ? ' ' : '');
  }
  const haystack = text.toLowerCase();
  const boxes = [];
  for (let at = haystack.indexOf(query); at !== -1; at = haystack.indexOf(query, at + query.length)) {
    const end = at + query.length;
    for (const { item, start } of runs) {
      const from = Math.max(at, start) - start;
      const to = Math.min(end, start + item.str.length) - start;
      if (from >= to || !item.str.slice(from, to).trim()) continue;
      const length = item.str.length;
      const margin = item.width / length;
      const left = Math.max(-margin / 2, (from / length) * item.width - margin);
      const right = Math.min(item.width + margin / 2, (to / length) * item.width + margin);
      boxes.push(runBox(item, left, right, viewport));
    }
  }
  return boxes;
}

/** Part of a text run, measured along its baseline, as fractions of the page as displayed. */
function runBox(item, left, right, viewport) {
  const [a, b, c, d, e, f] = item.transform;
  const along = Math.hypot(a, b) || 1;
  const up = Math.hypot(c, d) || 1;
  const height = item.height || up;
  const corners = [[left, -0.3 * height], [right, -0.3 * height], [left, 1.05 * height], [right, 1.05 * height]].map(([x, y]) =>
    viewport.convertToViewportPoint(e + (a / along) * x + (c / up) * y, f + (b / along) * x + (d / up) * y));
  const xs = corners.map(([x]) => x / viewport.width);
  const ys = corners.map(([, y]) => y / viewport.height);
  const x = Math.max(0, Math.min(...xs));
  const y = Math.max(0, Math.min(...ys));
  return { x, y, w: Math.min(1, Math.max(...xs)) - x, h: Math.min(1, Math.max(...ys)) - y };
}

export function initTool() {
  return new RedactPdfTool().init();
}
