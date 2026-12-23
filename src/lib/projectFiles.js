/**
 * Multi-file HTML projects: naming, parsing and bundling into one preview page.
 * @module lib/projectFiles
 */
export const DEFAULT_HTML_FILES = [
  {
    name: 'index.html',
    content: `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>My Project</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>Hello!</h1>
  <p id="status">Edit files across tabs or click + to add more.</p>
  <script src="script.js"></script>
</body>
</html>`,
  },
  {
    name: 'style.css',
    content: `body {
  font-family: system-ui, sans-serif;
  padding: 20px;
}

h1 {
  color: tomato;
}
`,
  },
  {
    name: 'script.js',
    content: `// Try adding a notes.txt file with the + button
// and reading it with fetch('notes.txt')!
console.log('Hello from script.js!');
`,
  },
];

const MIME_BY_EXT = {
  html: 'text/html',
  htm: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  cjs: 'text/javascript',
  json: 'application/json',
  svg: 'image/svg+xml',
  xml: 'application/xml',
  md: 'text/markdown',
  csv: 'text/csv',
  txt: 'text/plain',
};

const LABEL_BY_EXT = {
  html: 'HTML',
  htm: 'HTML',
  css: 'CSS',
  js: 'JS',
  mjs: 'JS',
  cjs: 'JS',
  json: 'JSON',
  glsl: 'GLSL',
  svg: 'SVG',
  xml: 'XML',
  md: 'MD',
  csv: 'CSV',
  txt: 'TXT',
};

const INVALID_CHARS_RE = /[<>:"|?*]/;

/**
 * @param {string} text
 * @returns {boolean}
 */
function hasControlChars(text) {
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) < 32) return true;
  }
  return false;
}

/**
 * @param {string} name
 * @returns {string} Lowercase extension, or '' (also for dotfiles).
 */
export function getFileExtension(name) {
  const base = String(name ?? '').split('/').pop() ?? '';
  const dotIndex = base.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === base.length - 1) return '';
  return base.slice(dotIndex + 1).toLowerCase();
}

/**
 * @param {string} name
 * @returns {boolean}
 */
export function isHtmlFile(name) {
  const ext = getFileExtension(name);
  return ext === 'html' || ext === 'htm';
}

/**
 * @param {string} name
 * @returns {boolean}
 */
export function isCssFile(name) {
  return getFileExtension(name) === 'css';
}

/**
 * @param {string} name
 * @returns {boolean} True for js, mjs and cjs.
 */
export function isJsFile(name) {
  const ext = getFileExtension(name);
  return ext === 'js' || ext === 'mjs' || ext === 'cjs';
}

/**
 * @param {string} name
 * @returns {string} Defaults to `text/plain`.
 */
export function getMimeType(name) {
  return MIME_BY_EXT[getFileExtension(name)] ?? 'text/plain';
}

/**
 * @param {string} name
 * @returns {string} Short label, defaulting to `FILE`.
 */
export function getFileKindLabel(name) {
  return LABEL_BY_EXT[getFileExtension(name)] ?? 'FILE';
}

/**
 * @param {string} name
 * @returns {string} Starting text for a new file of this type.
 */
export function getStarterContent(name) {
  const ext = getFileExtension(name);
  if (ext === 'html' || ext === 'htm') {
    const title = name.split('/').pop().replace(/\.[^.]+$/, '') || 'Page';
    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>${title}</title>
</head>
<body>
  <h1>${title}</h1>
  <p><a href="index.html">Back to home</a></p>
</body>
</html>
`;
  }
  if (ext === 'css') return `/* Styles for ${name} */\n`;
  if (ext === 'js' || ext === 'mjs' || ext === 'cjs') return `// Script for ${name}\n`;
  if (ext === 'json') return `{\n  \n}\n`;
  if (ext === 'svg') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n  <circle cx="50" cy="50" r="40" fill="#2A835F" />\n</svg>\n`;
  }
  if (ext === 'md') return `# ${name.split('/').pop()}\n`;
  return '';
}

/**
 * Cleans and validates a file path typed by the user.
 * @param {string} rawName
 * @returns {Object} `ok` with either `name` or `error`.
 */
export function normalizeFileName(rawName) {
  if (typeof rawName !== 'string') {
    return { ok: false, error: 'Enter a valid file name.' };
  }

  let cleaned = rawName.trim().replace(/\\/g, '/');
  cleaned = cleaned.replace(/\/+/g, '/');
  while (cleaned.startsWith('./')) cleaned = cleaned.slice(2);
  cleaned = cleaned.replace(/^\/+/, '');

  if (!cleaned) {
    return { ok: false, error: 'File name cannot be empty.' };
  }
  if (cleaned.endsWith('/')) {
    return { ok: false, error: 'Include a file name after the folder path (e.g. css/style.css).' };
  }
  if (cleaned.length > 100) {
    return { ok: false, error: 'File name must be 100 characters or fewer.' };
  }
  if (INVALID_CHARS_RE.test(cleaned) || hasControlChars(cleaned)) {
    return { ok: false, error: 'File name contains invalid characters.' };
  }

  const segments = cleaned.split('/');
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') {
      return { ok: false, error: 'Relative segments like ".." or "." are not allowed.' };
    }
    if (segment !== segment.trim()) {
      return { ok: false, error: 'Folder and file names cannot start or end with spaces.' };
    }
  }

  return { ok: true, name: segments.join('/') };
}

