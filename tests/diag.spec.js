import { test } from '@playwright/test';
for (const [name, path, file, prep] of [
  ['mp4', '/video/mp4', 'sample.webm'], ['reencode', '/video/reencode', 'sample.mp4'],
  ['compress', '/video/compress', 'clip.mp4', async (p) => { await p.selectOption('#targetSize', 'custom'); await p.fill('#customSize', '0.2'); }],
]) test(name, async ({ page }) => {
  test.setTimeout(170000);
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('CONSOLE', m.text().slice(0, 300)));
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await page.goto(path); await page.waitForSelector('[data-tool-ready=true]');
  await page.locator('#fileInput').setInputFiles('tests/fixtures/' + file);
  await prep?.(page);
  await page.click('#processBtn');
  const t = Date.now();
  for (let i = 0; i < 28; i++) { await page.waitForTimeout(5000); if (await page.locator('a[download]').count()) break; }
  const log = await page.locator('#logContent').inputValue();
  console.log('DIAG', name, (Date.now() - t) / 1000, 'done', await page.locator('a[download]').count(), '\n' + log.split('\n').filter((l) => !/configuration|lib(av|sw|post)/.test(l)).slice(0, 12).join('\n').slice(0, 2500), '\n...\n' + log.slice(-1200));
});
