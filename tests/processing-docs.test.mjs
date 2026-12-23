import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Script, runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createServer } from 'vite';
import {
  processingCategories, processingEntries, findProcessingEntry,
  filterProcessingCategories, processingExampleSource,
} from '../src/lib/processingDocs.js';
import { documentationSections, getDocumentationSection, readDocumentationSection, rememberDocumentationSection } from '../src/lib/documentationSections.js';

test('documentation remembers valid section selections and tolerates blocked storage', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => values.get(key), setItem: (key, value) => values.set(key, value),
  } });
  try {
    assert.equal(readDocumentationSection(), 'processingjs');
    rememberDocumentationSection('css');
    assert.equal(readDocumentationSection(), 'css');
    rememberDocumentationSection('invalid');
    assert.equal(readDocumentationSection(), 'css');
    rememberDocumentationSection('processingjs');
    assert.equal(readDocumentationSection(), 'processingjs');
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw new Error('blocked'); } });
    assert.equal(readDocumentationSection(), 'processingjs');
    assert.doesNotThrow(() => rememberDocumentationSection('html'));
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'sessionStorage', descriptor);
    else delete globalThis.sessionStorage;
  }
});

test('documentation follows program renderer, legacy wrappers and active web files', () => {
  assert.equal(getDocumentationSection({ type: 'js', code: '///renderer:pjs\nellipse(1, 1, 1, 1);' }), 'processingjs');
  assert.equal(getDocumentationSection({ type: 'js', code: 'function setup() {}' }), 'p5js');
  assert.equal(getDocumentationSection({ code: { format: 'pjs', source: '///renderer:p5\n' } }), 'p5js');
  assert.equal(getDocumentationSection({ type: 'js' }, { renderer: 'pjs' }), 'processingjs');
  assert.equal(getDocumentationSection({ type: 'pjs' }, { renderer: 'p5' }), 'p5js');
  assert.equal(getDocumentationSection({ code: { format: 'single', source: '<script src="processing.js"></script>' } }), 'processingjs');
  assert.equal(getDocumentationSection({ type: 'html' }), 'html');
  assert.equal(getDocumentationSection({ type: 'html' }, { activeFileName: 'styles.css' }), 'css');
  assert.equal(getDocumentationSection({ type: 'html' }, { activeFileName: 'scripts/main.js' }), 'javascript');
  assert.equal(getDocumentationSection({ code: { kind: 'shader' } }, { activeFileName: 'index.html' }), 'glsl');
  assert.equal(documentationSections.filter(section => section.available).length, 1);
});

test('reference has all thirteen categories and unique, URL-safe entries', () => {
  assert.equal(processingCategories.length, 13);
  assert.ok(processingEntries.length >= 70);
  assert.equal(new Set(processingEntries.map(item => item.id)).size, processingEntries.length);
  for (const item of processingEntries) {
    assert.match(item.id, /^[a-zA-Z][a-zA-Z0-9.]*$/);
    assert.ok(item.description && item.signature && item.example && item.categoryTitle);
    assert.equal(findProcessingEntry(item.id).signature, item.signature);
  }
  assert.equal(findProcessingEntry('missing'), undefined);
});

test('each example is syntactically valid JavaScript and selects ProcessingJS', () => {
  for (const item of processingEntries) {
    const source = processingExampleSource(item);
    assert.ok(source.startsWith('///renderer:pjs\n'));
    assert.doesNotThrow(() => new Script(`(function() { ${source}\n})`), item.id);
    assert.ok(!source.includes('</script>'));
  }
});

test('search matches names, descriptions and categories without modifying reference data', () => {
  assert.equal(filterProcessingCategories('  ELLIPSE  ')[0].id, 'shapes');
  assert.ok(filterProcessingCategories('held down').length > 0);
  assert.equal(filterProcessingCategories('trigonometry')[0].entries.length, 3);
  assert.deepEqual(filterProcessingCategories('no-such-api-xyz'), []);
  assert.equal(filterProcessingCategories('')[0].entries.length, processingCategories[0].entries.length);
});

