// @ts-check
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { stripReplyWrapper } from '../src/common/ml-loader.js';

/**
 * Runs the real ML worker with only the CDN libraries replaced by tiny stubs, so it is
 * fast and offline. Run it on the PRODUCTION bundle with `npm run test:built`.
 *
 * Why: functions injected into the worker with .toString() were renamed by the minifier,
 * so text-to-speech died with "withTimeout is not defined" in production only.
 */
const kokoroStub = `
  export class KokoroTTS {
    static async from_pretrained() { return new KokoroTTS(); }
    async generate() { return { sampling_rate: 24000, toWav: () => new ArrayBuffer(2048) }; }
  }`;
const transformersStub = `
  export const env = {};
  export const pipeline = async () => async (messages) =>
    [{ generated_text: [...messages, { role: 'assistant', content: 'The corrected sentence is: "She does not know."' }] }];`;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ kokoro, transformers }) => {
    const NativeBlob = window.Blob;
    const asModule = (/** @type {string} */ code) => `data:text/javascript,${encodeURIComponent(code)}`;
    window.Blob = class extends NativeBlob {
      constructor(parts = [], options) {
        super(parts.map((part) => (typeof part === 'string' && part.includes('kokoro-js@')
          ? part
              .replace(/import\((["'])https:[^"']*kokoro-js@[^"']*\1\)/, `import("${asModule(kokoro)}")`)
              .replace(/import\((["'])https:[^"']*transformers@[^"']*\1\)/, `import("${asModule(transformers)}")`)
          : part)), options);
      }
    };
  }, { kokoro: kokoroStub.replace(/'/g, '`'), transformers: transformersStub.replace(/'/g, '`') });
});

test('text-to-speech worker runs through to audio', async ({ page }) => {
  await page.goto('/ml/text-to-speech');
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
  await page.locator('#inputText').fill('Hello.');
  await page.locator('#processBtn').click();
  await expect(page.locator('#logContent')).toHaveValue(/Generated|ERROR/);
  await expect(page.locator('#logContent')).not.toHaveValue(/ERROR/);
  await expect(page.locator('#outputAudio')).toHaveAttribute('data-audio-bytes', '2048');
});

test('grammar worker returns only the corrected text', async ({ page }) => {
  await page.goto('/text/grammar-fix');
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
  await page.locator('#inputText').fill('She dont know.');
  await page.locator('#processBtn').click();
  await expect(page.locator('#outputText')).toHaveValue('She does not know.');
});

test('reply wrapper is stripped without touching the user\'s own text', () => {
  expect(stripReplyWrapper('The correct sentence would be: "She doesn\'t."', 'She dont.')).toBe("She doesn't.");
  expect(stripReplyWrapper('The corrected version is: ready.', 'The corrected version is: redy.')).toBe('The corrected version is: ready.');
  expect(stripReplyWrapper('He said "hi" and left.', 'He sayed "hi" and left.')).toBe('He said "hi" and left.');
});

test('transcribe asks for the whole recording at a pinned model revision', async ({ page }) => {
  // The stub answers with the options it was given. Without chunk_length_s Whisper hears
  // only the first 30 seconds and the rest of the recording vanishes without an error.
  await page.addInitScript((stub) => {
    const StubbedBlob = window.Blob;
    window.Blob = class extends StubbedBlob {
      constructor(parts = [], options) {
        super(parts.map((part) => (typeof part === 'string'
          ? part.replace(/import\((["'])https:[^"']*@xenova\/transformers@[^"']*\1\)/, `import("${stub}")`)
          : part)), options);
      }
    };
  }, `data:text/javascript,${encodeURIComponent(`
    export const env = {};
    export const pipeline = async (task, model, load) => async (audio, run) =>
      ({ text: [model, load.revision, run.chunk_length_s, run.stride_length_s].join(' ') });`)}`);

  await page.goto('/ml/transcribe');
  await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();
  await page.setInputFiles('#transcribe-file-input', fileURLToPath(new URL('./fixtures/sample.wav', import.meta.url)));
  await page.locator('#transcribe-process-btn').click();
  await expect(page.locator('#transcribe-result-text')).toHaveText(/^Xenova\/whisper-tiny\.en [0-9a-f]{40} 30 5$/);
});
