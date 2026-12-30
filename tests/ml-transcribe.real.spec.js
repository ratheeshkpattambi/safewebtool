// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Real transcription for ml/transcribe. Downloads real Whisper weights and transcribes
 * the tool's own default sample (JFK's inaugural address excerpt, auto-loaded and
 * auto-enabled on init), so this is slower than a fast smoke test.
 *
 * Before this spec, ml/transcribe had no dedicated test at all — only the generic
 * per-tool checks in all.spec.js, which for an `ml` category tool assert nothing more
 * than ".tool-page" being visible. Per CLAUDE.md, an ML tool needs a real end-to-end
 * test asserting on real output; a passing page with no verified inference is exactly
 * the trap that has shipped dead ML tools here twice before.
 */
// Serial, not parallel. Each of these tests initialises a multi-hundred-MB model; run
// in parallel, three workers fight over memory and bandwidth and every one of them
// times out at 280s with "model never produced output" — a pure resource artefact that
// looks exactly like a broken tool. Serially the same three finish in ~45s, because the
// ML worker caches the loaded model and the second and third tests reuse it.
test.describe.configure({ timeout: 300000, mode: 'serial' });

test.describe('Audio/Video Transcription — real inference', () => {
  test('transcribes the default sample into recognizable text', async ({ page }) => {
    await page.goto('/ml/transcribe');
    await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();

    // The tool auto-loads a default sample URL and enables Process on init.
    await expect(page.locator('#transcribe-process-btn')).toBeEnabled({ timeout: 15000 });
    await page.locator('#transcribe-process-btn').click();

    await expect
      .poll(
        async () => {
          const log = await page.locator('#logContent').inputValue();
          if (/error/i.test(log)) throw new Error(`Tool reported an error:\n${log}`);
          return page.locator('#transcribe-result-text').textContent();
        },
        { timeout: 280000, message: 'transcription never completed' }
      )
      .not.toBe('');

    const text = ((await page.locator('#transcribe-result-text').textContent()) || '').toLowerCase();

    expect(text.length).toBeGreaterThan(20);
    // The default sample is JFK's "ask not what your country can do for you" excerpt.
    expect(text).toMatch(/country|ask|fellow/);
  });

  test('hears speech that starts after the first 30 seconds', async ({ page }) => {
    await page.goto('/ml/transcribe');
    await expect(page.locator('.tool-container[data-tool-ready="true"]')).toBeVisible();

    // 35 seconds of silence, then the 11-second sample, as a 16 kHz mono WAV.
    await page.evaluate(async () => {
      const input = /** @type {HTMLInputElement} */ (document.getElementById('transcribe-file-input'));
      const url = /** @type {HTMLInputElement} */ (document.getElementById('transcribe-url-input')).value;
      const encoded = await (await fetch(url)).arrayBuffer();
      const speech = (await new OfflineAudioContext(1, 16000, 16000).decodeAudioData(encoded)).getChannelData(0);
      const lead = 35 * 16000;
      const pcm = new Int16Array(lead + speech.length);
      speech.forEach((v, i) => { pcm[lead + i] = Math.max(-1, Math.min(1, v)) * 32767; });
      const header = new DataView(new ArrayBuffer(44));
      const ascii = (at, text) => [...text].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
      ascii(0, 'RIFF'); header.setUint32(4, 36 + pcm.byteLength, true); ascii(8, 'WAVEfmt ');
      header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true);
      header.setUint32(24, 16000, true); header.setUint32(28, 32000, true);
      header.setUint16(32, 2, true); header.setUint16(34, 16, true);
      ascii(36, 'data'); header.setUint32(40, pcm.byteLength, true);
      const files = new DataTransfer();
      files.items.add(new File([header.buffer, pcm.buffer], 'late-speech.wav', { type: 'audio/wav' }));
      input.files = files.files;
      input.dispatchEvent(new Event('change'));
    });
    await page.locator('#transcribe-process-btn').click();
    await expect(page.locator('#transcribe-result-text')).toContainText(/your country/i, { timeout: 280000 });
  });
});
