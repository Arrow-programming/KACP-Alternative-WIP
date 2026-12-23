import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, NavLink } from 'react-router-dom';

test('navigation and both page favicons use the shared Clover logo', async () => {
  const read = path => readFile(new URL(path, import.meta.url), 'utf8');
  const [app, cover, shell] = await Promise.all([
    read('../src/App.jsx'), read('../index.html'), read('../app/index.html'),
  ]);
  assert.ok(app.includes("import logo from './assets/logo.png'"));
  assert.match(app, /className="brand-logo" src=\{logo\}/);
  assert.match(cover, /rel="icon" type="image\/png" href="\/src\/assets\/logo.png"/);
  assert.match(shell, /rel="icon" type="image\/png" href="\/src\/assets\/logo.png"/);
  await access(new URL('../src/assets/logo.png', import.meta.url));
  await assert.rejects(access(new URL('../public/favicon.svg', import.meta.url)));
});

test('navigation marks documentation subpages active without highlighting Browse Projects', async () => {
  const source = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('<NavLink to="/docs">Documentation</NavLink>'));
  assert.ok(source.includes('<NavLink to="/" end>Browse Projects</NavLink>'));
  for (const path of ['/docs', '/docs/processingjs', '/docs/processingjs/rect', '/']) {
    const render = (to, end) => renderToString(createElement(MemoryRouter, { initialEntries: [path] },
      createElement(NavLink, { to, end }, 'Link')));
    assert.equal(render('/docs').includes('aria-current="page"'), path.startsWith('/docs'));
    assert.equal(render('/', true).includes('aria-current="page"'), path === '/');
  }
});

test('navigation switches to the hamburger before longer labels crowd the brand', async () => {
  const css = await readFile(new URL('../src/styles/responsive.css', import.meta.url), 'utf8');
  const menu = css.slice(css.indexOf('@media (max-width: 1100px)'), css.indexOf('@media (max-width: 520px)'));
  assert.match(menu, /\.site-nav\s*\{\s*display: none;/);
  assert.match(menu, /\.hamburger-menu\s*\{\s*display: inline-flex;/);
  assert.match(menu, /\.site-nav\.is-open\s*\{/);
  assert.match(menu, /margin-left: 0;/, 'mobile theme control removes the desktop offset');
  assert.match(menu, /\.theme-toggle-label\s*\{\s*display: inline;/);
  assert.ok(!menu.includes('.source-grid'), 'other mobile layouts keep their existing breakpoint');
});

test('hamburger uses an accessible SVG toggle rather than text glyphs', async () => {
  const source = await readFile(new URL('../src/components/HamburgerMenu.jsx', import.meta.url), 'utf8');
  assert.match(source, /aria-expanded=\{isOpen\}/);
  assert.match(source, /aria-controls="primary-nav"/);
  assert.match(source, /<svg/);
  assert.ok(!source.includes('☰'));
});