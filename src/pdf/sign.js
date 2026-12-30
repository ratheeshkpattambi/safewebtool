/**
 * Sign PDF — put a drawn, typed or photographed signature, a date or text on a PDF.
 * Everything placed is a picture with a clear background, stored on top of the page.
 */
import { Tool } from '../common/base.js';
import { COMMON_ELEMENTS, UI, dropZone, processButton, resultArea, setStatus } from '../common/tool-ui.js';
import { describePdfError, openPdf } from '../common/pdf-document.js';
import { PdfViewer, placeElement, trackPointer } from '../common/pdf-viewer.js';
import { formatFileSize } from '../common/utils.js';

const TABS = [['draw', 'Draw'], ['type', 'Type'], ['upload', 'Photo']];

export const template = `
    <div class="tool-container">
      ${dropZone({ icon: '✍️', title: 'Drop a PDF to sign', hint: 'Signed on your device, never uploaded.', accept: 'application/pdf,.pdf', button: 'Select PDF' })}
      <div id="editor" hidden>
        <div class="rounded-xl border border-slate-200 p-4 dark:border-slate-600">
          <div class="mb-3 flex gap-2" role="tablist" aria-label="Signature">
            ${TABS.map(([id, label]) => `<button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-controls="panel-${id}" class="${UI.secondary} aria-selected:bg-blue-600 aria-selected:text-white">${label}</button>`).join('')}
          </div>
          <div id="panel-draw" role="tabpanel" aria-labelledby="tab-draw">
            <canvas id="pad" class="block w-full rounded-lg border border-slate-300 bg-white" style="height: 170px; touch-action: none; cursor: crosshair" aria-label="Draw your signature here"></canvas>
          </div>
          <div id="panel-type" role="tabpanel" aria-labelledby="tab-type" hidden>
            <input id="typedName" type="text" autocomplete="name" aria-label="Your name" placeholder="Your name" class="${UI.input}" style="font: italic 30px 'Snell Roundhand', 'Segoe Script', 'Brush Script MT', 'Apple Chancery', cursive; min-height: 64px">
          </div>
          <div id="panel-upload" role="tabpanel" aria-labelledby="tab-upload" hidden>
            <label class="${UI.label}">A photo of your signature on white paper
              <input id="signaturePhoto" type="file" accept="image/*" class="${UI.input}">
            </label>
            <p class="${UI.hint} mt-2">The paper is made see-through.</p>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" id="addSignature" class="${UI.primary}">Place signature</button>
            <button type="button" id="clearPad" class="${UI.secondary}">Clear</button>
            <button type="button" id="addDate" class="${UI.secondary}">Add today’s date</button>
          </div>
          <form id="textForm" class="mt-3 flex gap-2">
            <input id="extraText" type="text" aria-label="Other text to add" placeholder="Other text: name, initials, ✓" class="${UI.input}">
            <button type="submit" class="${UI.secondary} shrink-0">Add text</button>
          </form>
        </div>
        <p class="${UI.hint} my-3">Drag to move. Drag the blue corner to resize.</p>
        <div id="viewer"></div>
        ${processButton('Save signed PDF')}
      </div>
      ${resultArea()}
    </div>
`;

const INK = '#10204f';

class SignPdfTool extends Tool {
  constructor() {
    super({ id: 'sign', name: 'Sign PDF', category: 'pdf', needsProcessButton: false, hasOutput: true, template });
    /** @type {Array<{ page: number, x: number, y: number, w: number, h: number, image: string, label: string }>} */
    this.items = [];
    this.tab = 'draw';
    this.strokes = 0;
    /** Only this one shows its buttons; on a phone they would cover its neighbours. */
    this.selected = null;
  }

  getElementsMap() {
    return {
      ...COMMON_ELEMENTS,
      ...Object.fromEntries(['editor', 'viewer', 'pad', 'typedName', 'signaturePhoto', 'addSignature', 'clearPad', 'addDate', 'textForm', 'extraText'].map((id) => [id, id]))
    };
  }

