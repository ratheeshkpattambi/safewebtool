/**
 * Recovery for pages left open across a deploy.
 *
 * Every deploy renames the code files and removes the old ones, so a page opened before it
 * asks for files that are gone. Safari reports that as "Importing a module script failed."
 * A failed import is remembered by the browser, so only a reload can fix it.
 */
const KEY = 'safewebtool.reloaded';
const RETRY_AFTER_MS = 60_000;

/**
 * Reload the current address, at most once a minute so a real outage cannot loop.
 * @returns {boolean} true when the page is reloading
 */
export function reloadForNewVersion() {
  if (navigator.onLine === false) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < RETRY_AFTER_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false; // Without storage there is no way to stop a loop.
  }
  window.location.reload();
  return true;
}

/** What to tell a visitor when code could not be loaded. */
export function loadProblemMessage() {
  return navigator.onLine === false
    ? 'You seem to be offline. Connect to the internet and reload the page.'
    : 'Part of this page could not be loaded. Reload the page to get the newest version.';
}

function showReloadBar() {
  if (document.getElementById('reloadBar')) return;
  const bar = document.createElement('div');
  bar.id = 'reloadBar';
  bar.setAttribute('role', 'alert');
  bar.className = 'fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-3 bg-slate-900 p-4 text-sm text-white';
  const text = document.createElement('span');
  text.textContent = loadProblemMessage();
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'min-h-[44px] rounded-md bg-blue-600 px-6 py-2 font-medium text-white';
  button.textContent = 'Reload';
  button.addEventListener('click', () => window.location.reload());
  bar.append(text, button);
  document.body.append(bar);
}

/**
 * Vite fires this for any code file that fails to load. The page is not reloaded here,
 * because someone may have a file open; they get a button instead.
 */
export function watchForStalePage() {
  window.addEventListener('vite:preloadError', showReloadBar);
}