/**
 * Entry file first, then alphabetical. Returns a copy.
 * @param {Object[]} files
 * @param {string} [entryName]
 * @returns {Object[]}
 */
export function sortFilesForTabs(files, entryName = 'index.html') {
  const entryLower = entryName.toLowerCase();
  return [...files].sort((a, b) => {
    const aIsEntry = a.name.toLowerCase() === entryLower;
    const bIsEntry = b.name.toLowerCase() === entryLower;
    if (aIsEntry && !bIsEntry) return -1;
    if (!aIsEntry && bIsEntry) return 1;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
}

/**
 * Resolves a reference from one project file to another.
 * @param {string} fromFile
 * @param {string} rawRef
 * @returns {?string} Null for external links, anchors, or paths above the root.
 */
export function resolveRelativePath(fromFile, rawRef) {
  if (typeof rawRef !== 'string') return null;
  let ref = rawRef.trim();
  if (!ref) return null;
  if (
    ref.startsWith('#') ||
    /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(ref) ||
    /^(?:data|blob|mailto|tel|javascript|about):/i.test(ref)
  ) {
    return null;
  }

  const queryIndex = ref.indexOf('?');
  if (queryIndex !== -1) ref = ref.slice(0, queryIndex);
  const hashIndex = ref.indexOf('#');
  if (hashIndex !== -1) ref = ref.slice(0, hashIndex);
  if (!ref) return null;

  try {
    ref = decodeURIComponent(ref);
  } catch {
    // Keep raw path if percent-encoding is malformed
  }

  ref = ref.replace(/\\/g, '/');
  const isRootRelative = ref.startsWith('/');
  const baseParts = isRootRelative
    ? []
    : String(fromFile ?? '').split('/').slice(0, -1).filter(Boolean);
  const refParts = ref.split('/');

  const stack = [...baseParts];
  for (const part of refParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length === 0) return null;
      stack.pop();
    } else {
      stack.push(part);
    }
  }

  return stack.length > 0 ? stack.join('/') : null;
}

/**
 * Reads any saved format (multi-file, single, or separate html/css/js).
 * Falls back to the starter files.
 * @param {?Object} code
 * @returns {Object} `entry` and `files`.
 */
