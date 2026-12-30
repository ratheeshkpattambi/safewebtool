import { defineConfig } from 'vite';
import { resolve } from 'path';
import { execSync } from 'child_process';

// Resolve build-time version info (Cloudflare Pages env takes priority over local git)
function getCommitSha() {
  if (process.env.CF_PAGES_COMMIT_SHA) return process.env.CF_PAGES_COMMIT_SHA.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; }
}
function getBuildDate() {
  return new Date().toISOString().split('T')[0]; // YYYY-MM-DD
}

export default defineConfig({
  plugins: [
    {
      // Vite leaves `server.headers` off some worker scripts. Safari then refuses to start
      // the worker, so tools that work in production look broken in development.
      name: 'isolation-headers-everywhere',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
          response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
          response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
          next();
        });
      }
    },
    {
      name: 'inject-build-version',
      transformIndexHtml(html) {
        const sha = getCommitSha();
        const date = getBuildDate();
        // Replace the hardcoded version text with live build info
        return html.replace(
          /<span class="version">Version:.*?<\/span>/,
          `<span class="version" title="Deploy: ${date} · ${sha}">v${date} · ${sha}</span>`
        );
      }
    }
  ],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
    assetsDir: 'assets',
    exclude: ['tests/**', '**/*.spec.js', '**/*.test.js', 'playwright.config.js'],
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
      },
      output: {
        // Preserve source directory structure for tool files
        entryFileNames: (chunkInfo) => {
          const id = chunkInfo.facadeModuleId || '';
          // Preserve the structure of any category tool module (not shared/common).
          // Matches any src/<category>/<toolId>.js, including digit-containing ids like ml/image2text.
          if (id.match(/\/src\/(?!common\/)[a-z0-9-]+\/[a-z0-9-]+\.js$/)) {
            // Preserve the full path including src
            const path = id.includes('/src/') ? id.split('/src/')[1] : id;
            return `src/${path}`;
          }
          return 'assets/[name]-[hash].js';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
        manualChunks: (id) => {
          if (id.includes('/tests/') || id.includes('.spec.js') || id.includes('.test.js')) {
            return undefined;
          }
          
          if (id.includes('node_modules')) {
            if (id.includes('@ffmpeg/core')) {
              return 'vendor-ffmpeg-core';
            }
            if (id.includes('@ffmpeg/ffmpeg') || id.includes('@ffmpeg/util')) {
              return 'vendor-ffmpeg-wasm';
            }
            if (id.includes('js-yaml')) {
              return 'vendor-js-yaml';
            }
            // Large and used by one or two tools each, so they must never join the shared
            // vendor chunk. fflate is also used by pdf-lib.
            if (id.includes('heic-to')) {
              return 'vendor-heic';
            }
            if (id.includes('fflate')) {
              return 'vendor-fflate';
            }
            if (/@cantoo\/pdf-lib|culori|node-html-better-parser|html-entities|tslib/.test(id)) {
              return 'vendor-pdf';
            }
            if (id.includes('zxing-wasm')) {
              return 'vendor-zxing';
            }
            if (id.includes('pdfjs-dist')) {
              return 'vendor-pdfjs';
            }
            if (id.includes('@playwright')) {
              return undefined;
            }
            return 'vendor';
          }
          
          if (id.includes('/video/ffmpeg-utils.js')) {
            return 'video-utils';
          }
          
          // Only some tools need these. In `common` they would be downloaded by every page.
          if (/\/common\/(heic|barcode|file-list|tool-articles|size-target|ml-loader|ml-models|range-slider|time-utils|wallet-[a-z]+|pdf-[a-z]+)\.js/.test(id)) {
            return null;
          }

          if (id.includes('/common/')) {
            return 'common';
          }
          
          return null;
        }
      }
    },
    // Ensure source files are copied to the build output
    copyPublicDir: true,
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    }
  },
  optimizeDeps: {
    include: ['@cantoo/pdf-lib', 'heic-to', 'fflate'],
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@ffmpeg/core', 'js-yaml', '@playwright/test']
  }
}); 