  async setup() {
    const el = this.elements;
    this.viewer = new PdfViewer(el.viewer, { onPage: () => this.renderItems() });
    this.initFileUpload({ acceptTypes: 'application/pdf,.pdf', hideDropZoneOnSelect: false, onFileSelected: (file) => this.open(file) });
    document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => this.showTab(button.dataset.tab)));
    el.pad.addEventListener('pointerdown', (event) => this.drawStroke(event));
    el.clearPad.addEventListener('click', () => this.clearPad());
    el.addSignature.addEventListener('click', () => this.addSignature());
    el.addDate.addEventListener('click', () => this.addText(new Date().toLocaleDateString()));
    el.textForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (el.extraText.value.trim()) this.addText(el.extraText.value.trim());
      el.extraText.value = '';
    });
    el.processBtn.addEventListener('click', () => this.save());
    this.showTab('draw');
    this.log('Ready. Select a PDF.', 'info');
  }

  async open(file) {
    const el = this.elements;
    setStatus(el.status);
    el.processBtn.disabled = true;
    try {
      const bytes = await file.arrayBuffer();
      const { PDFDocument } = await import('@cantoo/pdf-lib');
      await PDFDocument.load(bytes, { updateMetadata: false }); // must also be writable
      const opened = await openPdf(bytes);
      this.source?.close();
      this.source = opened;
      this.file = file;
      this.items = [];
      el.downloadContainer.style.display = 'none';
      el.dropZone.style.display = 'none';
      el.editor.hidden = false;
      this.clearPad();
      if (new TextDecoder('latin1').decode(bytes).includes('/ByteRange')) {
        setStatus(el.status, 'This PDF already has a digital signature. Adding anything to it will make that signature invalid.', 'warning');
      }
      await this.viewer.open(opened.pdf);
      this.log(`Opened ${file.name} (${opened.pageCount} pages).`, 'success');
    } catch (error) {
      setStatus(el.status, `Could not open ${file.name}: ${describePdfError(error)}`, 'error');
      this.log(`Error: ${error.message}`, 'error');
    }
  }

  showTab(tab) {
    this.tab = tab;
    for (const [id] of TABS) {
      document.getElementById(`tab-${id}`).setAttribute('aria-selected', String(id === tab));
      document.getElementById(`panel-${id}`).hidden = id !== tab;
    }
    this.elements.clearPad.hidden = tab !== 'draw';
  }

  clearPad() {
    const { pad } = this.elements;
    const ratio = Math.max(2, window.devicePixelRatio || 1);
    pad.width = Math.round(pad.clientWidth * ratio);
    pad.height = Math.round(pad.clientHeight * ratio);
    const context = pad.getContext('2d');
    context.scale(ratio, ratio);
    Object.assign(context, { lineWidth: 2.6, lineCap: 'round', lineJoin: 'round', strokeStyle: INK, fillStyle: INK });
    this.strokes = 0;
  }

  drawStroke(event) {
    if (event.button !== 0) return;
    const { pad } = this.elements;
    const context = pad.getContext('2d');
    const at = (e) => {
      const rect = pad.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    let last = at(event);
    let middle = last;
    context.beginPath();
    context.arc(last.x, last.y, 1.3, 0, Math.PI * 2); // so a dot on an i shows
    context.fill();
    this.strokes += 1;
    trackPointer(event, {
      onMove: (move) => {
        // Curves through midpoints look like ink; straight segments look like a computer.
        for (const e of move.getCoalescedEvents?.().length ? move.getCoalescedEvents() : [move]) {
          const next = at(e);
          const nextMiddle = { x: (last.x + next.x) / 2, y: (last.y + next.y) / 2 };
          context.beginPath();
          context.moveTo(middle.x, middle.y);
          context.quadraticCurveTo(last.x, last.y, nextMiddle.x, nextMiddle.y);
          context.stroke();
          last = next;
          middle = nextMiddle;
        }
      }
    });
  }

  async addSignature() {
    const { status, pad, typedName, signaturePhoto } = this.elements;
    setStatus(status);
    try {
      if (this.tab === 'draw') {
        if (!this.strokes) throw new Error('Draw your signature in the box first.');
        this.addItem(trim(pad), 'Signature', 0.32);
      } else if (this.tab === 'type') {
        if (!typedName.value.trim()) throw new Error('Type your name first.');
        this.addItem(trim(textCanvas(typedName.value.trim(), getComputedStyle(typedName).fontFamily, 'italic')), 'Signature', 0.32);
      } else {
        const file = signaturePhoto.files[0];
        if (!file) throw new Error('Choose a photo of your signature first.');
        this.addItem(trim(await inkFromPhoto(file)), 'Signature', 0.32);
      }
    } catch (error) {
      setStatus(status, error.message, 'error');
    }
  }

  addText(text) {
    const canvas = trim(textCanvas(text, 'Helvetica, Arial, sans-serif'));
    // 96px letters drawn for a size of about 11pt on an A4 page.
    this.addItem(canvas, text, Math.min(0.8, (canvas.width / 96) * 11 / 595));
  }

  addItem(canvas, label, width) {
    const page = this.viewer.canvas;
    const height = width * (canvas.height / canvas.width) * (page.width / page.height);
    const offset = (this.items.filter((item) => item.page === this.viewer.index).length % 5) * 0.08;
    const item = {
      page: this.viewer.index, x: Math.min(0.5 - width / 2, 1 - width), y: Math.min(0.55 + offset, 1 - height),
      w: width, h: height, image: canvas.toDataURL('image/png'), label
    };
    this.items.push(item);
    this.selected = item;
    this.renderItems();
    this.viewer.overlay.lastElementChild?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  renderItems() {
    const here = this.items.filter((item) => item.page === this.viewer.index);
    this.viewer.overlay.replaceChildren(...here.map((item) => this.itemElement(item)));
    this.elements.processBtn.disabled = this.isProcessing || !this.items.length;
  }

  select(item) {
    this.selected = item;
    for (const element of this.viewer.overlay.children) element.dispatchEvent(new Event('selectionchanged'));
  }

  itemElement(item) {
    const element = document.createElement('div');
    element.dataset.item = item.label;
    element.tabIndex = 0;
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', `${item.label}. Arrow keys move it, plus and minus resize it, Delete removes it.`);
    Object.assign(element.style, { touchAction: 'none', cursor: 'move' });
    const update = (changes) => {
      Object.assign(item, changes);
      item.x = Math.min(1 - item.w, Math.max(0, item.x));
      item.y = Math.min(1 - item.h, Math.max(0, item.y));
      placeElement(element, item);
    };
    const resize = (width) => {
      const ratio = item.h / item.w;
      const w = Math.min(1 - item.x, (1 - item.y) / ratio, Math.max(0.02, width));
      update({ w, h: w * ratio });
    };
    const remove = () => {
      this.items = this.items.filter((other) => other !== item);
      this.renderItems();
    };

    const image = document.createElement('img');
    image.src = item.image;
    image.alt = '';
    image.draggable = false;
    image.className = 'pointer-events-none block h-full w-full';
    const corner = document.createElement('span');
    corner.dataset.resize = '';
    corner.className = 'absolute -bottom-3 -right-3 h-7 w-7 rounded-full border-4 border-white bg-blue-600 shadow';
    Object.assign(corner.style, { touchAction: 'none', cursor: 'nwse-resize' });
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '✕';
    close.setAttribute('aria-label', `Remove ${item.label}`);
    close.className = 'absolute -right-3 -top-3 h-7 w-7 rounded-full bg-red-600 text-xs text-white shadow';
    close.addEventListener('pointerdown', (event) => event.stopPropagation());
    close.addEventListener('click', remove);
    element.append(image, corner, close);
    placeElement(element, item);
    const showSelected = () => {
      const active = this.selected === item;
      element.className = active ? 'outline-dashed outline-1 outline-blue-500' : '';
      element.style.zIndex = active ? '1' : '';
      corner.hidden = close.hidden = !active;
    };
    element.addEventListener('selectionchanged', showSelected);
    element.addEventListener('focus', () => this.select(item));
    showSelected();

    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const start = this.viewer.pointAt(event);
      const from = { x: item.x, y: item.y };
      element.focus();
      trackPointer(event, {
        onMove: (move) => {
          const now = this.viewer.pointAt(move);
          update({ x: from.x + now.x - start.x, y: from.y + now.y - start.y });
        }
      });
    });
    corner.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      trackPointer(event, { onMove: (move) => resize(this.viewer.pointAt(move).x - item.x) });
    });
    element.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 0.05 : 0.005;
      const actions = {
        ArrowLeft: () => update({ x: item.x - step }), ArrowRight: () => update({ x: item.x + step }),
        ArrowUp: () => update({ y: item.y - step }), ArrowDown: () => update({ y: item.y + step }),
        '+': () => resize(item.w * 1.05), '=': () => resize(item.w * 1.05), '-': () => resize(item.w * 0.95),
        Delete: remove, Backspace: remove
      };
      if (event.target !== element || !actions[event.key]) return;
      event.preventDefault();
      actions[event.key]();
    });
    return element;
  }

  async save() {
    if (this.isProcessing || !this.items.length) return;
    const { status, downloadContainer } = this.elements;
    setStatus(status);
    downloadContainer.style.display = 'none';
    this.startProcessing();
    try {
      const { PDFDocument, degrees } = await import('@cantoo/pdf-lib');
      const doc = await PDFDocument.load(await this.file.arrayBuffer(), { updateMetadata: false });
      const pages = doc.getPages();
      for (const item of this.items) {
        const image = await doc.embedPng(item.image);
        const viewport = (await this.source.pdf.getPage(item.page + 1)).getViewport({ scale: 1 });
        const { rotation, ...place } = toPageSpace(item, viewport);
        pages[item.page].drawImage(image, { ...place, rotate: degrees(rotation) });
      }
      const blob = new Blob([await doc.save()], { type: 'application/pdf' });
      this.displayOutputMedia(blob, null, this.file.name.replace(/(\.pdf)?$/i, '-signed.pdf'));
      setStatus(status, `Done (${formatFileSize(blob.size)}). Open it once to check that everything is where you want it.`);
      this.endProcessing();
    } catch (error) {
      setStatus(status, `Could not save the PDF: ${error.message}`, 'error');
      this.endProcessing(false);
    }
    this.renderItems();
  }

  destroy() {
    this.source?.close();
  }
}

