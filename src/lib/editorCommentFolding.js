/**
 * Folding between `// name {` and `// }` comment lines.
 * @module lib/editorCommentFolding
 */
import { foldService, syntaxTree } from '@codemirror/language';

const cachedRanges = new WeakMap();

/**
 * CodeMirror fold service for regions that open with a whole-line `// name {` comment
 * and close with `// }`. Regions can be nested. Ranges are cached per document.
 * @type {Object}
 */
export const editorCommentFolding = foldService.of((state, lineStart) => {
  const tree = syntaxTree(state);
  let cached = cachedRanges.get(state.doc);
  if (!cached || cached.tree !== tree) {
    const ranges = new Map();
    const stack = [];
    tree.iterate({
      enter(node) {
        if (node.name !== 'LineComment' && node.name !== 'Comment') return;
        const line = state.doc.lineAt(node.from);
        if (state.sliceDoc(line.from, node.from).trim()) return;
        const comment = state.sliceDoc(node.from, node.to);
        if (/^\/\/[^{}]*\{\s*$/.test(comment)) {
          stack.push(line);
        } else if (/^\/\/\s*\}\s*$/.test(comment)) {
          const start = stack.pop();
          if (start && start.number < line.number) {
            ranges.set(start.from, { from: start.to, to: line.to });
          }
        }
      },
    });
    cached = { tree, ranges };
    cachedRanges.set(state.doc, cached);
  }
  return cached.ranges.get(lineStart) ?? null;
});