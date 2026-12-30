// @ts-check
import { test, expect } from '@playwright/test';
import { tools, getCanonicalPathForToolPath } from '../src/common/metadata.js';

/**
 * Every tool has to open, both from its address and by tapping a link on the homepage.
 * Also runs on the production bundle and on the live site (see package.json), because
 * missing or renamed code files only exist there.
 */
const READY = '.tool-container[data-tool-ready="true"]';
const deployed = !!(process.env.BUILT || process.env.LIVE_URL);

for (const [toolPath, tool] of Object.entries(tools)) {
  test(`opens: ${toolPath}`, async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const path = getCanonicalPathForToolPath(toolPath);

    await page.goto(path);
    await expect(page.locator(READY)).toBeVisible();
    await expect(page.locator('main h1')).toHaveText(tool.name);

    expect(errors).toEqual([]);
    // Safari reports downloads cut off by leaving the page as errors.
    await page.goto('/');
    errors.length = 0;
    await page.locator(`main a[href="${path}"]`).first().click();
    await expect(page.locator(READY)).toBeVisible();
    await expect(page.locator('main h1')).toHaveText(tool.name);
    expect(errors).toEqual([]);
  });
}

test.describe('a page left open across a deploy', () => {
  test.skip(!deployed, 'only the production bundle has renamed files');
  const isRotate = (/** @type {URL} */ url) => /\/assets\/rotate-[\w-]+\.js$/.test(url.pathname);

  test('the tool opens anyway, after one reload', async ({ page }) => {
    let asked = 0;
    await page.route(isRotate, (route) => {
      asked += 1;
      return asked === 1 ? route.fulfill({ status: 404, contentType: 'text/html', body: 'gone' }) : route.continue();
    });
    await page.goto('/image');
    await page.locator('main a[href="/image/rotate"]').first().click();
    await expect(page.locator(READY)).toBeVisible();
    await expect(page).toHaveURL(/\/image\/rotate$/);
    expect(asked).toBeGreaterThan(1);
  });

  test('if the file stays missing it says what to do and does not loop', async ({ page }) => {
    let loads = 0;
    page.on('load', () => { loads += 1; });
    await page.route(isRotate, (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'gone' }));
    await page.goto('/image/rotate');
    await expect(page.locator('main')).toContainText('Reload the page');
    await expect(page.locator('#reloadBar').getByRole('button', { name: 'Reload' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('module script');
    await page.waitForTimeout(1500);
    expect(loads).toBeLessThanOrEqual(2);
  });
});