export function parseHtmlProjectFiles(code) {
  if (code?.format === 'multifile' && Array.isArray(code.files) && code.files.length > 0) {
    const seen = new Set();
    const files = [];
    for (const item of code.files) {
      if (!item || typeof item.name !== 'string' || typeof item.content !== 'string') continue;
      const normalized = normalizeFileName(item.name);
      if (!normalized.ok) continue;
      const key = normalized.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      files.push({ name: normalized.name, content: item.content });
    }
    if (files.length > 0) {
      const requestedEntry = typeof code.entry === 'string' ? code.entry.toLowerCase() : 'index.html';
      const entryFile =
        files.find(file => file.name.toLowerCase() === requestedEntry) ||
        files.find(file => isHtmlFile(file.name)) ||
        files[0];
      return {
        entry: entryFile.name,
        files: sortFilesForTabs(files, entryFile.name),
      };
    }
  }

  if (code?.format === 'single' && typeof code.source === 'string') {
    return {
      entry: 'index.html',
      files: [{ name: 'index.html', content: code.source }],
    };
  }

  if (code && (typeof code.html === 'string' || typeof code.css === 'string' || typeof code.js === 'string')) {
    const htmlBody = code.html ?? '';
    const cssText = code.css ?? '';
    const jsText = code.js ?? '';
    const files = [];
    const hasCss = cssText.trim().length > 0;
    const hasJs = jsText.trim().length > 0;

    const indexContent = /<html\b/i.test(htmlBody)
      ? htmlBody
      : `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  ${hasCss ? '<link rel="stylesheet" href="style.css">' : ''}
</head>
<body>
  ${htmlBody}
  ${hasJs ? '<script src="script.js"></script>' : ''}
</body>
</html>`;

    files.push({ name: 'index.html', content: indexContent });
    if (hasCss) files.push({ name: 'style.css', content: cssText });
    if (hasJs) files.push({ name: 'script.js', content: jsText });

    return { entry: 'index.html', files };
  }

  return {
    entry: 'index.html',
    files: DEFAULT_HTML_FILES.map(file => ({ ...file })),
  };
}

/**
 * @param {string} text
 * @returns {string}
 */
function toBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * @param {Object} file
 * @returns {string}
 */
function toDataUrl(file) {
  const mime = getMimeType(file.name);
  if (mime === 'image/svg+xml' || mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml') {
    return `data:${mime};charset=utf-8,${encodeURIComponent(file.content)}`;
  }
  return `data:${mime};base64,${toBase64Utf8(file.content)}`;
}

/**
 * Stops code from closing its script tag early.
 * @param {string} source
 * @returns {string}
 */
function escapeInlineScript(source) {
  return String(source ?? '').replace(/<\/script/gi, '<\\/script');
}

/**
 * Lookup by exact name, then ignoring case.
 * @param {Object[]} files
 * @returns {Object}
 */
function createFileMap(files) {
  const exact = new Map();
  const lower = new Map();
  for (const file of files) {
    exact.set(file.name, file);
    lower.set(file.name.toLowerCase(), file);
  }
  return {
    get(path) {
      if (!path) return null;
      return exact.get(path) ?? lower.get(path.toLowerCase()) ?? null;
    },
  };
}

/**
 * Inlines local `@import` and `url()` references.
 * @param {string} cssText
 * @param {string} fromFile
 * @param {Object} fileMap
 * @param {Set<string>} [visited] Prevents import loops.
 * @returns {string}
 */
function inlineCss(cssText, fromFile, fileMap, visited = new Set()) {
  if (visited.has(fromFile.toLowerCase())) return cssText;
  const nextVisited = new Set(visited);
  nextVisited.add(fromFile.toLowerCase());

  // Inline @import rules targeting files in the mini folder
  const importRegex = /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)\s*([^;]*);/gi;
  let result = cssText.replace(importRegex, (match, _q1, urlArg, _q2, strArg, media) => {
    const rawRef = urlArg ?? strArg;
    const resolved = resolveRelativePath(fromFile, rawRef);
    const target = fileMap.get(resolved);
    if (!target || !isCssFile(target.name)) return match;
    const inlined = inlineCss(target.content, target.name, fileMap, nextVisited);
    const mediaQuery = (media ?? '').trim();
    return mediaQuery ? `@media ${mediaQuery} {\n${inlined}\n}` : inlined;
  });

  // Rewrite url(...) references targeting files in the mini folder
  const urlRegex = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  result = result.replace(urlRegex, (match, _q, rawRef) => {
    const resolved = resolveRelativePath(fromFile, rawRef);
    const target = fileMap.get(resolved);
    if (!target) return match;
    return `url("${toDataUrl(target)}")`;
  });

  return result;
}

/**
 * Replaces local imports with data URLs.
 * @param {string} jsText
 * @param {string} fromFile
 * @param {Object} fileMap
 * @param {Set<string>} [visited] Prevents import loops.
 * @returns {string}
 */
