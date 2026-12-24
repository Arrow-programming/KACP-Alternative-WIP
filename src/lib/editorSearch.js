/**
 * The editor's find and replace panel.
 * @module lib/editorSearch
 */
import { Prec } from '@codemirror/state';
import { keymap, runScopeHandlers } from '@codemirror/view';
import { editorControlIcon } from './editorControlIcon';
import {
  closeSearchPanel, findNext, findPrevious, getSearchQuery,
  replaceAll, replaceNext, search, searchKeymap, SearchQuery, setSearchQuery,
} from '@codemirror/search';

/**
 * Custom CodeMirror search panel.
 */
class EditorSearchPanel {
  /**
   * @param {Object} view CodeMirror EditorView.
   */
  constructor(view) {
    this.view = view;
    this.top = true;
    this.dom = document.createElement('div');
    this.dom.className = 'editor-search-panel';
    this.dom.setAttribute('role', 'search');
    this.dom.setAttribute('aria-label', 'Find in code');

    const row = document.createElement('div');
    row.className = 'editor-search-row';
    this.replaceToggle = this.button('Toggle replace', editorControlIcon('down'), () => {
      this.replaceRow.hidden = !this.replaceRow.hidden;
      this.replaceToggle.setAttribute('aria-expanded', String(!this.replaceRow.hidden));
      this.replaceToggle.replaceChildren(editorControlIcon(this.replaceRow.hidden ? 'right' : 'down'));
    });
    this.replaceToggle.className = 'editor-search-expand';
    this.replaceToggle.setAttribute('aria-expanded', 'true');
    this.input = document.createElement('input');
    this.input.type = 'text';
    this.input.placeholder = 'Find';
    this.input.setAttribute('aria-label', 'Search for');
    this.input.setAttribute('main-field', 'true');
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.addEventListener('input', () => this.commit());
    const options = document.createElement('div');
    options.className = 'editor-search-options';
    this.message = document.createElement('span');
    this.message.className = 'editor-search-message';
    this.message.setAttribute('role', 'status');
    this.toggles = [
      ['caseSensitive', 'Aa', 'Match case'],
      ['wholeWord', 'ab', 'Whole word'],
      ['regexp', '.*', 'Regular expression'],
    ].map(([key, text, label]) => {
      const button = this.button(label, text, () => {
        const query = getSearchQuery(view.state);
        view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ ...query, [key]: !query[key] })) });
        this.input.focus();
      });
      options.append(button);
      return { key, button };
    });
    const field = document.createElement('div');
    field.className = 'editor-search-field';
    field.append(this.input, options);
    row.append(
      field, this.message,
      this.button('Previous match', editorControlIcon('up'), () => findPrevious(view)),
      this.button('Next match', editorControlIcon('down'), () => findNext(view)),
      this.button('Close finder', editorControlIcon('close'), () => closeSearchPanel(view)),
    );
    this.replaceRow = document.createElement('div');
    this.replaceRow.className = 'editor-search-row editor-replace-row';
    this.replaceInput = document.createElement('input');
    this.replaceInput.type = 'text';
    this.replaceInput.placeholder = 'Replace';
    this.replaceInput.setAttribute('aria-label', 'Replace with');
    this.replaceInput.addEventListener('input', () => this.commit());
    this.replaceRow.append(
      this.replaceInput,
      this.button('Replace next', '↦', () => replaceNext(view)),
      this.button('Replace all', '⇉', () => replaceAll(view)),
    );
    const rows = document.createElement('div');
    rows.className = 'editor-search-rows';
    rows.append(row, this.replaceRow);
    this.dom.append(this.replaceToggle, rows);
    this.dom.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target === this.input) {
        event.preventDefault();
        (event.shiftKey ? findPrevious : findNext)(view);
      } else if (event.key === 'Enter' && event.target === this.replaceInput) {
        event.preventDefault();
        replaceNext(view);
      } else if (runScopeHandlers(view, event, 'search-panel')) {
        event.preventDefault();
      }
    });
    this.sync();
  }

  /**
   * Creates an accessible panel button.
   * @param {string} label
   * @param {string|Node} text
   * @param {Function} action
   * @returns {HTMLButtonElement}
   */
  button(label, text, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.append(text);
    button.addEventListener('click', action);
    return button;
  }

  /**
   * Sends the typed search and replace text to CodeMirror.
   */
  commit() {
    const query = getSearchQuery(this.view.state);
    this.view.dispatch({ effects: setSearchQuery.of(new SearchQuery({
      ...query, search: this.input.value, replace: this.replaceInput.value,
    })) });
  }

  /**
   * Refreshes inputs, toggles and the match count (capped at 1000).
   */
  sync() {
    const query = getSearchQuery(this.view.state);
    if (this.input.value !== query.search) this.input.value = query.search;
    if (this.replaceInput.value !== query.replace) this.replaceInput.value = query.replace;
    this.toggles.forEach(({ key, button }) => button.setAttribute('aria-pressed', String(query[key])));
    const invalid = query.search !== '' && !query.valid;
    this.input.setAttribute('aria-invalid', String(invalid));
    if (this.lastQuery !== query || this.lastDoc !== this.view.state.doc) {
      this.lastQuery = query;
      this.lastDoc = this.view.state.doc;
      this.matches = [];
      if (query.search && query.valid) {
        const cursor = query.getCursor(this.view.state);
        while (!cursor.next().done && this.matches.length < 1000) {
          this.matches.push(cursor.value);
        }
      }
    }
    const selection = this.view.state.selection.main;
    const index = this.matches.findIndex(match => match.from === selection.from && match.to === selection.to);
    const count = `${this.matches.length}${this.matches.length === 1000 ? '+' : ''}`;
    this.message.textContent = invalid ? 'Invalid regex' : !query.search ? ''
      : this.matches.length === 0 ? 'No results' : index < 0 ? `${count} results` : `${index + 1} of ${count}`;
    this.message.classList.toggle('is-error', invalid);
  }

  /**
   * Focuses the search box when the panel opens.
   */
  mount() {
    this.input.focus();
    this.input.select();
  }

  /**
   * @param {Object} update CodeMirror view update.
   */
  update(update) {
    if (update.docChanged || update.selectionSet || update.transactions.some(transaction => transaction.effects.some(effect => effect.is(setSearchQuery)))) {
      this.sync();
    }
  }
}

export const editorSearch = [
  search({ top: true, createPanel: view => new EditorSearchPanel(view) }),
  Prec.highest(keymap.of(searchKeymap)),
];