/**
 * "Make it fit under this size" controls, shared by the tools that aim at an upload limit.
 *
 * Sizes are counted in thousands (1 MB = 1,000,000 bytes). Some sites count in 1024s,
 * which is more generous, so a file made here passes either way.
 */
import { UI } from './tool-ui.js';

const UNITS = { KB: 1000, MB: 1_000_000 };

/** @param {{ label: string, sizes: Array<[string, string?]>, selected: string, unit: 'KB' | 'MB' }} options */
export function sizeTarget({ label, sizes, selected, unit }) {
  return `
      <div class="mt-4 grid gap-4 md:grid-cols-2">
        <label class="${UI.label}">${label}
          <select id="targetSize" class="${UI.input}">
            ${sizes.map(([size, note]) => `<option value="${size}"${size === selected ? ' selected' : ''}>${size}${note ? ` (${note})` : ''}</option>`).join('')}
            <option value="custom">Another size…</option>
          </select>
        </label>
        <label id="customSizeRow" class="${UI.label}" hidden>Size in ${unit}
          <input id="customSize" data-unit="${unit}" type="number" inputmode="decimal" min="1" step="any" class="${UI.input}">
        </label>
      </div>`;
}

export function setupSizeTarget() {
  const select = /** @type {HTMLSelectElement} */ (document.getElementById('targetSize'));
  const row = document.getElementById('customSizeRow');
  select.addEventListener('change', () => { row.hidden = select.value !== 'custom'; });
}

/** @returns {{ bytes: number, text: string }} Bytes is NaN if the custom box makes no sense */
export function readSizeTarget() {
  const select = /** @type {HTMLSelectElement} */ (document.getElementById('targetSize'));
  const custom = /** @type {HTMLInputElement} */ (document.getElementById('customSize'));
  const [amount, unit] = select.value === 'custom' ? [custom.value, custom.dataset.unit] : select.value.split(' ');
  const number = Number(amount);
  return { bytes: number > 0 ? Math.floor(number * UNITS[unit]) : NaN, text: `${amount} ${unit}` };
}

/** File size in the same units as the target, so the two can be compared at a glance. */
export function describeSize(bytes) {
  return bytes < UNITS.MB ? `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} KB` : `${(bytes / UNITS.MB).toFixed(2)} MB`;
}
