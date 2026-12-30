#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { categories, tools } from '../src/common/metadata.js';
import { MODELS } from '../src/common/ml-models.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(rootDir, 'src');
const ignoredModulePaths = new Set([
  'image/sample-image',
  'video/audio-command',
  'video/ffmpeg-utils'
]);

const requiredToolFields = [
  'id',
  'category',
  'name',
  'description',
  'icon',
  'keywords',
  'howToUse',
  'useCase'
];

const errors = [];
const warnings = [];

function reportError(message) {
  errors.push(message);
}

function reportWarning(message) {
  warnings.push(message);
}

function modulePathFor(toolPath) {
  return path.join(srcDir, `${toolPath}.js`);
}

function hasInitToolExport(source) {
  return /export\s+(async\s+)?function\s+initTool\s*\(/.test(source) ||
    /export\s+const\s+initTool\s*=/.test(source);
}

function hasTemplateExport(source) {
  return /export\s+const\s+template\s*=/.test(source) ||
    /export\s*\{\s*[^}]*template[^}]*\}/.test(source);
}

for (const [categoryId, category] of Object.entries(categories)) {
  if (category.id !== categoryId) {
    reportError(`Category "${categoryId}" has mismatched id "${category.id}".`);
  }

  for (const field of ['id', 'name', 'description', 'icon', 'keywords']) {
    if (!category[field] || (Array.isArray(category[field]) && category[field].length === 0)) {
      reportError(`Category "${categoryId}" is missing required field "${field}".`);
    }
  }
}

const seenIdsByCategory = new Map();
for (const [toolPath, tool] of Object.entries(tools)) {
  const [categoryId, toolId] = toolPath.split('/');

  if (!categoryId || !toolId || toolPath.split('/').length !== 2) {
    reportError(`Tool key "${toolPath}" must be exactly "category/toolId".`);
    continue;
  }

  if (!categories[categoryId]) {
    reportError(`Tool "${toolPath}" references missing category "${categoryId}".`);
  }

  if (tool.id !== toolId) {
    reportError(`Tool "${toolPath}" has mismatched id "${tool.id}".`);
  }

  if (tool.category !== categoryId) {
    reportError(`Tool "${toolPath}" has mismatched category "${tool.category}".`);
  }

  for (const field of requiredToolFields) {
    if (!tool[field] || (Array.isArray(tool[field]) && tool[field].length === 0)) {
      reportError(`Tool "${toolPath}" is missing required metadata field "${field}".`);
    }
  }

  // SEO quality checks (warnings — improve these, they affect search ranking and tool cards).
  if (Array.isArray(tool.keywords) && tool.keywords.length > 0 && tool.keywords.length < 5) {
    reportWarning(`Tool "${toolPath}" has only ${tool.keywords.length} keywords; aim for at least 5 search phrases.`);
  }
  if (typeof tool.description === 'string' && tool.description.length > 0 &&
      !/browser|locally|local|no upload|device/i.test(tool.description)) {
    reportWarning(`Tool "${toolPath}" description does not mention browser-local processing (e.g. "in your browser", "no uploads").`);
  }
  if (typeof tool.description === 'string' && tool.description.includes('FILL IN')) {
    reportWarning(`Tool "${toolPath}" still contains scaffold "FILL IN" placeholder text in its description.`);
  }

  const ids = seenIdsByCategory.get(categoryId) || new Set();
  if (ids.has(toolId)) {
    reportError(`Duplicate tool id "${toolId}" in category "${categoryId}".`);
  }
  ids.add(toolId);
  seenIdsByCategory.set(categoryId, ids);

  const modulePath = modulePathFor(toolPath);
  if (!existsSync(modulePath)) {
    reportError(`Tool "${toolPath}" is missing module file src/${toolPath}.js.`);
    continue;
  }

  const source = readFileSync(modulePath, 'utf8');
  if (!hasInitToolExport(source)) {
    reportError(`Tool module src/${toolPath}.js must export initTool().`);
  }

  if (!hasTemplateExport(source)) {
    reportWarning(`Tool module src/${toolPath}.js does not export template; this is OK only for non-UI modules.`);
  }
}

for (const categoryId of Object.keys(categories)) {
  const categoryDir = path.join(srcDir, categoryId);
  if (!existsSync(categoryDir)) {
    reportWarning(`Category "${categoryId}" has no src/${categoryId}/ directory yet.`);
    continue;
  }

  for (const entry of readdirSync(categoryDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;

    const toolPath = `${categoryId}/${entry.name.replace(/\.js$/, '')}`;
    if (ignoredModulePaths.has(toolPath)) continue;

    if (!tools[toolPath]) {
      reportError(`Tool-like module src/${toolPath}.js has no metadata entry.`);
    }
  }
}

// A function serialised into a worker with .toString() must be bound to an explicit name.
// The production build renames functions, so a bare injection leaves the worker calling a
// name that no longer exists. This killed text-to-speech in production while every
// dev-server test passed.
for (const entry of readdirSync(srcDir, { recursive: true })) {
  if (!String(entry).endsWith('.js')) continue;
  const source = readFileSync(path.join(srcDir, String(entry)), 'utf8');
  for (const [, name] of source.matchAll(/^[ \t]*\$\{(\w+)\.toString\(\)\}/gm)) {
    reportError(`src/${entry} injects ${name}.toString() without a name; write "const ${name} = \${${name}.toString()};".`);
  }
}

// Outside code must be locked to an exact version. A floating one can break production with
// no deploy on our side, which has already taken tools down here.
for (const [key, { revision }] of Object.entries(MODELS)) {
  if (!/^[0-9a-f]{40}$/.test(revision || '')) {
    reportError(`Model "${key}" must pin revision to a 40-character commit SHA, not "${revision}".`);
  }
}
for (const entry of readdirSync(srcDir, { recursive: true })) {
  if (!String(entry).endsWith('.js')) continue;
  const file = String(entry).split(path.sep).join('/');
  const source = readFileSync(path.join(srcDir, String(entry)), 'utf8');

  // A failing CDN must break one action, not the page.
  if (/^import\b[^;]*https?:\/\//m.test(source)) {
    reportError(`src/${file} has a top-level import from another site; use import() where it is needed.`);
  }

  // A ${...} package or version is allowed; its literal value is checked just below.
  for (const [url, spec] of source.matchAll(/https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com|esm\.sh)\/((?:@[\w.-]+\/)?[^/'"`\s]+)/g)) {
    if (!spec.includes('${') && !/@\d+\.\d+\.\d+/.test(spec)) {
      reportError(`src/${file} loads ${url} without an exact x.y.z version.`);
    }
  }
  for (const [, name, value] of source.matchAll(/const (\w*_VERSION)\s*=\s*['"`]([^'"`]+)/g)) {
    if (!/^\d+\.\d+\.\d+/.test(value)) {
      reportError(`src/${file} sets ${name} to "${value}", which is not an exact x.y.z version.`);
    }
  }
  if (file !== 'common/ml-models.js' && /['"`](?:Xenova|onnx-community|HuggingFaceTB)\//.test(source)) {
    reportError(`src/${file} hardcodes a Hugging Face model id; add it to src/common/ml-models.js.`);
  }
}

for (const warning of warnings) {
  console.warn(`WARN ${warning}`);
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`ERROR ${error}`);
  }
  console.error(`\nTool contract validation failed with ${errors.length} error(s).`);
  process.exit(1);
}

console.log(`Tool contract validation passed for ${Object.keys(tools).length} tools in ${Object.keys(categories).length} categories.`);
