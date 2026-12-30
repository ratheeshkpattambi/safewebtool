/**
 * Membership Card Wallet — turn a photo of a barcode or QR code into a clean, bright
 * card that is kept in this browser.
 */
import { Tool } from '../common/base.js';
import { COMMON_ELEMENTS, UI, dropZone, resultArea, setStatus } from '../common/tool-ui.js';
import { drawCode, isSquareCode, readCode } from '../common/barcode.js';
import { makePass, walletBarcodes, walletSigner } from '../common/wallet-pass.js';
import { convertHeic, isHeicFile } from '../common/heic.js';

export const template = `
    <div class="tool-container">
      <div id="cards" class="mb-4 grid gap-3 sm:grid-cols-2" aria-label="Your cards"></div>
      ${dropZone({ icon: '💳', title: 'Add a card', hint: 'A photo or screenshot of its barcode or QR code. It stays on this device.', accept: 'image/*,.heic,.heif', button: 'Take or choose a photo' })}
      <form id="cardForm" class="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-600" hidden>
        <div id="codePreview" class="mb-4 flex justify-center rounded-lg bg-white p-3"></div>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="${UI.label}">Name
            <input id="cardName" type="text" maxlength="40" required placeholder="Gym" class="${UI.input}">
          </label>
          <label class="${UI.label}">Colour
            <input id="cardColor" type="color" value="#2563eb" class="${UI.input}" style="padding: 4px">
          </label>
        </div>
        <button type="submit" class="${UI.primary} mt-4 w-full">Save card</button>
      </form>
      ${resultArea()}
      <dialog id="cardView" class="m-0 h-full max-h-none w-full max-w-none bg-white p-0 text-black">
        <div class="flex h-full flex-col items-center justify-center gap-5 p-4">
          <p id="viewName" class="text-2xl font-bold"></p>
          <div id="viewCode" class="flex w-full justify-center"></div>
          <p id="viewText" class="max-w-full break-all text-center text-lg"></p>
          <button type="button" id="addToWallet" class="${UI.primary} min-h-[52px] px-8 text-lg" hidden>Add to Apple Wallet</button>
          <p id="walletNote" role="status" class="max-w-sm text-center text-sm" hidden></p>
          <p class="text-center text-sm text-slate-600">Turn your screen brightness up if it does not scan.</p>
          <div class="flex flex-wrap justify-center gap-3">
            <button type="button" id="closeView" class="${UI.primary}">Close</button>
            <a id="saveImage" class="${UI.secondary} inline-flex items-center dark:bg-slate-200 dark:text-slate-800">Save as picture</a>
            <button type="button" id="deleteCard" class="${UI.danger}">Delete card</button>
          </div>
        </div>
      </dialog>
    </div>
`;

const STORAGE_KEY = 'safewebtool.cards';
const APPLE_DEVICE = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

class CardWalletTool extends Tool {
  constructor() {
    super({ id: 'card-wallet', name: 'Membership Card Wallet', category: 'image', needsProcessButton: false, hasOutput: true, template });
    this.cards = [];
    this.code = null;
    this.wakeLock = null;
  }

  getElementsMap() {
    const { processBtn, ...common } = COMMON_ELEMENTS;
    return {
      ...common,
      ...Object.fromEntries(['cards', 'cardForm', 'codePreview', 'cardName', 'cardColor', 'cardView', 'viewName', 'viewCode', 'viewText', 'closeView', 'saveImage', 'deleteCard', 'addToWallet', 'walletNote'].map((id) => [id, id]))
    };
  }

  async setup() {
    const el = this.elements;
    this.cards = this.load();
    this.initFileUpload({ acceptTypes: 'image/*,.heic,.heif', hideDropZoneOnSelect: false, onFileSelected: (file) => this.scan(file) });
    el.cardForm.addEventListener('submit', (event) => { event.preventDefault(); this.save(); });
    el.closeView.addEventListener('click', () => el.cardView.close());
    el.deleteCard.addEventListener('click', () => this.remove());
    el.cardView.addEventListener('close', () => {
      this.wakeLock?.release().catch(() => {});
      this.wakeLock = null;
    });
    el.addToWallet.addEventListener('click', () => this.addToWallet());
    this.signer = APPLE_DEVICE ? walletSigner() : Promise.resolve(null);
    this.renderCards();
    this.log('Ready. Add a photo of a barcode or QR code.', 'info');
  }

  load() {
    try {
      const cards = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(cards) ? cards.filter((card) => card?.format && Array.isArray(card.bytes)) : [];
    } catch {
      return [];
    }
  }