function rewriteModuleImports(jsText, fromFile, fileMap, visited = new Set()) {
  if (visited.has(fromFile.toLowerCase())) return jsText;
  const nextVisited = new Set(visited);
  nextVisited.add(fromFile.toLowerCase());

  const makeModuleUrl = (rawRef) => {
    const resolved = resolveRelativePath(fromFile, rawRef);
    const target = fileMap.get(resolved);
    if (!target || !isJsFile(target.name)) return null;
    const transformed = rewriteModuleImports(target.content, target.name, fileMap, nextVisited);
    return `data:text/javascript;base64,${toBase64Utf8(transformed)}`;
  };

  let output = jsText.replace(
    /(\b(?:import|export)\b[^;'"]*?\bfrom\s*)(['"])([^'"]+)\2/g,
    (match, prefix, quote, rawRef) => {
      const url = makeModuleUrl(rawRef);
      return url ? `${prefix}${quote}${url}${quote}` : match;
    },
  );

  output = output.replace(
    /(\bimport\s+)(['"])([^'"]+)\2/g,
    (match, prefix, quote, rawRef) => {
      const url = makeModuleUrl(rawRef);
      return url ? `${prefix}${quote}${url}${quote}` : match;
    },
  );

  output = output.replace(
    /(\bimport\s*\(\s*)(['"])([^'"]+)\2(\s*\))/g,
    (match, prefix, quote, rawRef, suffix) => {
      const url = makeModuleUrl(rawRef);
      return url ? `${prefix}${quote}${url}${quote}${suffix}` : match;
    },
  );

  return output;
}

/**
 * Script that lets the preview fetch, XHR and link to project files.
 * @param {Object[]} files
 * @param {string} currentFile
 * @returns {string} JavaScript source.
 */
function buildVirtualFsScript(files, currentFile) {
  const vfs = {};
  for (const file of files) {
    vfs[file.name] = {
      name: file.name,
      content: file.content,
      mime: getMimeType(file.name),
      isHtml: isHtmlFile(file.name),
    };
  }
  const serializedVfs = JSON.stringify(vfs).replace(/</g, '\\u003c');
  const serializedCurrent = JSON.stringify(currentFile).replace(/</g, '\\u003c');

  return `(function () {
  var __vfs = ${serializedVfs};
  var __currentFile = ${serializedCurrent};
  var __lowerMap = {};
  Object.keys(__vfs).forEach(function (k) { __lowerMap[k.toLowerCase()] = k; });

  function __resolveVirtual(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    var ref = rawUrl.trim();
    if (!ref || ref.charAt(0) === '#') return null;
    if (/^(?:data|blob|mailto|tel|javascript|about):/i.test(ref)) return null;

    var forceRoot = false;
    if (/^(?:[a-z][a-z0-9+.-]*:)?\\/\\//i.test(ref)) {
      try {
        var parsed = new URL(ref, document.baseURI);
        var base = new URL(document.baseURI);
        if (parsed.origin !== base.origin) return null;
        var baseDir = base.pathname.replace(/[^/]*$/, '');
        var rel = parsed.pathname;
        if (baseDir && rel.indexOf(baseDir) === 0) rel = rel.slice(baseDir.length);
        else rel = rel.replace(/^\\/+/, '');
        ref = rel;
        forceRoot = true;
      } catch (e) {
        return null;
      }
    }

    var q = ref.indexOf('?');
    if (q !== -1) ref = ref.slice(0, q);
    var h = ref.indexOf('#');
    if (h !== -1) ref = ref.slice(0, h);
    if (!ref) return null;
    try { ref = decodeURIComponent(ref); } catch (e) {}

    var isRoot = forceRoot || ref.charAt(0) === '/';
    var stack = isRoot ? [] : __currentFile.split('/').slice(0, -1).filter(Boolean);
    var parts = ref.split('/');
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || p === '.') continue;
      if (p === '..') {
        if (!stack.length) return null;
        stack.pop();
      } else {
        stack.push(p);
      }
    }
    var key = stack.join('/');
    if (__vfs[key]) return __vfs[key];
    var lowerKey = __lowerMap[key.toLowerCase()];
    return lowerKey ? __vfs[lowerKey] : null;
  }

  if (typeof window.fetch === 'function') {
    var __origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var rawUrl = typeof input === 'string'
        ? input
        : (input && typeof input.href === 'string' ? input.href : (input && typeof input.url === 'string' ? input.url : ''));
      var entry = __resolveVirtual(rawUrl);
      if (entry) {
        return Promise.resolve(new Response(entry.content, {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': entry.mime + ';charset=utf-8' }
        }));
      }
      return __origFetch(input, init);
    };
  }

  if (typeof window.XMLHttpRequest === 'function') {
    var __origOpen = window.XMLHttpRequest.prototype.open;
    var __origSend = window.XMLHttpRequest.prototype.send;
    var __origGetHeader = window.XMLHttpRequest.prototype.getResponseHeader;

    window.XMLHttpRequest.prototype.open = function (method, url, async) {
      var entry = __resolveVirtual(typeof url === 'string' ? url : String(url || ''));
      if (entry) {
        this.__kaclVirtual = { entry: entry, async: async !== false };
        return;
      }
      this.__kaclVirtual = null;
      return __origOpen.apply(this, arguments);
    };

    window.XMLHttpRequest.prototype.getResponseHeader = function (name) {
      if (this.__kaclVirtual && name && name.toLowerCase() === 'content-type') {
        return this.__kaclVirtual.entry.mime + ';charset=utf-8';
      }
      return __origGetHeader.apply(this, arguments);
    };

    window.XMLHttpRequest.prototype.send = function () {
      if (!this.__kaclVirtual) return __origSend.apply(this, arguments);
      var xhr = this;
      var entry = xhr.__kaclVirtual.entry;
      var finish = function () {
        var responseValue = entry.content;
        if (xhr.responseType === 'json') {
          try { responseValue = JSON.parse(entry.content); } catch (e) { responseValue = null; }
        }
        try {
          Object.defineProperty(xhr, 'readyState', { value: 4, configurable: true });
          Object.defineProperty(xhr, 'status', { value: 200, configurable: true });
          Object.defineProperty(xhr, 'statusText', { value: 'OK', configurable: true });
          Object.defineProperty(xhr, 'responseText', { value: entry.content, configurable: true });
          Object.defineProperty(xhr, 'response', { value: responseValue, configurable: true });
          Object.defineProperty(xhr, 'responseURL', { value: entry.name, configurable: true });
        } catch (e) {}
        if (typeof xhr.onreadystatechange === 'function') xhr.onreadystatechange();
        xhr.dispatchEvent(new Event('readystatechange'));
        if (typeof xhr.onload === 'function') xhr.onload();
        xhr.dispatchEvent(new Event('load'));
        if (typeof xhr.onloadend === 'function') xhr.onloadend();
        xhr.dispatchEvent(new Event('loadend'));
      };
      if (xhr.__kaclVirtual.async) setTimeout(finish, 0);
      else finish();
    };
  }

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    if (link.hasAttribute('download')) return;
    var target = link.getAttribute('target');
    if (target && target !== '_self') return;
    var entry = __resolveVirtual(link.getAttribute('href'));
    if (entry && entry.isHtml && window.parent && window.parent !== window) {
      event.preventDefault();
      window.parent.postMessage({ type: 'kacl:navigate-file', file: entry.name }, '*');
    }
  });
})();`;
}

/**
 * Inlines a page's local styles, scripts, media and frames. Without DOMParser the
 * page is returned unchanged.
 * @param {Object} htmlFile
 * @param {Object[]} files
 * @param {Object} fileMap
 * @param {Set<string>} [visitedHtml] Prevents frame loops.
 * @returns {string}
 */
function bundleHtmlDocument(htmlFile, files, fileMap, visitedHtml = new Set()) {
  const htmlName = htmlFile.name;
  const htmlKey = htmlName.toLowerCase();
  if (visitedHtml.has(htmlKey)) return htmlFile.content;
  const nextVisitedHtml = new Set(visitedHtml);
  nextVisitedHtml.add(htmlKey);

  if (typeof DOMParser === 'undefined') {
    return htmlFile.content;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlFile.content, 'text/html');

  // 1. Inline <style> @import and url(...)
  for (const styleEl of Array.from(doc.querySelectorAll('style'))) {
    styleEl.textContent = inlineCss(styleEl.textContent ?? '', htmlName, fileMap);
  }

  // 2. Replace <link rel="stylesheet" href="..."> and local icons
  for (const linkEl of Array.from(doc.querySelectorAll('link[href]'))) {
    const href = linkEl.getAttribute('href');
    const resolved = resolveRelativePath(htmlName, href);
    const target = fileMap.get(resolved);
    if (!target) continue;

    const rel = (linkEl.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('stylesheet')) {
      const styleEl = doc.createElement('style');
      styleEl.setAttribute('data-virtual-file', target.name);
      styleEl.textContent = inlineCss(target.content, target.name, fileMap);
      linkEl.replaceWith(styleEl);
    } else if (rel.includes('icon')) {
      linkEl.setAttribute('href', toDataUrl(target));
    }
  }

  // 3. Rewrite local media/data elements
  for (const el of Array.from(doc.querySelectorAll('img[src], source[src], embed[src]'))) {
    const resolved = resolveRelativePath(htmlName, el.getAttribute('src'));
    const target = fileMap.get(resolved);
    if (target) el.setAttribute('src', toDataUrl(target));
  }
  for (const el of Array.from(doc.querySelectorAll('object[data]'))) {
    const resolved = resolveRelativePath(htmlName, el.getAttribute('data'));
    const target = fileMap.get(resolved);
    if (target) el.setAttribute('data', toDataUrl(target));
  }
  for (const el of Array.from(doc.querySelectorAll('iframe[src]'))) {
    const resolved = resolveRelativePath(htmlName, el.getAttribute('src'));
    const target = fileMap.get(resolved);
    if (!target) continue;
    if (isHtmlFile(target.name)) {
      el.setAttribute('srcdoc', bundleHtmlDocument(target, files, fileMap, nextVisitedHtml));
      el.removeAttribute('src');
    } else {
      el.setAttribute('src', toDataUrl(target));
    }
  }

  // 4. Inline <script src="..."> and rewrite module imports
  const deferredToBody = [];
  for (const scriptEl of Array.from(doc.querySelectorAll('script'))) {
    const typeAttr = (scriptEl.getAttribute('type') ?? '').trim().toLowerCase();
    const isModule = typeAttr === 'module';
    const src = scriptEl.getAttribute('src');

    if (src) {
      const resolved = resolveRelativePath(htmlName, src);
      const target = fileMap.get(resolved);
      if (!target) continue;

      const isDeferred = scriptEl.hasAttribute('defer') && !isModule;
      const code = isModule
        ? rewriteModuleImports(target.content, target.name, fileMap)
        : target.content;

      const replacement = doc.createElement('script');
      for (const attr of Array.from(scriptEl.attributes)) {
        if (attr.name === 'src' || attr.name === 'defer' || attr.name === 'async' || attr.name === 'integrity' || attr.name === 'crossorigin') {
          continue;
        }
        replacement.setAttribute(attr.name, attr.value);
      }
      replacement.setAttribute('data-virtual-file', target.name);
      replacement.textContent = escapeInlineScript(code);

      if (isDeferred) {
        scriptEl.remove();
        deferredToBody.push(replacement);
      } else {
        scriptEl.replaceWith(replacement);
      }
    } else if (isModule) {
      const transformed = rewriteModuleImports(scriptEl.textContent ?? '', htmlName, fileMap);
      scriptEl.textContent = escapeInlineScript(transformed);
    }
  }

  for (const deferredScript of deferredToBody) {
    doc.body.appendChild(deferredScript);
  }

  // 5. Inject virtual filesystem helper at the very top of <head>
  const vfsScript = doc.createElement('script');
  vfsScript.setAttribute('data-virtual-fs', 'true');
  vfsScript.textContent = buildVirtualFsScript(files, htmlName);
  doc.head.prepend(vfsScript);

  const hasDoctype = /^\s*<!doctype\b/i.test(htmlFile.content);
  const serialized = doc.documentElement.outerHTML;
  return hasDoctype ? `<!doctype html>\n${serialized}` : `<!doctype html>\n${serialized}`;
}

/**
 * Builds the preview document. A non-HTML entry is shown as plain text.
 * @param {Object[]} files
 * @param {string} [entryName]
 * @returns {string} HTML.
 */
export function bundleProjectFiles(files, entryName = 'index.html') {
  if (!Array.isArray(files) || files.length === 0) {
    return '<!doctype html><html><head></head><body></body></html>';
  }
  const fileMap = createFileMap(files);
  const entryFile =
    fileMap.get(entryName) ||
    files.find(file => isHtmlFile(file.name)) ||
    files[0];

  if (!isHtmlFile(entryFile.name)) {
    const escaped = entryFile.content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:monospace;padding:16px;white-space:pre-wrap;}</style></head><body>${escaped}</body></html>`;
  }

  return bundleHtmlDocument(entryFile, files, fileMap);
}
