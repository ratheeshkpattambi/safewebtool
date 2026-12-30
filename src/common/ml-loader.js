/**
 * Browser-local ML inference manager.
 *
 * Creates a Worker via Blob URL (same pattern as ml/transcribe.js) so Vite
 * bundling and cross-origin isolation never interfere. Keeps one Worker alive
 * per page session; the worker caches the last loaded model so switching tools
 * that share a model (e.g. summarize + tone both use SmolLM2-360M) only
 * downloads once.
 */

import { MODEL_HOST, PINNED_REVISIONS, getModel, toMirrorUrl } from './ml-models.js';

/*
 * MUST be the `+esm` build, and MUST be version-pinned.
 *
 * `@huggingface/transformers@3/dist/transformers.web.min.js` — the URL this file used
 * previously — contains a bare `import ... from "onnxruntime-common"` that no browser
 * can resolve, so the worker died on startup with an empty ErrorEvent and every tool
 * built on it (summarize, tone, grammar-fix) silently reported "ML worker crashed".
 * jsdelivr's `+esm` endpoint rewrites bare specifiers; the `/dist/` file does not.
 *
 * The floating `@3` range is also how this broke without a deploy — the same class of
 * failure that motivated pinning model revisions in ml-models.js.
 *
 * This URL is the ONLY place the Transformers.js version is declared. The npm package
 * was removed from package.json because nothing ever imported it — it was dead weight
 * that only dragged in `sharp`, a Node-side image library that never reaches the
 * browser but did carry four libvips CVEs. Bump the version here, not in package.json.
 */
const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.6.3/+esm';

/**
 * kokoro-js ships a self-contained web build that bundles its OWN copy of
 * Transformers.js. Configuring `env` from the import above therefore does not affect
 * it — its env must be set on the module's own export (see getTTS).
 */
const KOKORO_URL = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js';

/**
 * Reject if `promise` doesn't settle within `ms`.
 *
 * Self-contained (no closure over module scope) because ml-loader.js injects it into
 * the worker via .toString() — a blob worker cannot import by relative path. See its
 * use in the text-to-speech branch of self.onmessage: kokoro-js's bundled
 * onnxruntime-web ships only the threaded WASM binary (confirmed by inspecting
 * kokoro.web.js — there is no non-threaded fallback file at all), so it unconditionally
 * spawns a nested "em-pthread" Worker for model init/inference on this
 * cross-origin-isolated site, even with wasm.numThreads forced to 1. That nested worker
 * has completed correctly in every environment this was tested against, but a stuck or
 * silently-failed pthread handshake on real, memory-constrained iOS hardware — which
 * neither desktop Chromium nor desktop WebKit reproduces — would otherwise hang forever
 * with the UI stuck at "Downloaded onnx/model_quantized.onnx" and no further signal.
 * This turns that into a real, user-visible, recoverable error instead.
 */
export function withTimeout(promise, ms, message) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

