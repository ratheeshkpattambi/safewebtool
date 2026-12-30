/**
 * The page furniture every file tool needs. Use these in a tool's `template` instead of
 * pasting the markup: the ids and classes are what base.js, utils.js, fileUpload.js and
 * the tests look for.
 */

/** Class strings for controls that tools lay out themselves. */
export const UI = {
  label: 'flex flex-col gap-2 font-medium text-slate-700 dark:text-slate-300',
  input: 'min-h-[44px] w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-base font-normal bg-white dark:bg-gray-700 text-slate-900 dark:text-slate-100',
  primary: 'min-h-[44px] px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed',
  secondary: 'min-h-[44px] px-4 py-2 bg-slate-200 text-slate-800 rounded-lg hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600 transition-colors text-sm font-medium disabled:opacity-40',
  danger: 'min-h-[44px] px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium disabled:opacity-40',
  hint: 'text-sm font-normal text-slate-500 dark:text-slate-400'
};

/** @param {{ icon: string, title: string, hint: string, accept: string, button: string, multiple?: boolean }} options */
export function dropZone({ icon, title, hint, accept, button, multiple = false }) {
  return `
      <div id="dropZone" class="flex flex-col items-center justify-center p-8 text-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors">
        <div class="text-5xl mb-3" aria-hidden="true">${icon}</div>
        <p class="text-slate-600 dark:text-slate-300 text-lg mb-1">${title}</p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-3">${hint}</p>
        <input type="file" id="fileInput" class="hidden" accept="${accept}"${multiple ? ' multiple' : ''}>
        <button type="button" class="file-select-btn ${UI.primary}">${button}</button>
      </div>`;
}

/** The full-width button that starts the work. Disabled until there is something to do. */
export function processButton(text) {
  return `
      <button type="button" id="processBtn" class="mt-4 w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>${text}</button>`;
}

/** Progress bar, result area and log panel, in the order every tool shows them. */
export function resultArea() {
  return `
      <div id="progress" class="my-4 bg-slate-200 dark:bg-gray-700 rounded-full overflow-hidden" style="display: none;">
        <div class="h-5 bg-blue-600 dark:bg-blue-500 rounded-full transition-all duration-300 ease-in-out" style="width: 0%;"></div>
        <div class="text-center text-xs font-medium text-slate-700 dark:text-slate-300 -mt-4 leading-5 progress-text">0%</div>
      </div>
      <p id="status" role="status" class="mt-4 rounded-lg p-3 text-sm" hidden></p>
      <div id="downloadContainer" class="mt-4" style="display: none;"></div>

      <div id="logHeader" class="mt-6 bg-slate-100 dark:bg-gray-700 p-2.5 rounded-md cursor-pointer flex justify-between items-center transition-colors hover:bg-slate-200 dark:hover:bg-gray-600">
        <span class="font-medium text-slate-700 dark:text-slate-300">Logs</span>
        <span id="logToggle" class="text-slate-500 dark:text-slate-400 transform transition-transform">▼</span>
      </div>
      <textarea id="logContent" class="w-full h-48 p-4 rounded-b-md mt-px font-mono text-xs resize-none bg-slate-100 dark:bg-gray-700 text-slate-700 dark:text-slate-300 border-0 focus:outline-none transition-colors" readonly placeholder="Logs will appear here..."></textarea>`;
}

/** Element map entries for everything above. */
export const COMMON_ELEMENTS = Object.fromEntries(
  ['dropZone', 'fileInput', 'processBtn', 'progress', 'status', 'downloadContainer', 'logHeader', 'logContent'].map((id) => [id, id])
);

const STATUS_COLOURS = {
  success: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100',
  warning: 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100',
  error: 'bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-100'
};

/**
 * Say how it went, in the page rather than only in the collapsed log. Empty text hides it.
 * @param {HTMLElement} element @param {string} [text] @param {'success' | 'warning' | 'error'} [kind]
 */
export function setStatus(element, text = '', kind = 'success') {
  element.hidden = !text;
  element.textContent = text;
  element.className = `mt-4 rounded-lg p-3 text-sm ${STATUS_COLOURS[kind]}`;
}
