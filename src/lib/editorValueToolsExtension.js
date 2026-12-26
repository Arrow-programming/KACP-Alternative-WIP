/**
 * Popup pickers for numbers, colors, images, sounds and music.
 * @module lib/editorValueToolsExtension
 */
import { EditorView, ViewPlugin } from '@codemirror/view';
import { isolateHistory } from '@codemirror/commands';
import { programImages } from './programImages';
import { programSounds } from './programSounds';
import { programMusic } from './programMusic';
import { rgbHex, hexRgb, rgbHsv, hsvRgb, scrubNumber, valueToolTarget } from './editorValueTools';
import '../styles/editor-value-tools.css';

/**
 * CodeMirror view plugin that shows the popup next to the cursor.
 */
class ValueTools {
  /**
   * @param {Object} view CodeMirror EditorView.
   */
  constructor(view) {
    this.view = view;
    this.dom = null;
    this.target = null;
    this.editing = false;
    this.cleanupDrag = null;
    this.eyedropperAbort = null;
    this.closeOutside = event => {
      if (this.dom && !this.dom.contains(event.target)) this.close();
    };
    this.closeEscape = event => {
      if (event.key === 'Escape' && this.dom) {
        event.preventDefault();
        this.close();
        view.focus();
      }
    };
    document.addEventListener('pointerdown', this.closeOutside);
    document.addEventListener('keydown', this.closeEscape);
    this.closeOnScroll = () => this.close();
    view.scrollDOM.addEventListener('scroll', this.closeOnScroll);
    window.addEventListener('resize', this.closeOnScroll);
  }

  /**
   * Refreshes after cursor or text changes, except changes the tool made itself.
   * @param {Object} update
   */
  update(update) {
    if (this.editing) return;
    if (update.docChanged) this.close();
    if (update.selectionSet || update.docChanged) this.refresh();
  }

  /**
   * Removes the popup and stops any preview, drag or eyedropper.
   */
  close() {
    this.soundPreview?.pause();
    this.soundPreview = null;
    this.eyedropperAbort?.abort();
    this.eyedropperAbort = null;
    this.cleanupDrag?.();
    this.dom?.remove();
    this.dom = null;
    this.target = null;
  }

