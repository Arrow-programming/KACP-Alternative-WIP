/**
 * Remembers folded code.
 * @module lib/editorFoldPersistence
 */
import { foldEffect, foldedRanges } from '@codemirror/language';
import { ViewPlugin } from '@codemirror/view';

/**
 * Short fingerprint of a document, used to discard folds after the text changes.
 * @param {Object} doc CodeMirror text.
 * @returns {string}
 */
function documentKey(doc) {
  let hash = 0;
  const text = doc.toString();
  for (let index = 0; index < text.length; index++) {
    hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0;
  }
  return `${doc.length}:${hash}`;
}

/**
 * CodeMirror extension that saves folds in localStorage for each project file.
 * @param {string} projectId Without one, nothing is saved.
 * @param {string} fileName
 * @returns {Object|Array} An extension.
 */
export function editorFoldPersistence(projectId, fileName) {
  if (!projectId) return [];
  const key = `clover:editor-folds:${JSON.stringify([projectId, fileName])}`;

  return ViewPlugin.fromClass(class {
    constructor(view) {
      this.view = view;
      this.active = true;
      this.ready = false;
      this.flush = () => this.save();
      window.addEventListener('pagehide', this.flush);
      queueMicrotask(() => {
        if (!this.active) return;
        try {
          const saved = JSON.parse(localStorage.getItem(key));
          if (saved?.document === documentKey(view.state.doc) && Array.isArray(saved.ranges)) {
            const effects = saved.ranges
              .filter(range => Number.isInteger(range.from) && Number.isInteger(range.to)
                && range.from >= 0 && range.to > range.from && range.to <= view.state.doc.length)
              .map(range => foldEffect.of(range));
            if (effects.length) view.dispatch({ effects });
          }
        } catch {
          // storage may be disabled or contain an outdated value
        }
        this.ready = true;
      });
    }

    update(update) {
      if (!this.ready) return;
      if (update.docChanged || foldedRanges(update.startState) !== foldedRanges(update.state)) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.save(), 150);
      }
    }

    save() {
      if (!this.ready) return;
      clearTimeout(this.timer);
      try {
        const ranges = [];
        foldedRanges(this.view.state).between(0, this.view.state.doc.length, (from, to) => {
          ranges.push({ from, to });
        });
        if (ranges.length) {
          localStorage.setItem(key, JSON.stringify({ document: documentKey(this.view.state.doc), ranges }));
        } else {
          localStorage.removeItem(key);
        }
      } catch {
        // folding still works when browser storage is unavailable
      }
    }

    destroy() {
      this.save();
      this.active = false;
      window.removeEventListener('pagehide', this.flush);
      clearTimeout(this.timer);
    }
  });
}