// Inline worker source — avoids file URL / Vite bundling issues.
// Uses transformers.web.min.js (the browser-specific ESM build of v3).
//
// MODEL_HOST and the pinned revisions are interpolated as JSON because a blob worker
// has no module base URL and so cannot import ml-models.js by relative path.
const WORKER_SOURCE = `
const MODEL_HOST = ${JSON.stringify(MODEL_HOST)};
const PINNED_REVISIONS = ${JSON.stringify(PINNED_REVISIONS)};
const HF_HOST = 'https://huggingface.co/';

/*
 * Transformers.js is loaded with a DYNAMIC import, not a top-level static one.
 *
 * A static \`import ... from TRANSFORMERS_URL\` at the top of this module worker fails
 * on WebKit (desktop Safari, and — since Apple requires every iOS browser to embed
 * WebKit — mobile Safari AND mobile Chrome on iOS) with "Worker load was blocked by
 * Cross-Origin-Embedder-Policy", even though jsdelivr sends a valid
 * Cross-Origin-Resource-Policy: cross-origin header. WebKit appears to route a module
 * worker's static imports through the same COEP check as constructing a nested
 * Worker(), which additionally wants the imported resource to itself send a
 * Cross-Origin-Embedder-Policy header — something a generic CDN has no reason to send.
 * Chromium does not apply this check, so the bug was invisible in every desktop and
 * chromium-mobile-emulated test; it only reproduces under a real WebKit engine.
 *
 * Because this failure happens at module-evaluation time, before self.onmessage is
 * even registered, it killed EVERY tool built on this worker on WebKit — not just TTS.
 * A dynamic import() goes through the normal module-fetch/CORS path instead of that
 * nested-worker check, and (per testing on WebKit) succeeds. It also runs inside
 * self.onmessage's try/catch, so any future load failure becomes a real, user-visible
 * error instead of a bare, unrecoverable worker crash.
 */
let transformersPromise = null;
async function getTransformers() {
  // A failed import must not be remembered, or one network blip breaks every AI tool
  // until the page is reloaded.
  transformersPromise ??= import('${TRANSFORMERS_URL}').catch((error) => { transformersPromise = null; throw error; });
  const transformers = await transformersPromise;
  transformers.env.allowLocalModels = false;
  return transformers;
}

// NOTE: deliberately NOT setting env.remoteHost. It is global, so it would also
// redirect models we have NOT mirrored (the SmolLM2 models behind summarize/tone/
// grammar-fix) to R2, where they 404. The fetch shim below routes per repo instead:
// mirrored repos go to R2, everything else falls through to the Hub untouched.

/*
 * Fetch shim — rewrites any Hugging Face Hub URL to the mirror at its pinned revision.
 *
 * env.remoteHost alone is NOT enough. kokoro-js hardcodes
 *   https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/<v>.bin
 * and never consults env, so without this the model would load from the mirror while
 * every voice quietly came from huggingface.co. It also pins the revision, since
 * kokoro-js offers no way to pass one and our mirror stores only resolve/<sha>/.
 *
 * The rewrite function is injected verbatim from ml-models.js via .toString() so there
 * is exactly one definition — the one the tests assert on. Note that the browser Cache
 * API still keys on the ORIGINAL Hub URL, so cache contents are not evidence of where
 * bytes came from; assert on toMirrorUrl or on response.url instead.
 */
const toMirrorUrl = ${toMirrorUrl.toString()};

const rewrite = (url) => toMirrorUrl(url, MODEL_HOST, PINNED_REVISIONS);

if (MODEL_HOST !== HF_HOST) {
  const nativeFetch = self.fetch.bind(self);
  self.fetch = (input, init) => {
    if (typeof input === 'string') return nativeFetch(rewrite(input), init);
    if (input instanceof Request) {
      const rewritten = rewrite(input.url);
      if (rewritten !== input.url) return nativeFetch(rewritten, init);
    }
    return nativeFetch(input, init);
  };
}

// Bind injected functions to an explicit name. The production build renames them, so a
// bare \${fn.toString()} declares e.g. "function we" while this source still calls
// withTimeout — a ReferenceError that dev-server tests can never see.
const withTimeout = ${withTimeout.toString()};

// Model init (post-download session creation) and generation each get their own
// timeout window rather than one covering the whole flow, so a hang is attributed to
// the right phase in the error message. Generous, since real mobile hardware running
// single-threaded WASM inference is genuinely much slower than the desktop/CI
// environments this is tested in — this is a safety net for a true hang, not a
// performance budget.
const TTS_TIMEOUT_MS = 60000;

let kokoroPromise = null;
let ttsInstance = null;
let ttsModelId = null;

async function getTTS(modelId, dtype, onProgress) {
  if (ttsInstance && ttsModelId === modelId) return ttsInstance;
  kokoroPromise ??= import(${JSON.stringify(KOKORO_URL)}).catch((error) => { kokoroPromise = null; throw error; });
  const kokoro = await kokoroPromise;
  // kokoro bundles its OWN copy of Transformers.js, so the env configured above does
  // not apply to it. Only allowLocalModels is set here — remoteHost is left alone for
  // the same reason as above; the fetch shim does the routing.
  if (kokoro.env) {
    kokoro.env.allowLocalModels = false;
    // Bounds the pthread pool to 1 worker rather than navigator.hardwareConcurrency.
    // This does NOT avoid a nested worker entirely — kokoro-js's bundled
    // onnxruntime-web ships only the threaded WASM binary (verified: no non-threaded
    // fallback file exists in the package), so on this cross-origin-isolated site it
    // unconditionally spawns exactly one nested "em-pthread" Worker regardless of this
    // setting. Confirmed by instrumenting self.Worker in this exact worker: the nested
    // worker is still constructed with numThreads=1. The real safety net for that
    // worker hanging on constrained hardware is the withTimeout() wrap below, not this.
    if (kokoro.env.backends?.onnx?.wasm) {
      kokoro.env.backends.onnx.wasm.numThreads = 1;
      kokoro.env.backends.onnx.wasm.proxy = false;
    }
  }
  const { KokoroTTS } = kokoro;
  ttsInstance = await KokoroTTS.from_pretrained(modelId, {
    dtype,
    device: 'wasm',
    progress_callback: onProgress,
  });
  ttsModelId = modelId;
  return ttsInstance;
}

let loadedModelId = null;
let loadedPipeline = null;
let loadingModelId = null;
let loadingPromise = null;

function getPipeline(task, modelId, onProgress, loadOptions = {}) {
  if (loadedModelId === modelId && loadedPipeline) {
    return Promise.resolve(loadedPipeline);
  }
  if (loadingModelId === modelId && loadingPromise) {
    return loadingPromise;
  }

  // dtype defaults to q4 for the SmolLM2 tools, which predate the model registry.
  // Anything in ml-models.js should pass its own dtype and pinned revision instead.
  const { dtype = 'q4', revision } = loadOptions;

  loadingModelId = modelId;
  loadingPromise = getTransformers()
    .then(({ pipeline }) => pipeline(task, modelId, {
      progress_callback: (p) => self.postMessage({ type: 'progress', progress: p }),
      dtype,
      ...(revision ? { revision } : {}),
    }))
    .then((pipe) => {
      loadedModelId = modelId;
      loadedPipeline = pipe;
      loadingModelId = null;
      loadingPromise = null;
      return pipe;
    })
    .catch((err) => {
      loadingModelId = null;
      loadingPromise = null;
      throw err;
    });

  return loadingPromise;
}

self.onmessage = async (event) => {
  const { id, ping, task, modelId, input, options, loadOptions } = event.data;

  if (ping) {
    self.postMessage({ id, type: 'result', result: 'pong' });
    return;
  }

  const reportProgress = (p) => self.postMessage({ id, type: 'progress', progress: p });

  try {
    // Kokoro is not a Transformers.js pipeline — it has its own loader class.
    if (task === 'text-to-speech') {
      const { voice, speed } = options || {};
      const tts = await withTimeout(
        getTTS(modelId, loadOptions?.dtype, reportProgress),
        TTS_TIMEOUT_MS,
        'Loading the voice model timed out. This can happen on older or memory-constrained devices — try reloading the page.'
      );
      // Model weights are downloaded and the inference session is ready — the only
      // step left is generation, which reports no progress of its own. Without this,
      // the UI has nothing to show between "model downloaded" and "audio ready" and a
      // slow-but-working synthesis on weak hardware looks identical to a hang.
      reportProgress({ status: 'synthesizing' });
      const audio = await withTimeout(
        tts.generate(input, { voice, speed }),
        TTS_TIMEOUT_MS,
        'Speech generation timed out. This can happen on older or memory-constrained devices — try shorter text, or reload the page and try again.'
      );
      const wav = audio.toWav();
      self.postMessage(
        { id, type: 'result', result: { wav, samplingRate: audio.sampling_rate } },
        [wav],
      );
      return;
    }

    const pipe = await getPipeline(task, modelId, reportProgress, loadOptions);
    const result = await pipe(input, options);
    self.postMessage({ id, type: 'result', result });
  } catch (error) {
    self.postMessage({ id, type: 'error', error: error?.message || String(error) });
  }
};
`;

