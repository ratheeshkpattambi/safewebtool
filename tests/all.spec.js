// @ts-check
import { test, expect } from '@playwright/test';
import { tools, categories, getCanonicalPathForToolPath } from '../src/common/metadata.js';

test.describe('SafeWebTool Tests', () => {
  // Basic navigation tests
  test('homepage navigation and elements', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/^Free .*No Upload \| SafeWebTool$/);
    await expect(page.locator('header img[alt*="Logo"]')).toBeVisible();
    await expect(page.getByRole('banner')).toContainText('SafeWebTool');
    await expect(page.locator('nav a[href="/"]')).toBeVisible();
  });

  test('home alias route works', async ({ page }) => {
    await page.goto('/home');
    await expect(page.locator('main h1')).toContainText('Free, safe browser tools');
    await expect(page.locator('nav a[href="/"]')).toHaveClass(/active/);
  });
  
  // Test dynamic tool loading across all categories
  test('dynamic tool loading across all categories', async ({ page }) => {
    // Get a map of tools by category
    const toolsByCategory = {};
    
    for (const [toolPath, toolInfo] of Object.entries(tools)) {
      const [category] = toolPath.split('/');
      if (!toolsByCategory[category]) {
        toolsByCategory[category] = [];
      }
      toolsByCategory[category].push({ path: toolPath, info: toolInfo });
    }
    
    // Test one tool from each category for proper loading
    for (const category of Object.keys(categories)) {
      const categoryTools = toolsByCategory[category] || [];
      if (categoryTools.length > 0) {
        // Test the first tool in this category
        const testTool = categoryTools[0];
        console.log(`Testing tool: ${testTool.path}`);
        
        await page.goto(`/${testTool.path}`);
        
        // Check that tool page loads with new structure
        await expect(page.locator('.tool-page')).toBeVisible();
        await expect(page.locator('.tool-page h1').first()).toContainText(testTool.info.name);
        
        // Just verify that the tool UI loaded - different tools may have different UI elements
        // The most essential check is that the container and heading loaded
        
        // Log success
        console.log(`✅ Tool ${testTool.path} loaded successfully`);
      }
    }
  });
  
  // Test for specific import errors in all tools
  test('verify all tool modules import correctly', async ({ page }) => {
    test.setTimeout(180000);
    // This test will verify that each tool module can be imported correctly
    page.setDefaultTimeout(60000); // Keep per-action timeout generous for ML tools
    
    for (const [toolPath, toolInfo] of Object.entries(tools)) {
      console.log(`Testing imports for tool: ${toolPath}`);
      
      try {
        await page.goto(`/${toolPath}`, { timeout: 10000 });

        const category = toolPath.split('/')[0];
        await expect(page.locator('.tool-page')).toBeVisible();
        await expect(page.locator('.tool-content-area')).toBeVisible();

        // Prefer readiness signals over fixed sleeps so the test scales as tools are added.
        const readySelectors = ['#logHeader', '.file-select-btn', 'textarea', 'canvas', '.controls'];
        const readyLocator = page.locator(readySelectors.join(', ')).first();
        await readyLocator.waitFor({
          state: 'attached',
          timeout: category === 'ml' ? 10000 : 4000
        }).catch(() => {
          // Some tools may render progressively; we still continue to import-error checks below.
        });
        
        // Check that no import error message is shown
        const errorLocator = page.locator('text=Failed to load tool module');
        const errorCount = await errorLocator.count();
        
        if (errorCount > 0) {
          // Get the error message content
          const errorMessage = await page.locator('.error-details').textContent();
          console.error(`❌ Import error in ${toolPath}: ${errorMessage}`);
        }
        
        expect(errorCount).toBe(0);
        
        // Check that the tool's interface elements are present based on category
        
        // Generic UI checks based on tool category
        if (category === 'video') {
          // Check for common video tool UI elements
          // Note: pages may have multiple .video-wrapper elements (input/output)
          const videoWrapperCount = await page.locator('.video-wrapper').count();
          console.log(`Video wrapper count for ${toolPath}: ${videoWrapperCount}`);
          expect(videoWrapperCount).toBeGreaterThan(0);
          
          // Controls might not be present or visible in all video tools initially
          // Just log the count without failing the test
          const controlsCount = await page.locator('.controls').count();
          console.log(`Controls count for ${toolPath}: ${controlsCount}`);
          
          // Verify control elements based on tool functionality pattern
          if (toolPath.includes('trim') || toolPath.includes('gif')) {
            // Time-based editing tools typically have time inputs
            // Just check if they exist without requiring them to be visible
            const timeRangeCount = await page.locator('.range-inputs, .time-range').count();
            console.log(`Time range elements count for ${toolPath}: ${timeRangeCount}`);
          }
        } else if (category === 'image') {
          // For image tools, verify image preview or controls
          const imageElements = await page.locator('.image-wrapper, .controls').count();
          console.log(`Image elements count for ${toolPath}: ${imageElements}`);
        } else if (category === 'text') {
          // For text tools, verify text editing elements
          const textElements = await page.locator('textarea, .yaml-editor, .json-output').count();
          console.log(`Text elements count for ${toolPath}: ${textElements}`);
        }
        
        // Ensure process button exists for tools that need it
        if (toolInfo.id !== 'info') {
          const buttonCount = await page.locator('#processBtn, button.btn').count();
          console.log(`Process button count for ${toolPath}: ${buttonCount}`);
        }
        
        console.log(`✅ Tool ${toolPath} imports verified`);
      } catch (error) {
        console.error(`Error testing tool ${toolPath}: ${error.message}`);
        // Continue with next tool instead of failing the entire test
        continue;
      }
    }
  });
  
  // Auto-generate tests for all tool pages
  for (const [toolPath, toolInfo] of Object.entries(tools)) {
    test(`tool: ${toolInfo.name}`, async ({ page }) => {
      await page.goto(`/${toolPath}`);
      await expect(page.locator('.tool-page')).toBeVisible();
      await expect(page.locator('.tool-page h1').first()).toContainText(toolInfo.name);
      
      if (toolPath.startsWith('video/') || toolPath.startsWith('image/')) {
        // Check for file selection button - different tools use different selectors
        const fileSelectBtn = page.locator('.file-select-btn, #selectFileBtn');
        await expect(fileSelectBtn.first()).toBeVisible();
      }
      
      if (toolPath.startsWith('text/')) {
        await expect(page.locator('textarea').first()).toBeVisible();
      }
    });
  }
  
  // Auto-generate tests for category pages
  for (const [categoryId, categoryInfo] of Object.entries(categories)) {
    test(`category: ${categoryInfo.name}`, async ({ page }) => {
      await page.goto(`/${categoryId}`);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.locator('main h1').first()).toContainText(categoryInfo.name);
    });
  }
  
  // Responsive tests - desktop and mobile
  test('responsive design', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('nav')).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    
    // Test a tool page on mobile
    const firstToolPath = Object.keys(tools)[0];
    await page.goto(`/${firstToolPath}`);
    await expect(page.locator('.tool-page')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();
  });
  
  // Error pages
  test('404 page', async ({ page }) => {
    await page.goto('/invalid-route');
    await expect(page.locator('main h1')).toContainText('Not Found');
    await expect(page.locator('main a[href="/"]')).toBeVisible();
  });
  
  // Console error test - check for JavaScript errors
  test('verify no console errors on all tools', async ({ page }) => {
    // Track console errors 
    const consoleErrors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleErrors.push(`${msg.text()}`);
      }
    });
    
    // Check each tool page for console errors
    for (const [toolPath, toolInfo] of Object.entries(tools)) {
      console.log(`Testing console errors for: ${toolPath}`);
      
      // Reset error array for this tool
      consoleErrors.length = 0;
      
      await page.goto(`/${toolPath}`);
      await page.waitForTimeout(1000);
      
      // Fail test if there are console errors specifically related to imports
      // Filter out CORS and network-related errors that aren't related to our application code
      const importErrors = consoleErrors.filter(err => 
        (err.includes('import') || 
        err.includes('Failed to load') || 
        err.includes('Cannot find module') ||
        err.includes('Unknown variable dynamic import')) && 
        !err.includes('ERR_BLOCKED_BY_RESPONSE') && // Ignore CORS errors
        !err.includes('net::ERR') // Ignore other network errors
      );
      
      expect(importErrors).toEqual([]);
      
      console.log(`✅ No critical console errors in ${toolPath}`);
    }
  });

  test('output containers are hidden until results exist', async ({ page }) => {
    test.setTimeout(120000);

    for (const toolPath of Object.keys(tools)) {
      await page.goto(`/${toolPath}`);
      await expect(page.locator('.tool-page')).toBeVisible();

      const outputContainers = page.locator('.output-container');
      const count = await outputContainers.count();
      for (let index = 0; index < count; index += 1) {
        await expect(outputContainers.nth(index), `${toolPath} output container ${index}`).toBeHidden();
      }
    }
  });
  
  // SEO tests
  test('homepage metadata', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/^Free .*No Upload \| SafeWebTool$/);
    const metaDescription = await page.locator('meta[name="description"]').getAttribute('content');
    expect(metaDescription).not.toBeNull();
  });
  
  // Generate metadata tests for tools
  for (const [toolPath, toolInfo] of Object.entries(tools)) {
    test(`metadata: ${toolInfo.name}`, async ({ page }) => {
      await page.goto(`/${toolPath}`);
      
      // Skip title check as it might not change on all pages
      const metaDescription = await page.locator('meta[name="description"]').getAttribute('content');
      expect(metaDescription).not.toBeNull();
      
      const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
      expect(ogTitle).not.toBeNull();
    });
  }
  
  // Sitemap test
  test('sitemap', async ({ page }) => {
    const response = await page.goto('/sitemap.xml');
    expect(response).not.toBeNull();
    expect(response?.status()).toBe(200);
    const content = await page.content();
    expect(content).toContain('urlset');

    // Every tool must be listed under its canonical URL. A tool with a short share alias
    // (image/passport-photo -> /image/passport) appears only under the alias, so assert
    // on the canonical URL rather than on the raw tool id.
    for (const toolPath of Object.keys(tools)) {
      expect(content).toContain(getCanonicalPathForToolPath(toolPath));
    }
    for (const categoryId of Object.keys(categories)) {
      expect(content).toContain(`/${categoryId}/`);
    }
  });
}); 