/**
 * From fractions of the page as seen to PDF units. Going through the viewport handles
 * pages that are stored sideways or whose visible area does not start at zero.
 */
export function toPageSpace({ x, y, w, h }, viewport) {
  const point = (fx, fy) => viewport.convertToPdfPoint(fx * viewport.width, fy * viewport.height);
  const [left, bottom] = point(x, y + h);
  const [rightX, rightY] = point(x + w, y + h);
  const [topX, topY] = point(x, y);
  return {
    x: left, y: bottom,
    width: Math.hypot(rightX - left, rightY - bottom),
    height: Math.hypot(topX - left, topY - bottom),
    rotation: viewport.rotation
  };
}

function textCanvas(text, family, style = '') {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const font = `${style} 96px ${family}`;
  context.font = font;
  canvas.width = Math.min(6000, Math.ceil(context.measureText(text).width) + 120);
  canvas.height = 220;
  context.font = font; // resizing a canvas resets it
  context.fillStyle = INK;
  context.fillText(text, 60, 140);
  return canvas;
}

/** Keep the ink, drop the paper: the lighter a pixel, the more see-through it becomes. */
async function inkFromPhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This photo cannot be read. Try a JPG or PNG.');
  }
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  const lightness = (i) => data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  // Photographed paper is grey rather than white, so measure this photo's own paper.
  const histogram = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) histogram[Math.round(lightness(i))] += 1;
  let paper = 255;
  for (let seen = 0; paper > 0 && seen < (data.length / 4) * 0.5; paper -= 1) seen += histogram[paper];
  const clear = paper * 0.82;
  const solid = paper * 0.5;
  for (let i = 0; i < data.length; i += 4) {
    const ink = Math.min(1, Math.max(0, (clear - lightness(i)) / (clear - solid)));
    data[i + 3] = Math.round(data[i + 3] * ink);
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** Cut away the empty border. */
function trim(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 40) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) throw new Error('No signature was found. Try a darker pen or a clearer photo.');
  const result = document.createElement('canvas');
  result.width = right - left + 1;
  result.height = bottom - top + 1;
  result.getContext('2d').drawImage(canvas, -left, -top);
  return result;
}

export function initTool() {
  return new SignPdfTool().init();
}