/**
 * How long the worker may go without a sign of life. Not a limit on the whole job: every
 * progress message restarts it, so a slow download is fine and only a stuck one ends.
 */
const IDLE_LIMIT_MS = 3 * 60 * 1000;

let worker = null;
const pending = new Map();
let idleTimer = null;

function watchForSilence() {
  clearTimeout(idleTimer);
  if (!pending.size) return;
  idleTimer = setTimeout(
    () => resetWorker('The AI model stopped responding. Please try again.'),
    IDLE_LIMIT_MS
  );
}

/**
 * Stop the worker and fail whatever was waiting on it. The next call starts a fresh one.
 * terminate() matters: a dropped worker keeps its several-hundred-MB model in memory.
 */
function resetWorker(reason) {
  clearTimeout(idleTimer);
  worker?.terminate();
  worker = null;
  const waiting = [...pending.values()];
  pending.clear();
  for (const entry of waiting) entry.reject(new Error(reason));
}

/** Post a job and get a promise for its result. */
function request(message, onProgress) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, ...message });
    watchForSilence();
  });
}

function getWorker() {
  if (worker) return worker;

  const blob = new Blob([WORKER_SOURCE], { type: 'text/javascript' });
  const url = URL.createObjectURL(blob);
  worker = new Worker(url, { type: 'module' });
  URL.revokeObjectURL(url);

  worker.addEventListener('message', (event) => {
    const { id, type, result, error, progress } = event.data;

    if (type === 'progress') {
      // Model downloads carry no id: they concern every waiting request.
      const listeners = id ? [pending.get(id)] : [...pending.values()];
      for (const entry of listeners) entry?.onProgress?.(progress);
      watchForSilence();
      return;
    }

    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    watchForSilence();

    if (type === 'error') entry.reject(new Error(error));
    else entry.resolve(result);
  });

  worker.addEventListener('error', (e) => {
    resetWorker(e.message || 'ML worker crashed');
  });

  return worker;
}