  /**
   * Writes a new value into the code. Does nothing when read only.
   * @param {string} text
   * @param {boolean} [first] Starts a new undo step.
   */
  replace(text, first = false) {
    if (!this.target || this.view.state.readOnly || !this.view.state.facet(EditorView.editable)) return;
    const { from, to } = this.target;
    this.editing = true;
    try {
      this.view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from },
        annotations: first ? isolateHistory.of('before') : [],
        userEvent: 'input.value-tool',
      });
      this.target.to = from + text.length;
    } finally {
      this.editing = false;
    }
  }

  /**
   * Builds the popup that matches the value at the cursor.
   */
  refresh() {
    if (this.view.state.readOnly || !this.view.state.facet(EditorView.editable)) return this.close();
    const target = valueToolTarget(this.view.state);
    if (target && this.target?.from === target.from && this.target?.to === target.to && this.dom) return;
    this.close();
    if (!target) return;
    this.target = target;
    const dom = document.createElement('div');
    this.dom = dom;
    dom.className = `editor-value-tools editor-value-tools-${target.kind === 'music' ? 'sound' : target.kind}`;
    dom.setAttribute('role', 'group');
    dom.setAttribute('aria-label', target.kind === 'image' ? 'Choose a program image'
      : target.kind === 'sound' ? 'Choose a game sound'
      : target.kind === 'music' ? 'Choose game music'
      : target.kind === 'number' ? 'Adjust number' : 'RGB color picker');

    if (target.kind === 'number') {
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'editor-number-drag';
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arrow.setAttribute('viewBox', '0 0 24 24');
      arrow.setAttribute('aria-hidden', 'true');
      const arrowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      arrowPath.setAttribute('d', 'M3 12l4-3v6ZM10 12l2-2 2 2-2 2ZM21 12l-4-3v6Z');
      arrow.append(arrowPath);
      handle.append(arrow);
      handle.setAttribute('aria-label', 'Drag left or right to adjust number');
      handle.title = 'Drag to adjust · Shift: faster · Alt: finer';
      dom.append(handle);
      handle.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        const original = this.view.state.sliceDoc(this.target.from, this.target.to);
        const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -3 : 3;
        this.replace(scrubNumber(original, direction, event.altKey ? .1 : event.shiftKey ? 10 : 1), true);
      });
      handle.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const original = this.view.state.sliceDoc(this.target.from, this.target.to);
        const start = event.clientX;
        const bounds = dom.getBoundingClientRect();
        const offsetX = event.clientX - bounds.left;
        dom.classList.add('is-dragging');
        handle.removeAttribute('title');
        let first = true;
        let current = original;
        handle.setPointerCapture(event.pointerId);
        const move = next => {
          dom.style.left = `${Math.max(8, Math.min(next.clientX - offsetX, window.innerWidth - bounds.width - 8))}px`;
          const value = scrubNumber(original, next.clientX - start, next.altKey ? .1 : next.shiftKey ? 10 : 1);
          if (value === current) return;
          this.replace(value, first);
          first = false;
          current = value;
        };
        const stop = releaseEvent => {
          if (releaseEvent?.type === 'pointerup') move(releaseEvent);
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', stop);
          handle.removeEventListener('pointercancel', stop);
          handle.removeEventListener('lostpointercapture', stop);
          if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
          this.cleanupDrag = null;
          dom.classList.remove('is-dragging');
          handle.title = 'Drag to adjust · Shift: faster · Alt: finer';
          if (this.dom === dom && this.target) {
            const coords = this.view.coordsAtPos(this.target.from);
            if (coords) {
              dom.style.left = `${Math.max(8, Math.min(coords.left - bounds.width / 2, window.innerWidth - bounds.width - 8))}px`;
              dom.style.top = `${Math.max(8, coords.top - bounds.height - 10)}px`;
            }
          }
          if (releaseEvent?.type === 'pointerup') this.view.focus();
        };
        this.cleanupDrag = stop;
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', stop);
        handle.addEventListener('pointercancel', stop);
        handle.addEventListener('lostpointercapture', stop);
      });
    } else if (target.kind === 'image') {
      const heading = document.createElement('strong');
      heading.textContent = 'Clover images';
      const search = document.createElement('input');
      search.type = 'search';
      search.placeholder = 'Search avatars';
      search.setAttribute('aria-label', 'Search allowed images');
      const list = document.createElement('div');
      list.className = 'editor-image-list';
      const render = () => {
        const term = search.value.trim().toLowerCase();
        list.replaceChildren();
        for (const image of programImages.filter(item => `${item.name} ${item.group}`.toLowerCase().includes(term))) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'editor-image-choice';
          button.setAttribute('aria-pressed', String(image.name === this.target.name));
          button.title = `getImage("${image.name}")`;
          const thumbnail = document.createElement('img');
          thumbnail.src = image.src;
          thumbnail.alt = '';
          const name = document.createElement('span');
          name.textContent = image.name;
          button.append(thumbnail, name);
          button.addEventListener('click', () => {
            this.replace(image.name, true);
            this.target.name = image.name;
            for (const choice of list.querySelectorAll('button')) {
              choice.setAttribute('aria-pressed', String(choice === button));
            }
          });
          list.append(button);
        }
        if (!list.children.length) list.textContent = 'No matching images.';
      };
      search.addEventListener('input', render);
      dom.append(heading, search, list);
      render();
    } else if (target.kind === 'sound' || target.kind === 'music') {
      const isMusic = target.kind === 'music';
      const catalog = isMusic ? programMusic : programSounds;
      const heading = document.createElement('strong');
      heading.textContent = isMusic ? 'Clover game music' : 'Clover game sounds';
      const search = document.createElement('input');
      search.type = 'search';
      search.placeholder = isMusic ? 'Search arcade, battle, ambient, piano…' : 'Search jumps, coins, lasers…';
      search.setAttribute('aria-label', isMusic ? 'Search game music' : 'Search game sounds');
      const list = document.createElement('div');
      list.className = 'editor-sound-list';
      const status = document.createElement('span');
      status.className = 'editor-sound-status';
      status.setAttribute('role', 'status');
      const player = document.createElement('audio');
      player.className = 'editor-sound-player';
      player.controls = true;
      player.preload = 'metadata';
      player.setAttribute('aria-label', 'Sound preview: play, pause, and seek');
      this.soundPreview = player;
      const initialSound = catalog.find(sound => sound.name === target.name);
      if (initialSound) {
        player.src = initialSound.src;
        status.textContent = `${initialSound.name} · ${initialSound.duration.toFixed(2)}s`;
      }
      player.addEventListener('error', () => {
        if (this.dom === dom) status.textContent = 'Could not preview this sound.';
      });
      const render = () => {
        const terms = search.value.trim().toLowerCase().split(/\s+/);
        list.replaceChildren();
        for (const sound of catalog.filter(item => terms.every(term =>
          `${item.name} ${item.label}`.toLowerCase().includes(term)))) {
          const row = document.createElement('div');
          row.className = 'editor-sound-choice';
          const select = document.createElement('button');
          select.type = 'button';
          select.className = 'editor-sound-select';
          const name = document.createElement('span');
          name.textContent = sound.name;
          const duration = document.createElement('span');
          duration.className = 'editor-sound-duration';
          duration.textContent = `${sound.duration.toFixed(2)}s`;
          select.append(name, duration);
          select.title = sound.label;
          select.setAttribute('aria-label', `Select ${sound.name}`);
          select.setAttribute('aria-pressed', String(sound.name === this.target.name));
          select.addEventListener('click', () => {
            this.replace(sound.name, true);
            this.target.name = sound.name;
            for (const choice of list.querySelectorAll('.editor-sound-select')) {
              choice.setAttribute('aria-pressed', String(choice === select));
            }
          });
          const preview = document.createElement('button');
          preview.type = 'button';
          preview.textContent = '▶';
          preview.title = `Preview ${sound.name}`;
          preview.setAttribute('aria-label', `Preview ${sound.name}`);
          preview.addEventListener('click', () => {
            player.pause();
            if (player.getAttribute('src') !== sound.src) player.src = sound.src;
            player.currentTime = 0;
            player.volume = 0.5;
            status.textContent = `${sound.name} · ${sound.duration.toFixed(2)}s`;
            player.play().catch(() => {
              if (this.dom === dom) status.textContent = 'Could not preview this sound. Try the player’s play button.';
            });
          });
          row.append(select, preview);
          list.append(row);
        }
        if (!list.children.length) list.textContent = isMusic ? 'No matching music.' : 'No matching sounds.';
      };
      search.addEventListener('input', render);
      dom.append(heading, search, list, status, player);
      const repeat = document.createElement('button');
      repeat.type = 'button';
      repeat.textContent = 'Repeat preview';
      repeat.setAttribute('aria-pressed', 'false');
      repeat.addEventListener('click', () => {
        player.loop = !player.loop;
        repeat.setAttribute('aria-pressed', String(player.loop));
      });
      dom.append(repeat);
      render();
    } else {
      let hsv = rgbHsv(target.rgb);
      const plane = document.createElement('div');
      plane.className = 'editor-color-plane';
      plane.tabIndex = 0;
      plane.setAttribute('role', 'slider');
      plane.setAttribute('aria-label', 'Color saturation and brightness. Use left/right for saturation and up/down for brightness.');
      plane.setAttribute('aria-valuemin', '0');
      plane.setAttribute('aria-valuemax', '100');
      const marker = document.createElement('span');
      marker.className = 'editor-color-marker';
      plane.append(marker);
      const hue = document.createElement('input');
      hue.type = 'range';
      hue.min = '0';
      hue.max = '359';
      hue.className = 'editor-color-hue';
      hue.setAttribute('aria-label', 'Hue');
      const label = document.createElement('label');
      label.className = 'editor-color-hex';
      label.textContent = 'HEX';
      const hex = document.createElement('input');
      hex.type = 'text';
      hex.maxLength = 7;
      hex.spellcheck = false;
      hex.setAttribute('aria-label', 'Hex color');
      label.append(hex);
      const select = document.createElement('button');
      select.type = 'button';
      select.className = 'editor-color-select';
      select.setAttribute('aria-label', 'Pick color from screen');
      select.title = typeof window.EyeDropper === 'function'
        ? 'Pick color from screen' : 'Screen eyedropper is not supported in this browser';
      select.disabled = typeof window.EyeDropper !== 'function';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'm14 5 5 5M12 7l5 5M4 16l9-9 4 4-9 9H4v-4Zm10-9 4-4a2.1 2.1 0 0 1 3 3l-4 4');
      icon.append(path);
      select.append(icon);
      const row = document.createElement('div');
      row.className = 'editor-color-controls';
      row.append(select, label);
      const status = document.createElement('span');
      status.className = 'editor-color-status';
      status.setAttribute('role', 'status');
      status.hidden = true;
      dom.append(plane, hue, row, status);
      const paint = (write = true) => {
        const rgb = hsvRgb(hsv);
        plane.style.backgroundColor = rgbHex(hsvRgb([hsv[0], 1, 1]));
        marker.style.left = `${hsv[1] * 100}%`;
        marker.style.top = `${(1 - hsv[2]) * 100}%`;
        hue.value = Math.round(hsv[0]);
        hex.value = rgbHex(rgb);
        hex.removeAttribute('aria-invalid');
        plane.setAttribute('aria-valuenow', Math.round(hsv[1] * 100));
        plane.setAttribute('aria-valuetext', `${Math.round(hsv[1] * 100)}% saturation, ${Math.round(hsv[2] * 100)}% brightness`);
        if (write) this.replace(rgb.join(', '), true);
      };
      const pick = event => {
        const bounds = plane.getBoundingClientRect();
        hsv[1] = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
        hsv[2] = 1 - Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
        paint();
      };
      plane.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        plane.focus();
        plane.setPointerCapture(event.pointerId);
        pick(event);
        const stop = () => {
          plane.removeEventListener('pointermove', pick);
          plane.removeEventListener('pointerup', stop);
          plane.removeEventListener('pointercancel', stop);
          plane.removeEventListener('lostpointercapture', stop);
          if (plane.hasPointerCapture(event.pointerId)) plane.releasePointerCapture(event.pointerId);
          this.cleanupDrag = null;
        };
        this.cleanupDrag = stop;
        plane.addEventListener('pointermove', pick);
        plane.addEventListener('pointerup', stop);
        plane.addEventListener('pointercancel', stop);
        plane.addEventListener('lostpointercapture', stop);
      });
      plane.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        const axis = ['ArrowLeft', 'ArrowRight'].includes(event.key) ? 1 : 2;
        const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : 1;
        hsv[axis] = Math.max(0, Math.min(1, hsv[axis] + direction * (event.shiftKey ? .1 : .01)));
        paint();
      });
      hue.addEventListener('input', () => { hsv[0] = Number(hue.value); paint(); });
      select.addEventListener('click', async () => {
        if (typeof window.EyeDropper !== 'function' || this.eyedropperAbort) return;
        const controller = new AbortController();
        this.eyedropperAbort = controller;
        status.hidden = true;
        try {
          const result = await new window.EyeDropper().open({ signal: controller.signal });
          if (this.dom !== dom || controller.signal.aborted) return;
          const rgb = hexRgb(result.sRGBHex);
          if (!rgb) return;
          hsv = rgbHsv(rgb);
          paint();
        } catch (error) {
          if (this.dom === dom && error.name !== 'AbortError') {
            status.textContent = 'Could not sample the screen. Use the color panel or hex field.';
            status.hidden = false;
          }
        } finally {
          if (this.eyedropperAbort === controller) this.eyedropperAbort = null;
        }
      });
      hex.addEventListener('input', () => {
        const rgb = hexRgb(hex.value);
        hex.setAttribute('aria-invalid', String(!rgb));
        if (!rgb) return;
        hsv = rgbHsv(rgb);
        paint();
      });
      paint(false);
    }
    document.body.append(dom);
    this.view.requestMeasure({
      read: view => ({ coords: view.coordsAtPos(target.from), end: view.coordsAtPos(target.to), width: dom.offsetWidth, height: dom.offsetHeight }),
      write: ({ coords, end, width, height }) => {
        if (!coords || this.dom !== dom) return;
        const side = (end?.right ?? coords.right) + 12;
        const left = target.kind !== 'number'
          ? (side + width < window.innerWidth - 8 ? side : coords.left - width - 12)
          : coords.left - width / 2;
        const top = target.kind !== 'number' ? coords.top : (coords.top > height + 12 ? coords.top - height - 8 : coords.bottom + 8);
        dom.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
        dom.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
      },
    });
  }

  /**
   * Removes event listeners.
   */
  destroy() {
    this.close();
    document.removeEventListener('pointerdown', this.closeOutside);
    document.removeEventListener('keydown', this.closeEscape);
    this.view.scrollDOM.removeEventListener('scroll', this.closeOnScroll);
    window.removeEventListener('resize', this.closeOnScroll);
  }
}

export const editorValueTools = ViewPlugin.fromClass(ValueTools, {
  eventHandlers: {
    pointerup() { this.refresh(); },
  },
});