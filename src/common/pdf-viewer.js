/**
 * One PDF page at a time, with an overlay that tools put signatures or boxes on.
 * Overlay positions are fractions of the page (0-1), so they survive resizing and are
 * the same whatever resolution the page is later saved at.
 */
import { UI } from './tool-ui.js';
import { renderPage } from './pdf-document.js';

export class PdfViewer {
  /** @param {HTMLElement} root @param {{ onPage?: (index: number) => void }} [options] */
  constructor(root, { onPage } = {}) {
    this.onPage = onPage;
    this.index = 0;
    root.innerHTML = `
      <div class="mb-2 flex items-center justify-between gap-2" data-pages>
        <button type="button" class="${UI.secondary}" data-previous aria-label="Previous page">‹ Previous</button>
        <span class="text-sm text-slate-600 dark:text-slate-300" data-label aria-live="polite"></span>
        <button type="button" class="${UI.secondary}" data-next aria-label="Next page">Next ›</button>
      </div>
      <div class="relative mx-auto select-none border border-slate-300 bg-white shadow-sm dark:border-slate-600" style="max-width: 820px" data-stage>
        <canvas class="block w-full" style="height: auto"></canvas>
        <div class="absolute inset-0 overflow-hidden" data-overlay></div>
      </div>`;
    this.nav = root.querySelector('[data-pages]');
    this.previous = root.querySelector('[data-previous]');
    this.next = root.querySelector('[data-next]');
    this.label = root.querySelector('[data-label]');
    this.stage = root.querySelector('[data-stage]');
    this.canvas = root.querySelector('canvas');
    this.overlay = root.querySelector('[data-overlay]');
    this.previous.addEventListener('click', () => this.show(this.index - 1));
    this.next.addEventListener('click', () => this.show(this.index + 1));
  }

  async open(pdf) {
    this.pdf = pdf;
    this.nav.style.display = pdf.numPages > 1 ? '' : 'none';
    await this.show(0);
  }

  async show(index) {
    if (index < 0 || index >= this.pdf.numPages) return;
    this.index = index;
    this.previous.disabled = index === 0;
    this.next.disabled = index === this.pdf.numPages - 1;
    this.label.textContent = `Page ${index + 1} of ${this.pdf.numPages}`;
    this.overlay.replaceChildren();

    const page = await this.pdf.getPage(index + 1);
    const { width } = page.getViewport({ scale: 1 });
    const pixels = (this.stage.clientWidth || 600) * Math.min(2, window.devicePixelRatio || 1);
    const canvas = await renderPage(page, pixels / width);
    if (this.index !== index) return; // a quicker tap won
    this.canvas.width = canvas.width;
    this.canvas.height = canvas.height;
    this.canvas.getContext('2d').drawImage(canvas, 0, 0);
    this.onPage?.(index);
  }

  /** Where a pointer is, as fractions of the page, kept inside it. */
  pointAt(event) {
    const rect = this.overlay.getBoundingClientRect();
    const clamp = (value) => Math.min(1, Math.max(0, value));
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  }
}

/** Give an overlay element its place on the page. */
export function placeElement(element, { x, y, w, h }) {
  Object.assign(element.style, { position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
}

/**
 * Follow a pointer until it is released, by mouse, finger or pen.
 * @param {PointerEvent} event - The pointerdown
 * @param {{ onMove: (event: PointerEvent) => void, onEnd?: (cancelled: boolean) => void }} handlers
 */
export function trackPointer(event, { onMove, onEnd }) {
  const element = /** @type {HTMLElement} */ (event.currentTarget);
  event.preventDefault();
  element.setPointerCapture(event.pointerId);
  const finish = (last) => {
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerup', finish);
    element.removeEventListener('pointercancel', finish);
    onEnd?.(last.type === 'pointercancel');
  };
  element.addEventListener('pointermove', onMove);
  element.addEventListener('pointerup', finish);
  element.addEventListener('pointercancel', finish);
}