/**
 * Run a Transformers.js pipeline in the ML worker.
 * @param {string} task - Pipeline task, e.g. 'text-generation'
 * @param {string} modelId - Hugging Face model id (must have ONNX files on Hub)
 * @param {*} input - Pipeline input
 * @param {Object} [opts] - Pipeline options + optional onProgress callback
 * @returns {Promise<*>}
 */
export function runInference(task, modelId, input, opts = {}) {
  const { onProgress, loadOptions, ...pipelineOptions } = opts;
  return request({ task, modelId, input, options: pipelineOptions, loadOptions }, onProgress);
}

/**
 * Synthesise speech with Kokoro, entirely in the browser.
 *
 * Resolves to `{ wav, samplingRate }` where `wav` is a transferred ArrayBuffer of a
 * complete RIFF/WAVE file, ready to drop into a Blob.
 *
 * @param {string} modelKey - Key into MODELS in ml-models.js
 * @param {string} text - Text to speak
 * @param {{ voice?: string, speed?: number, onProgress?: Function }} [opts]
 * @returns {Promise<{ wav: ArrayBuffer, samplingRate: number }>}
 */
export function runTextToSpeech(modelKey, text, opts = {}) {
  const { voice, speed, onProgress } = opts;
  const { repo, dtype } = getModel(modelKey);
  return runInference('text-to-speech', repo, text, {
    voice,
    speed,
    onProgress,
    // Revision is forced by the worker's fetch shim, since kokoro-js accepts no
    // revision option of its own.
    loadOptions: { dtype },
  });
}

/** Check whether the ML worker is alive. */
export function pingWorker() {
  return request({ ping: true });
}

const SPECIAL_TOKEN_RE = /<\|[^|>]*\|>/g;

/**
 * Extract model output text and strip special tokens.
 *
 * When `runInference` is called with a chat message array (the SmolLM2 instruct
 * models require this — they're trained on ChatML and free-associate on raw string
 * prompts instead of following the instruction), Transformers.js returns
 * `generated_text` as the full conversation array with the reply appended, not a
 * string. `fullText` is the array in that case; `prompt` is unused. For plain string
 * completions, `fullText` is the echoed prompt + completion and `prompt` is stripped.
 */
export function cleanGeneratedText(fullText, prompt) {
  if (Array.isArray(fullText)) {
    const reply = fullText[fullText.length - 1]?.content || '';
    return reply.replace(SPECIAL_TOKEN_RE, '').trim();
  }
  let text = fullText || '';
  if (prompt && text.startsWith(prompt)) text = text.slice(prompt.length);
  return text.replace(SPECIAL_TOKEN_RE, '').trim();
}

/**
 * Small models often wrap the answer: `The correct sentence would be: "..."`. Remove that
 * lead-in and the quotes, but only when the user's own text does not start the same way.
 */
export function stripReplyWrapper(reply, input) {
  const leadIn = /^(?:sure[,!.]?\s*)?(?:here(?:'s| is)|the)\s+(?:the\s+)?(?:correct(?:ed)?|revised|fixed)\s+(?:sentence|text|version|paragraph)[^:\n"]{0,40}:\s*/i;
  let text = reply;
  if (!leadIn.test(input)) text = text.replace(leadIn, '');
  const quoted = text.match(/^["“]([^"“”]+)["”]$/);
  if (quoted && !/^["“]/.test(input)) text = quoted[1];
  return text.trim();
}

/**
 * Trim input to ~maxTokens using a 4-chars-per-token heuristic.
 */
export function trimForModel(text, maxTokens = 800) {
  const maxChars = maxTokens * 4;
  if (text.length <= maxChars) return { text, trimmed: false };
  return { text: text.slice(0, maxChars), trimmed: true };
}
