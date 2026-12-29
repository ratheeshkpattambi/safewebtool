/**
 * An ordered list of files with move-up, move-down and remove buttons.
 * Buttons rather than drag and drop, so ordering works on touch screens and by keyboard.
 */
import { formatFileSize } from './utils.js';

const BUTTON = 'min-h-[40px] min-w-[40px] rounded-md bg-slate-200 text-slate-800 hover:bg-slate-300 disabled:opacity-40 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600 transition-colors';

export class FileList {
  /**
   * @param {HTMLElement} container
   * @param {{ onChange?: (items: Array<{file: File, note: string}>) => void }} [options]
   */
  constructor(container, { onChange } = {}) {
    this.container = container;
    this.onChange = onChange;
    this.items = [];
  }

  add(file, extra = {}) {
    this.items.push({ file, note: '', ...extra });
    this.render();
  }

  clear() {
    this.items = [];
    this.render();
  }

  move(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= this.items.length) return;
    [this.items[index], this.items[target]] = [this.items[target], this.items[index]];
    this.render();
  }

  remove(index) {
    this.items.splice(index, 1);
    this.render();
  }

  render() {
    this.container.replaceChildren(...this.items.map((item, index) => this.row(item, index)));
    this.onChange?.(this.items);
  }

  row({ file, note }, index) {
    const row = document.createElement('li');
    row.className = 'flex items-center gap-2 rounded-md border border-slate-200 bg-white p-2 dark:border-gray-600 dark:bg-gray-800';
    row.dataset.fileName = file.name;

    // textContent throughout: a file name is untrusted input.
    const label = document.createElement('div');
    label.className = 'min-w-0 flex-1';
    const name = document.createElement('p');
    name.className = 'truncate text-sm font-medium text-slate-800 dark:text-slate-100';
    name.textContent = `${index + 1}. ${file.name}`;
    const details = document.createElement('p');
    details.className = 'text-xs text-slate-500 dark:text-slate-400';
    details.textContent = [formatFileSize(file.size), note].filter(Boolean).join(' · ');
    label.append(name, details);

    row.append(
      label,
      this.button('↑', `Move ${file.name} up`, index === 0, () => this.move(index, -1)),
      this.button('↓', `Move ${file.name} down`, index === this.items.length - 1, () => this.move(index, 1)),
      this.button('✕', `Remove ${file.name}`, false, () => this.remove(index))
    );
    return row;
  }

  button(text, label, disabled, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = BUTTON;
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.disabled = disabled;
    button.addEventListener('click', onClick);
    return button;
  }
}
