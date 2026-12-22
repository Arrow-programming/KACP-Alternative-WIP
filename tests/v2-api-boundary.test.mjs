import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceRoot = join(root, 'src');

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

test('website code uses V2 except for the two project-code compatibility URLs', () => {
  const references = sourceFiles(sourceRoot).flatMap(path => {
    const source = readFileSync(path, 'utf8');
    const file = relative(root, path).replaceAll('\\', '/');
    return [...source.matchAll(/\/api\/v1\/[^`'"\s]*/g)].map(match => ({ file, url: match[0] }));
  });

  assert.deepEqual(references, [
    {
      file: 'src/lib/project-storage.js',
      url: '/api/v1/storage/objects/projects/${encodeURIComponent(projectId)}/code.json',
    },
    {
      file: 'src/lib/project-storage.js',
      url: '/api/v1/storage/public/projects/${encodeURIComponent(project.id)}/code',
    },
  ], 'Do not add or restore V1 API calls. The two project-code URLs are temporary compatibility paths.');
});

test('migrated features retain their V2 entry points', () => {
  const routes = new Map([
    ['src/lib/storage.js', ['/api/v2/images/uploads']],
    ['src/pages/Home.jsx', ['/api/v2/discovery/projects']],
    ['src/components/FlagForm.jsx', ['/api/v2/reports']],
    ['src/pages/Project.jsx', ['/api/v2/projects/${contentId(project.id)}/vote']],
    ['src/lib/comment-actions.js', ['/api/v2/projects/${encodeURIComponent(projectId)}/comments']],
    ['src/pages/Subscriptions.jsx', ['/api/v2/me/subscriptions']],
    ['src/pages/Notifications.jsx', ['/api/v2/me/notifications']],
    ['src/pages/profile/ProfileUpdates.jsx', ['/api/v2/me/profile-posts']],
  ]);

  for (const [file, fragments] of routes) {
    const source = readFileSync(join(root, file), 'utf8');
    for (const fragment of fragments) {
      assert.ok(source.includes(fragment), `${file} must keep the ${fragment} V2 call`);
    }
  }
});