  /** @returns {boolean} False if this browser refuses to store it, as private windows may */
  store() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cards));
      return true;
    } catch {
      return false;
    }
  }

  async scan(file) {
    const { status, cardForm, codePreview, cardName } = this.elements;
    setStatus(status);
    cardForm.hidden = true;
    this.elements.fileInput.value = ''; // the same photo can be tried again
    this.log(`Looking for a code in ${file.name}...`, 'info');
    try {
      const code = await findCode(file);
      if (!code) {
        setStatus(status, 'No code was found. Fill the photo with the code, hold the phone straight above it, and avoid glare.', 'warning');
        return;
      }
      const canvas = await drawCode(code, 600);
      this.code = code;
      this.styleCode(canvas, code.format, 260);
      codePreview.replaceChildren(canvas);
      cardForm.hidden = false;
      cardName.value = '';
      cardName.focus();
      this.log(`Found a ${code.format} code and copied it exactly.`, 'success');
    } catch (error) {
      setStatus(status, error.message, 'error');
      this.log(`Error: ${error.message}`, 'error');
    }
  }

  styleCode(canvas, format, squareWidth) {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', isSquareCode(format) ? 'Square code' : 'Barcode');
    Object.assign(canvas.style, { width: '100%', maxWidth: `${isSquareCode(format) ? squareWidth : squareWidth * 1.6}px`, imageRendering: 'pixelated' });
  }

  save() {
    const { cardName, cardColor, cardForm, status } = this.elements;
    this.cards.push({ id: crypto.randomUUID(), name: cardName.value.trim() || 'Card', color: cardColor.value, ...this.code });
    cardForm.hidden = true;
    this.renderCards();
    if (this.store()) {
      setStatus(status, 'Saved. Tap the card at the top to open it.');
      this.show(this.cards.at(-1));
    }
    else setStatus(status, 'This browser will not keep the card, perhaps because the window is private. Open it now and save it as a picture.', 'warning');
    this.elements.cards.scrollIntoView({ block: 'center' });
  }

  renderCards() {
    this.elements.cards.replaceChildren(...this.cards.map((card) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.card = card.id;
      button.className = 'flex min-h-[88px] w-full items-end rounded-xl p-4 text-left text-lg font-semibold text-white shadow';
      button.style.background = /^#[0-9a-f]{6}$/i.test(card.color) ? card.color : '#2563eb';
      button.style.textShadow = '0 1px 3px rgba(0, 0, 0, .55)';
      button.textContent = card.name;
      button.addEventListener('click', () => this.show(card));
      return button;
    }));
  }

  async show(card) {
    const el = this.elements;
    // Asked for first: phones only grant it inside the tap.
    navigator.wakeLock?.request('screen').then((lock) => {
      if (el.cardView.open) this.wakeLock = lock;
      else lock.release();
    }).catch(() => {});
    this.shown = card;
    el.viewName.textContent = card.name;
    el.viewText.textContent = /^[\x20-\x7e]{1,40}$/.test(card.text) ? card.text : '';
    el.viewCode.replaceChildren();
    el.addToWallet.hidden = true;
    el.walletNote.hidden = true;
    el.cardView.showModal();
    this.offerWallet(card);
    try {
      const canvas = await drawCode(card, 1000);
      if (this.shown !== card) return;
      this.styleCode(canvas, card.format, 340);
      el.viewCode.replaceChildren(canvas);
      const blob = await pictureOf(canvas, card.name);
      el.saveImage.href = this.createUrl(blob, 'picture');
      el.saveImage.download = `${card.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'card'}.png`;
    } catch (error) {
      el.viewCode.textContent = error.message;
    }
  }

  async offerWallet(card) {
    const { addToWallet, walletNote } = this.elements;
    if (!await this.signer || this.shown !== card) return;
    const possible = !!walletBarcodes(card);
    addToWallet.hidden = !possible;
    walletNote.hidden = possible;
    walletNote.textContent = possible ? '' : 'Apple Wallet cannot show this kind of code. Save it as a picture instead.';
  }

  async addToWallet() {
    const { addToWallet, walletNote } = this.elements;
    addToWallet.disabled = true;
    walletNote.hidden = true;
    try {
      const pass = await makePass(this.shown, await this.signer);
      // Opening the file, rather than downloading it, is what brings up Wallet on an iPhone.
      window.location.assign(this.createUrl(pass, 'pass'));
    } catch (error) {
      walletNote.textContent = error.message;
      walletNote.hidden = false;
    } finally {
      addToWallet.disabled = false;
    }
  }

  remove() {
    if (!window.confirm(`Delete "${this.shown.name}"? This cannot be undone.`)) return;
    this.cards = this.cards.filter((card) => card !== this.shown);
    this.store();
    this.renderCards();
    this.elements.cardView.close();
  }

  destroy() {
    if (this.elements.cardView?.open) this.elements.cardView.close();
    this.wakeLock?.release().catch(() => {});
  }
}

/** Try the photo as it is, then smaller: a blurry code is often clearer when reduced. */
async function findCode(file) {
  const source = await isHeicFile(file) ? await convertHeic(file) : file;
  let bitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch {
    throw new Error('This picture cannot be read. Try a JPG, a PNG or a screenshot.');
  }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const longest = Math.max(bitmap.width, bitmap.height);
  try {
    for (const side of [2400, 1200, 700]) {
      if (side !== 2400 && side >= longest) continue;
      const scale = Math.min(1, side / longest);
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const code = await readCode(context.getImageData(0, 0, canvas.width, canvas.height));
      if (code) return code;
    }
  } finally {
    bitmap.close();
  }
  return null;
}

/** The code with its name above, for the photo library. */
function pictureOf(code, name) {
  const canvas = document.createElement('canvas');
  const header = 110;
  canvas.width = code.width;
  canvas.height = code.height + header;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000000';
  context.font = '600 52px system-ui, sans-serif';
  context.textAlign = 'center';
  context.fillText(name, canvas.width / 2, 78, canvas.width - 40);
  context.drawImage(code, 0, header);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), 'image/png');
  });
}

export function initTool() {
  return new CardWalletTool().init();
}
