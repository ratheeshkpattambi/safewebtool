# CLAUDE.md — SafeWebTool

Privacy-first browser-local tools at safewebtool.com. **Everything runs in the user's browser. No uploads, no server, no login, no ads.** Stack: Vite + Tailwind + vanilla JS ES modules. Tests: Playwright.

## Adding a new tool — follow these 5 steps exactly

1. **Scaffold** (creates module + metadata entry + smoke test, then runs the contract check for you):
   ```bash
   npm run scaffold:tool -- <category>/<tool-id> --name="Tool Name" --icon="🧰" --kind=file
   ```
   `--kind` is one of: `file` (upload + process button), `text` (input→output textareas), `generator` (options→output). Category must be one of: `video`, `image`, `pdf`, `text`, `ml`, `time`.
2. **Implement** the `TODO` inside `src/<category>/<tool-id>.js`. Browser-local logic only.
3. **Fill in SEO** in `src/common/metadata.js`: replace every `FILL IN` placeholder in your tool's entry (description, keywords, howToUse, useCase). See the template below.
4. **Test**:
   ```bash
   npm run test:contract && npm run test:tool -- <category>/<tool-id>
   ```
5. **Regenerate manifests** (required after any metadata change):
   ```bash
   npm run generate:agent-manifest && npm run generate:share-image
   ```

That's it. Do not edit the router or registry — tools are discovered automatically from `src/<category>/<tool-id>.js` + the metadata entry.

## Cardinal Rules

1. **Never send user files/content to any server.** CDN-hosted WASM/ML models are OK; POSTing user data is not.
   The one server function, `/api/wallet`, signs Apple Wallet passes and receives only SHA-1
   fingerprints. Never send it a card's name, number or picture.
2. **No new tracking.** The existing page-view Google Analytics in `src/main.js` stays; never add analytics inside tool modules.
3. **Never edit `tool-registry.js` or `router.js` to add a tool.**
4. **Reuse `src/common/*`.** No copy-paste, no heavy libraries. Page furniture comes from
   `tool-ui.js`, not from pasted markup.