test('examples distinguish held-state booleans from event callbacks', () => {
  assert.match(processingExampleSource(findProcessingEntry('mouseIsPressed')), /fill\(mouseIsPressed/);
  assert.match(processingExampleSource(findProcessingEntry('keyIsPressed')), /text\(keyIsPressed/);
  assert.equal(findProcessingEntry('Program.assertEqual'), undefined);
});

test('text examples use a readable fill without adding decorative setup to other examples', () => {
  for (const item of processingEntries) {
    const source = processingExampleSource(item);
    if (/\btext\s*\(/.test(item.example)) {
      assert.ok(source.includes('fill(30, 60, 45);'), `${item.id}: text has a dark fill`);
      assert.ok(source.indexOf('fill(30, 60, 45);') < source.indexOf(item.example));
    } else {
      assert.ok(!source.includes('fill(30, 60, 45);'), `${item.id}: no unrelated text setup`);
    }
  }

  for (const id of ['text', 'textFont', 'textSize']) {
    let currentFill = [255, 255, 255];
    let drawn = 0;
    runInNewContext(processingExampleSource(findProcessingEntry(id)), {
      background() {},
      fill(...rgb) { currentFill = rgb; },
      textSize() {},
      textFont() {},
      createFont() { return {}; },
      text() {
        assert.deepEqual(currentFill, [30, 60, 45], `${id}: text draws with a readable fill`);
        drawn++;
      },
    });
    assert.ok(drawn > 0);
  }
});

test('examples omit decorative setup and background has no duplicate clearing call', () => {
  assert.equal(processingExampleSource(findProcessingEntry('background')),
    '///renderer:pjs\nbackground(30, 70, 95);\n');
  for (const item of processingEntries) {
    const source = processingExampleSource(item);
    assert.ok(!source.includes('fill(42, 131, 95)'));
    assert.ok(!source.includes('stroke(30, 80, 65)'));
  }
});

test('documentation links directly to the shared editor without an intermediate playground', async () => {
  const read = path => readFile(new URL(path, import.meta.url), 'utf8');
  const [app, docs, editor, panel] = await Promise.all([
    read('../src/App.jsx'), read('../src/components/ProcessingDocumentation.jsx'),
    read('../src/components/DocumentationEditor.jsx'), read('../src/pages/project-editor/ProjectLowerSection.jsx'),
  ]);
  assert.ok(app.includes('/docs/:sectionId/:entryId'));
  assert.ok(panel.includes('<DocumentationSections'));
  assert.ok(panel.includes('getDocumentationSection(project)'));
  assert.ok(!panel.includes('No documentation has been added'));
  assert.ok(docs.includes('<DocumentationEditor key={item.id}'));
  assert.ok(!docs.includes('Open in editor'));
  assert.ok(editor.includes('<CodeEditor'));
  assert.ok(editor.includes('documentation={item}'));
  assert.ok(editor.includes('processingExampleSource(item)'));
  assert.ok(app.includes('<strong>Clover Processing</strong>'));
  assert.ok(!app.includes('Khan Processing'));
  assert.ok(!app.includes('KA-compatible'));
});

test('each linked detail page starts with its own editable, sandboxed example; the index does not run examples', async () => {
  const vite = await createServer({
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://example.supabase.co'),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('test-only'),
    },
    server: { middlewareMode: true }, appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  const previousWindow = globalThis.window;
  globalThis.window = { location: { origin: 'https://example.test' } };
  try {
    const { default: Documentation } = await vite.ssrLoadModule('/src/components/ProcessingDocumentation.jsx');
    const render = entryId => {
      const router = createMemoryRouter([{ path: '*', element: createElement(Documentation, { entryId }) }]);
      try { return renderToString(createElement(RouterProvider, { router })); }
      finally { router.dispose(); }
    };
    const index = render();
    assert.match(index, /Search the reference/);
    assert.match(index, /Intro to JS: Drawing &amp; Animation/);
    assert.ok(!index.includes('CloverCode reference'));
    assert.ok(!index.includes('Explore drawing, animation'));
    assert.ok(!index.includes('These examples use'));
    assert.ok(!index.includes('Organization inspired by'));
    assert.match(index, /Clover documentation/);
    assert.match(index, /documentation-credits.txt/);
    assert.ok(!index.includes('<iframe'), 'the reference index must not start previews');
    assert.equal((index.match(/class="docs-illustration"/g) ?? []).length, processingEntries.length);
    assert.ok(!index.includes('Program.assertEqual'));
    assert.ok(!index.includes('docs-category-compact'));
    for (const item of processingEntries.filter(entry => entry.categoryId === 'complex-shapes')) {
      assert.ok(index.includes(item.description.replaceAll('&', '&amp;')), `${item.id}: description is visible`);
    }
    const { default: Illustration } = await vite.ssrLoadModule('/src/components/DocumentationIllustration.jsx');
    for (const entry of processingEntries) {
      const icon = renderToString(createElement(Illustration, { entry }));
      assert.ok(icon.includes(`data-docs-icon="${entry.id}"`), `${entry.id}: has an icon`);
      assert.match(icon, /<(path|rect|circle|ellipse|text)\b/, `${entry.id}: icon is not empty`);
      assert.ok(!icon.includes('var(--mint2)'), `${entry.id}: no shared blue fill`);
    }
    const styles = await readFile(new URL('../src/styles/documentation.css', import.meta.url), 'utf8');
    assert.ok(styles.includes('a:not(.button-secondary):not(.docs-reference-entry)'));
    assert.match(styles, /\.processing-docs \.docs-reference-entry code\s*\{\s*color: var\(--primary\);/);
    assert.match(styles, /\.processing-docs \.docs-reference-entry \*\s*\{\s*text-decoration: none;/);
    const complexIllustrations = ['beginShape', 'curveVertex', 'bezierVertex'].map(id => {
      const output = renderToString(createElement(Illustration, { entry: findProcessingEntry(id) }));
      assert.match(output, /<path/);
      assert.match(output, /stroke="currentColor"/, `${id}: uses Clover theme colors`);
      if (id === 'curveVertex') {
        assert.match(output, /<circle/, 'curve vertices are visible');
        assert.match(output, /stroke-dasharray/, 'curve includes a control guide');
      }
      return output;
    });
    assert.equal(new Set(complexIllustrations).size, 3, 'complex shapes have distinct illustrations');
    const genericPath = 'm25 23-15 15 15 15m30-30 15 15-15 15M46 17 34 59';
    assert.ok(!index.includes(genericPath), 'the actual index must not render generic code placeholders');
    for (const id of ['background', 'fill', 'stroke', 'color', 'blendColor', 'lerpColor', 'rotate', 'scale', 'translate']) {
      const icon = renderToString(createElement(Illustration, { entry: { id } }));
      assert.ok(!icon.includes(genericPath), `${id}: has a dedicated icon without category metadata`);
    }
    for (const id of ['fill', 'stroke', 'scale', 'dist', 'PVector', 'println', 'Program.restart']) {
      const icon = renderToString(createElement(Illustration, { entry: findProcessingEntry(id) }));
      assert.ok(!icon.includes('<text'), `${id}: uses drawn geometry rather than a text badge`);
      assert.match(icon, /<path|<rect/);
    }
    const distanceIcon = renderToString(createElement(Illustration, { entry: findProcessingEntry('dist') }));
    assert.match(distanceIcon, /M21 38h38/);
    assert.equal((distanceIcon.match(/<circle/g) ?? []).length, 2);
    const imageIcon = renderToString(createElement(Illustration, { entry: findProcessingEntry('image') }));
    const lerpIcon = renderToString(createElement(Illustration, { entry: findProcessingEntry('lerpColor') }));
    assert.ok(!lerpIcon.includes('<path'), 'lerpColor only shows color bars');
    const scaleIcon = renderToString(createElement(Illustration, { entry: findProcessingEntry('scale') }));
    assert.match(scaleIcon, /stroke-dasharray="5 5"/);
    assert.match(scaleIcon, /M37 40 58 22/, 'scale arrow starts at the small square’s upper-right corner');
    assert.match(imageIcon, /<g fill="none">/);
    assert.ok(!/#[\da-f]{6}/i.test(imageIcon), 'image icon uses theme colors without yellow accents');
    for (const item of processingEntries) {
      assert.ok(index.includes(`/docs/processingjs/${item.id}`), `${item.id}: index links to its page`);
      const output = render(item.id);
      assert.match(output, /Restart/, item.id);
      assert.match(output, />All documentation<\/a>/);
      assert.ok(!output.includes('← All documentation'));
      assert.ok(!output.includes('Open in editor'), item.id);
      assert.ok(!output.includes('project-byline'), `${item.id}: no profile byline`);
      assert.match(output, /docs-editor-information/, item.id);
      assert.ok(output.includes(item.description.replaceAll('&', '&amp;')), `${item.id}: shows API description`);
      assert.match(output, /preview runs automatically/, item.id);
      assert.match(output, /<iframe/, `${item.id}: preview is mounted on page load`);
      assert.match(output, /sandbox="allow-scripts"/, `${item.id}: preview remains isolated`);
      assert.match(output, /srcDoc="/, `${item.id}: preview has a runnable document`);
      assert.match(output, /runPJS\(Program\)/, `${item.id}: preview starts ProcessingJS`);
    }
    assert.match(render('missing'), /Documentation not found/);
    const { default: Heading } = await vite.ssrLoadModule('/src/components/CodeEditor/Heading.jsx');
    const project = {
      title: 'Personal program', newly_made: true, author_id: 'user-123',
      profiles: { username: 'ExampleAuthor' },
    };
    const renderHeading = documentation => {
      const router = createMemoryRouter([{ path: '*', element: createElement(Heading, { project, documentation }) }]);
      try { return renderToString(createElement(RouterProvider, { router })); }
      finally { router.dispose(); }
    };
    assert.match(renderHeading(), /ExampleAuthor/);
    assert.match(renderHeading(), /profile\/user-123/);
    assert.ok(!renderHeading(findProcessingEntry('rect')).includes('ExampleAuthor'));
    const { default: Sections } = await vite.ssrLoadModule('/src/components/DocumentationSections.jsx');
    const renderSection = props => {
      const router = createMemoryRouter([{ path: '*', element: createElement(Sections, props) }]);
      try { return renderToString(createElement(RouterProvider, { router })); }
      finally { router.dispose(); }
    };
    for (const section of documentationSections) {
      const output = renderSection({ sectionId: section.id });
      assert.ok(output.includes(`/docs/${section.id}`));
      if (section.available) assert.match(output, /Search the reference/);
      else {
        assert.match(output, /In development/);
        assert.ok(!output.includes('Search the reference'));
      }
      const embedded = renderSection({ initialSection: section.id });
      assert.ok(embedded.includes(`aria-label="${section.label} documentation"`));
      assert.match(embedded, /aria-pressed="true"/);
    }
    assert.match(renderSection({ sectionId: 'unknown' }), /Documentation section not found/);
    const example = renderSection({ sectionId: 'processingjs', entryId: 'rect' });
    assert.ok(!example.includes('docs-section-nav'));
    assert.ok(!example.includes('Documentation languages'));
    assert.match(example, /rect example/);
    assert.match(example, /href="\/docs\/processingjs"/);
    assert.match(example, /<iframe/);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    await vite.close();
  }
});