5. **Must work on mobile** (small screens).
6. **Every canonical URL must return 200, never a redirect.** See [URLs & SEO](#urls--seo-read-before-touching-anything-that-emits-a-url).
7. **Never ship a `netlify.toml`, prerenderer or build-config change without `npm run verify:deploy`.** Playwright runs against Vite on localhost and cannot see `netlify.toml` at all — 315 passing tests did not stop a redirect rule from taking the whole site down.

## Tool page content — the rules that keep it safe

Long-form per-tool prose and FAQ live in `src/common/tool-articles.js`, rendered by
`renderToolArticle()`.

- **The same function renders the live page and the prerendered crawler body.** Content
  that appears only in the prerendered HTML is served to Googlebot and never to a human,
  which is cloaking and a manual-action risk. Never add prose to `bodyFor()` in
  `prerender.mjs` that the tool page does not also show.
- **Every claim must be true of the implementation.** The existing entries cite real
  quality defaults, real format lists and real encoder behaviour, read from the source.
  Wrong specifics are worse than no content.
- **Do not template it.** Generated prose with the tool name swapped in is "scaled
  content abuse" under Google's spam policy. Write per tool or leave the entry out —
  `renderToolArticle()` renders nothing for a tool with no entry.
- **Do not add FAQPage or HowTo structured data.** Google restricted FAQ rich results to
  government/health sites in 2023 and deprecated them entirely on 2026-05-07; HowTo died
  in 2023. `metadata.js` still has FAQPage machinery — leave it, but do not invest in it.
  The visible text earns its place for query matching and AI answer engines; the markup
  does not.
- It is in its own module, not `metadata.js`, because that file already ships ~52KB to
  every page in the eager `common` chunk. See `documentation/known-issues.md`.

## Deploy verification — the tests cannot catch an outage

`npm run verify:deploy [origin]` fetches every URL in the sitemap from a **deployed**
origin and asserts each returns 200 with no redirect, carries a canonical matching the
requested path, and is not the SPA shell in disguise. It also checks trailing-slash forms
301 to the canonical rather than 200-ing or looping.

**Run it against a Netlify deploy preview before merging, and against production after
deploying**, for any change to `netlify.toml`, `scripts/prerender.mjs`, `vite.config.js`,
redirects or headers.

On 2026-09-07 a trailing-slash redirect took every URL on the site into an infinite 301
loop, homepage included. The full suite passed — Playwright drives Vite on
`localhost:5173`, which never reads `netlify.toml`. **A green test run is not evidence
that the deployed site serves anything.** Netlify already normalises `/path/` to `/path`
for prerendered files; do not add a redirect for it.

## URLs & SEO — read before touching anything that emits a URL

A canonical pointing at a redirect kept 23 of 30 tool pages out of Google's index for
months, while the site looked perfectly healthy. Full postmortem and verification
commands: [documentation/seo-and-urls.md](documentation/seo-and-urls.md).

- Canonical URLs are **short and extensionless** — `/video/reencode`, never `/video/reencode/`.
- `getCanonicalPathForToolPath()` in `metadata.js` is the **only** source of tool URLs. Never re-derive canonical paths or alias maps in a script.
- The prerenderer writes flat `dist/<route>.html`. Netlify serves those at the bare path with a 200; `<route>/index.html` would only serve at `/route/` and make `/route` a 301.
- The sitemap lists canonical URLs **only, once each** — never both an alias and the tool path it aliases.
- There is **no SPA catch-all rewrite**. A path with no prerendered file is a real 404 (`dist/404.html`). Do not add `/* -> /index.html` back; it served the homepage with a 200 for every unknown URL.

- The prerendered `<main>` body is **the entire link graph a non-JS crawler sees**. It
  must link every tool from the homepage and from its category page. When it did not,
  the only crawlable links were the five nav entries, and Google left 25 tool pages in
  "Discovered - currently not indexed": they were reachable only from `sitemap.xml`, and
  a sitemap-only URL on a low-authority domain simply never gets fetched.

Adding a tool needs none of this — it all derives from the metadata entry.

## ML models — read before touching anything that loads model weights

Model weights are mirrored to a Cloudflare R2 bucket. The sync runbook and the traps
live in [documentation/self-hosted-ml-models.md](documentation/self-hosted-ml-models.md).

- `src/common/ml-models.js` is the **only** source of model ids, pinned revisions, dtypes
  and file lists. Never hardcode a Hugging Face repo id or model URL in a tool module or
  a script — import from it.
- **Every model revision must be a commit SHA, never `main`.** A repo owner
  re-quantising upstream otherwise breaks production with no deploy on our side.
- **Every CDN import must name an exact `x.y.z` version.** `test:contract` rejects floating
  versions, non-SHA model revisions, and model ids hardcoded outside `ml-models.js`.
- **Whisper hears 30 seconds at a time.** Always pass `chunk_length_s` and `stride_length_s`,
  or the rest of the recording is dropped with no error.
- `npm run sync:models` mirrors files to R2. It needs write credentials from `.env`
  (gitignored) — never in CI, never client-side.
- `kokoro-js` hardcodes its voice URLs to huggingface.co and ignores `env.remoteHost`.
  The ML worker needs a fetch shim rewriting Hub URLs, or voices silently bypass the
  mirror. Assert zero requests to `huggingface.co` in tests.
- The site is cross-origin isolated (`COEP: require-corp`, for FFmpeg's SharedArrayBuffer)
  in both prod and dev. Cross-origin model fetches must satisfy CORS or the browser
  blocks them outright.
- **Import Transformers.js from jsdelivr's `+esm` endpoint, version-pinned.** The
  `/dist/transformers.web.min.js` build has an unresolvable bare `onnxruntime-common`
  import; it kills the worker on startup with an empty error, and every tool using it
  reports only "ML worker crashed".
- **Every third-party import inside a Worker must be a DYNAMIC `import()`, never a
  top-level static `import`.** A static import of a cross-origin script at the top of a
  module Worker fails on WebKit — desktop Safari, and (since Apple requires every iOS
  browser to embed WebKit) mobile Safari **and mobile Chrome on iOS** — with "Worker
  load was blocked by Cross-Origin-Embedder-Policy", even when the CDN sends a valid
  `Cross-Origin-Resource-Policy: cross-origin` header. WebKit appears to route a module
  Worker's static imports through the same COEP check as constructing a *nested*
  `Worker()`, which additionally wants the imported resource to send its own
  `Cross-Origin-Embedder-Policy` header — something a generic CDN has no reason to send.
  Chromium does not apply this check. Because the failure happens at module-evaluation
  time, before `self.onmessage` is even registered, it kills the ENTIRE worker — every
  tool sharing it — with no way for that tool's own try/catch to help, since the crash
  happens before the tool's code runs at all. `chromium-mobile` cannot catch this (see
  below); this class of bug is invisible until tested against a real WebKit engine.
- **Bind functions injected into a worker to a name:** `const fn = ${fn.toString()};`, never a
  bare `${fn.toString()}`. The production build renames functions, so the bare form throws
  "fn is not defined" in production only. `test:contract` rejects it, and `npm run test:built`
  runs the worker from the production bundle.
- **Never set `env.remoteHost`.** It is global and would redirect unmirrored models to
  R2, where they 404. The worker's fetch shim routes per repo instead.
- **`page.route` does not intercept Web Worker traffic**, and the Cache API keys on the
  pre-rewrite URL. Neither can prove where model bytes came from — assert on
  `toMirrorUrl()` or `response.url`.
- ML tools need a real end-to-end test (see `tests/ml-text-to-speech.real.spec.js`).
  Two separate outages here rendered a perfect-looking page while the tool was dead.

## Files, memory and lazy code

- **Make object URLs with `this.createUrl(blob, slot)`** (or `displayOutputMedia`). The base
  class releases them when the visitor leaves; a bare `URL.createObjectURL` leaks.
- **A new module in `src/common/` that only some tools need must be added to the lazy list in
  `vite.config.js`**, or every page downloads it.
- **Apple Wallet**: `wallet-pass.js` builds the pass, `netlify/functions/wallet.mjs` signs it.
  The key is the Netlify variable `APPLE_PASS_KEY`; the public certificates are in
  `netlify/wallet-certificates.json`. They expire: `scripts/wallet-certificate.sh` renews them.
- **Redaction always rebuilds every page as a picture.** Never copy "untouched" pages across:
  PDF pages share resources, form fields and links, and can carry the removed content along.
- **A deploy removes the old code files.** A page opened earlier then fails to load a tool;
  `src/common/stale-page.js` reloads it once. Never cache `/assets/*` as `immutable`: Netlify
  sends the same header on a 404, so one unlucky request would break a tool for a year.
- **Large libraries (PDF.js, pdf-lib, ZXing, libheif) are imported inside functions.**

## DO NOT

- DO NOT edit `src/common/tool-registry.js`, `src/router.js`, or `src/common/page-renderers.js` when adding a tool.
- DO NOT import one tool module from another tool module.
- DO NOT rename these DOM IDs (tests depend on them): `dropZone`, `fileInput`, `processBtn`, `progress`, `logHeader`, `logContent`, `downloadContainer`, `input-video`, `output-video`.
- DO NOT hand-edit generated files: `public/llms.txt`, `public/tools.json`, `public/**/agent.json`, `public/og/safewebtool.png`, `public/sitemap.xml`.
- DO NOT emit a canonical URL, `og:url`, JSON-LD `url`, or sitemap `<loc>` that redirects — and DO NOT add a trailing slash to a tool or category URL.
- DO NOT write a second copy of URL/sitemap logic in a script; import from `src/common/`. Two copies drifted once and broke indexing.
- DO NOT invent structured data to silence a Search Console warning (e.g. a `VideoObject` thumbnail for an empty `<video>` placeholder) — describing content that does not exist risks a manual action.
- DO NOT leave `FILL IN` placeholders or empty strings in metadata.
- DO NOT use `libopus` for WebM audio in FFmpeg args — use `libvorbis` (libopus crashes ffmpeg.wasm).
- DO NOT switch FFmpeg back to the multi-threaded core (`@ffmpeg/core-mt`) — it deadlocks mid-encode.
- DO NOT catch errors inside a test and carry on; the test can then never fail.
- DO NOT write a test that asserts only "an element exists" for a tool whose UI renders placeholder rows before processing; assert on real output, or the test passes while the tool is broken.
- DO NOT commit changes to shared files (`base.js`, `metadata.js`, `page-renderers.js`, `tool-registry.js`) without running `npm run test:contract` first.

## Copy-paste metadata template

Every tool needs an entry in the `tools` object in `src/common/metadata.js`. The key is `"<category>/<tool-id>"` and MUST match the file path, `id`, and `category` fields:

```js
'image/photo-rotator': {
  id: 'photo-rotator',                       // must equal the part after the slash
  category: 'image',                         // must equal the part before the slash
  name: 'Photo Rotator',
  description: 'Rotate JPEG, PNG, and WebP photos by 90, 180, or 270 degrees. All processing happens locally in your browser — no uploads.',
  icon: '🔄',
  keywords: ['rotate photo', 'photo rotator', 'rotate image online', 'fix sideways photo', 'free image rotation', 'private image tool'],  // at least 5
  howToUse: [
    'Upload your photo by dropping it or selecting from your device',
    'Choose the rotation angle (90, 180, or 270 degrees)',
    'Click "Rotate Photo" to process',
    'Download the rotated image'
  ],
  useCase: 'Fix sideways phone photos or prepare images for documents without uploading them to a server.',
  related: ['image/resize', 'image/crop']    // optional
},
```

## Copy-paste tool module templates

Every module in `src/<category>/<tool-id>.js` MUST export `template` (HTML string) and `initTool()`. Prefer the scaffold — it generates these for you. Minimal hand-written versions:

### kind: file (upload + process)

```js
import { Tool } from '../common/base.js';

export const template = `
  <div class="tool-container space-y-6">
    <div id="dropZone" class="drop-zone border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-lg p-8 text-center cursor-pointer">
      <input type="file" id="fileInput" class="hidden">
      <button type="button" class="file-select-btn px-4 py-2 bg-blue-600 text-white rounded-md">Select File</button>
      <p class="mt-3 text-sm text-slate-500">or drag and drop a file here</p>
    </div>
    <button id="processBtn" class="w-full bg-blue-600 text-white py-2.5 px-5 rounded-md disabled:opacity-50" disabled>Process</button>
    <div id="progress" class="progress hidden"><div class="progress-fill"></div><span class="progress-text">0%</span></div>
    <div class="log-section">
      <button id="logHeader" class="log-header" type="button">Logs</button>
      <textarea id="logContent" class="log-content" readonly></textarea>
    </div>
  </div>
`;

class MyTool extends Tool {
  constructor() {
    super({ id: 'my-tool', name: 'My Tool', category: 'image',
      needsFileUpload: true, needsProcessButton: true, hasOutput: false, template });
  }
  getElementsMap() {
    return { dropZone: 'dropZone', fileInput: 'fileInput', processBtn: 'processBtn',
      progress: 'progress', logHeader: 'logHeader', logContent: 'logContent' };
  }
  async setup() {
    this.initFileUpload({ acceptTypes: 'image/*',
      onFileSelected: (file) => this.log(`Loaded ${file.name}`, 'success') });
  }
  async processFile(file) {
    this.startProcessing();
    try {
      // browser-local processing here
      this.endProcessing(true);
    } catch (err) {
      this.log(`Error: ${err.message}`, 'error');
      this.endProcessing(false);
    }
  }
}

export function initTool() { return new MyTool().init(); }
```

### kind: text (input → output)

```js
import { Tool } from '../common/base.js';

export const template = `
  <div class="tool-container space-y-4">
    <textarea id="inputText" rows="8" class="w-full p-3 border rounded-md" placeholder="Paste your text here..."></textarea>
    <div class="text-center"><button id="processBtn" class="px-6 py-2 bg-blue-600 text-white rounded-md">Convert</button></div>
    <textarea id="outputText" rows="8" class="w-full p-3 border rounded-md" readonly placeholder="Result..."></textarea>
    <div class="log-section">
      <button id="logHeader" class="log-header" type="button">Logs</button>
      <textarea id="logContent" class="log-content" readonly></textarea>
    </div>
  </div>
`;

class MyTextTool extends Tool {
  constructor() {
    super({ id: 'my-text-tool', name: 'My Text Tool', category: 'text',
      needsFileUpload: false, needsProcessButton: false, hasOutput: true, template });
  }
  getElementsMap() {
    return { inputText: 'inputText', outputText: 'outputText', processBtn: 'processBtn',
      logHeader: 'logHeader', logContent: 'logContent' };
  }
  async setup() {
    this.elements.processBtn?.addEventListener('click', () => {
      this.elements.outputText.value = this.transform(this.elements.inputText.value);
      this.log('Done.', 'success');
    });
  }
  transform(input) { return input; /* your logic */ }
}

export function initTool() { return new MyTextTool().init(); }
```

### kind: generator (options → output)

```js
import { Tool } from '../common/base.js';

export const template = `
  <div class="tool-container space-y-4">
    <div id="options"><!-- option inputs --></div>
    <div class="text-center"><button id="generateBtn" class="px-6 py-2 bg-blue-600 text-white rounded-md">Generate</button></div>
    <textarea id="output" rows="4" class="w-full p-3 border rounded-md font-mono" readonly></textarea>
    <div class="log-section">
      <button id="logHeader" class="log-header" type="button">Logs</button>
      <textarea id="logContent" class="log-content" readonly></textarea>
    </div>
  </div>
`;

class MyGenerator extends Tool {
  constructor() {
    super({ id: 'my-generator', name: 'My Generator', category: 'text',
      needsFileUpload: false, needsProcessButton: false, hasOutput: true, template });
  }
  getElementsMap() {
    return { output: 'output', generateBtn: 'generateBtn', logHeader: 'logHeader', logContent: 'logContent' };
  }
  async setup() {
    this.elements.generateBtn?.addEventListener('click', () => {
      this.elements.output.value = crypto.randomUUID(); // your logic; use crypto for randomness
      this.log('Generated.', 'success');
    });
  }
}

export function initTool() { return new MyGenerator().init(); }
```

## UI conventions

Buttons are colour-coded by meaning — match them so tools feel like one site:

| Colour | Meaning | Examples | Classes |
|---|---|---|---|
| Blue `bg-blue-600` | Primary action | Select File, Process, Format | `px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-sm font-medium` |
| Green `bg-green-600` | Get/save output | Download, Export | same, with `green` |
| Yellow `bg-yellow-600` | Reversible modification | Clear, Reset, Minify | same, with `yellow` |
| Red `bg-red-600` | Irreversible action | Delete, Remove All | same, with `red` |
| Slate `bg-slate-200` | Secondary/neutral | Cancel, Copy | `text-slate-800 dark:bg-slate-700 dark:text-slate-100` |

Add the `file-select-btn` class to any button that opens the file picker — `fileUpload.js`
binds it by delegation.

**Custom footers** are optional. Pass `customFooter: { author, authorUrl, version, links, description, icon }`
to `super()` in a tool's constructor and `footer-manager.js` swaps the site footer while
that tool is mounted, restoring it on navigation away. `author` is required. Three tools
use it (`image/compressor`, `text/json-formatter`, `text/remove-extra-spaces`); most
tools should just omit it.

## Architecture (read only if you need context)

```
src/
  common/
    metadata.js        ← source of truth: categories + tool metadata (SEO, cards, discovery)
    tool-registry.js   ← route parsing + dynamic import glob (never add tool-specific cases)
    page-renderers.js  ← category pages + tool page shell
    base.js            ← Tool base class (logs, progress, process button, upload, data-tool-ready)
    fileUpload.js      ← shared drag/drop (delegated events — survives innerHTML re-renders); `onFilesSelected` for several files
    tool-ui.js         ← drop zone, process button, result area, status line: use in every new tool
    stale-page.js      ← recovers pages left open across a deploy
    size-target.js     ← "fit under this size" controls and units
    pdf-document.js    ← open and draw PDFs (PDF.js), rebuild one from page pictures
    pdf-viewer.js      ← one page at a time with an overlay for signatures and boxes
    barcode.js         ← read and redraw barcodes and QR codes (ZXing)
    file-list.js       ← ordered file list with move/remove buttons
    range-slider.js    ← two-handle range slider dragging (mouse, touch, pen)
    heic.js            ← HEIC detection + lazy libheif decoder
    utils.js           ← addLog, updateProgress, formatFileSize
    footer-manager.js  ← per-tool footers
  <category>/<toolId>.js  ← tool module: export template + initTool()
  video/ffmpeg-utils.js   ← FFmpeg WASM wrapper, presets, error handling
```

Routing: `tool-registry.js` uses `import.meta.glob(['../*/*.js', '!../common/*.js'])` — any `src/<category>/<toolId>.js` with a metadata entry is automatically routable at `/<category>/<toolId>`. New categories: add to `categories` in `metadata.js` first (`id`, `name`, `description`, `icon`, `keywords`).

## Test commands — run in this order

```bash
npm run test:contract                              # fast (<5s), run first, always
npm run test:tool -- <category>/<toolId>           # smoke test one tool
npm run test:tool -- <category>/<toolId> --mobile --real   # mobile + real file
npm run test:ffmpeg                                # FFmpeg CDN load + MT detection (add after ffmpeg-utils.js changes)
npm run test:video-fast                            # all 8 video tools, actual FFmpeg processing (add after FFmpeg/infra changes)
npm run test:built                                 # ML worker on the PRODUCTION bundle, offline — add after ml-loader.js or build changes
npm run test:live                                  # opens and uses the tools on safewebtool.com itself (LIVE_URL=... for a preview)
npm run test:webkit-ios                            # ML real-inference tools on real WebKit (iPhone) — add after ml-loader.js changes
npm run verify:full                                # before PR / cross-cutting changes (runs test:webkit-ios too)
```

GitHub Actions (`.github/workflows/test.yml`) runs `npm run test:ci` on every PR and on `main`:
contract, production-bundle tests, the desktop Chromium suite, and the timer, PDF, size
and card tools on iPhone WebKit, plus every tool opened from the production bundle there.
`live.yml` repeats that on safewebtool.com after each deploy and daily. It does not run the `*.real.spec.js` model downloads, the ML tools on WebKit, or `verify:deploy`; those are still manual, except that `live.yml` runs `verify:deploy` on production.

### When to run which test

| Changed file(s) | Run |
|---|---|
| Any single tool | `test:contract` then `test:tool -- <id>` |
| `ffmpeg-utils.js`, CDN URLs, WASM version | `test:contract` then `test:ffmpeg` then `test:video-fast` |
| `ml-loader.js`, a tool's own inline worker, or any CDN import inside a Worker | `test:contract` then `test:built` then `test:webkit-ios` — **`chromium-mobile` cannot catch this.** It only emulates viewport/UA/touch on desktop Chromium/V8; it does not run WebKit and will not reproduce a WebKit-only bug. iOS requires every browser (including mobile Chrome) to embed WebKit, so `webkit-iphone` is the only project that actually exercises iOS behavior. |
| `base.js`, `fileUpload.js`, routing, or 3+ tools | `verify:full` |
| `netlify.toml`, `prerender.mjs`, `vite.config.js`, redirects, headers | `verify:full` **and `verify:deploy` against a deploy preview** — Playwright cannot see Netlify config |
| Before any PR | `verify:full` |

### Test fixtures

Live in `tests/fixtures/` — `sample.mp4` (11KB), `sample.webm` (4KB), `sample.mp3` (16KB), `sample.wav` (172KB), `sample.gif` (19KB). The tiny MP4 and WebM are used by the fast video processing tests to keep FFmpeg tests under 3 minutes total. Regenerate all fixtures via `npm run dev & node scripts/generate-test-fixtures.mjs`.

### Adding a new video tool

After implementation run `npm run test:video-fast` to verify it processes the tiny fixture correctly. If the tool needs a special input format, add a one-off fixture to `tests/fixtures/` and extend `tests/video-processing.spec.js`.

## Video tools — extra rules

- **Single-threaded core only.** `@ffmpeg/core-mt` deadlocks mid-encode (hangs forever, no error). It broke video/gif and any real-size file while the 11KB fixture still passed. 0.12.10 is the latest MT build and is still affected; self-hosting the wasm does not help — the deadlock is in the compiled code, not the delivery.
- **Never probe with a bare `ffmpeg -i <file>`** — no output file means exit code 1 by design, and `executeFFmpeg` throws on non-zero. Use `-vframes 1 -f null -` (exits 0, same metadata).
- **FFmpeg loads lazily inside `processFile()`.** Selecting a file downloads nothing — a test must click Process or it waits forever.
- `tests/video-processing.spec.js` is `serial`: the first failure blocks every later test. Read "did not run" in the output, not just the failure count.
- FFmpeg WASM is slow: prefer fast presets (H.264 `ultrafast`, VP8/`libvpx` over VP9).
- WebM audio: `libvorbis`, never `libopus` (crashes `@ffmpeg/core@0.12.10`). See `getFastWebMEncodeArgs` in `src/video/ffmpeg-utils.js`.
- Check FFmpeg exit codes in `ffmpeg-utils.js` — empty output means a decode/encode error, not success.
- Every video tool page needs: log panel, progress bar, output preview, download link. Validate with `tests/video-ui-consistency.spec.js`.
- Keep `@ffmpeg/core` version in sync across `package.json`, CDN URLs in `ffmpeg-utils.js`, and `scripts/copy-ffmpeg-files.mjs`.

## Debugging quick reference

- Browser error "'text/html' is not a valid JavaScript MIME type" = broken module import (bad export / syntax error in a shared file). Run `npm run test:contract` to locate it.
- Upload button dead after re-render: duplicate `fileUpload.js` initialization — it uses delegated events; initialize once.
- Playwright mobile clicks intercepted: use `scrollIntoViewIfNeeded()` + `click({ force: true })`.

## Before every PR

- [ ] `npm run test:contract` passes
- [ ] `npm run test:tool -- <category>/<toolId>` passes for changed tools
- [ ] `npm run verify:full` passes for cross-cutting changes
- [ ] `npm run verify:deploy` passes against the deploy preview if Netlify/build config changed
- [ ] No router/registry edits, no server calls in tool logic
- [ ] Manifests regenerated if metadata changed (`npm run generate:agent-manifest && npm run generate:share-image`)

## Where the docs are

Three files, and that is deliberate — everything else was history and has been deleted
(it is still in `git log`). Keep it that way: fix the code, then delete the entry, rather
than writing a new dated document.

| File | What it is | Read it when |
|---|---|---|
| `CLAUDE.md` (this file) | The contributor and agent guide. Rules, workflow, templates. | Always. Start here. |
| `documentation/seo-and-urls.md` | URL/canonical invariants + verification commands. | Before touching anything that emits a URL. |
| `documentation/self-hosted-ml-models.md` | R2 mirror runbook: sync, rewrite shim, traps. | Before touching model weights or `ml-models.js`. |
| `documentation/known-issues.md` | Live list of open defects and planned work. | Picking up architectural work; delete entries as you fix them. |

`README.md` is for users and first-time visitors, not contributors — keep contributor
detail out of it.
