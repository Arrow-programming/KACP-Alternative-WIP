/**
 * Icons for editor controls.
 * @module lib/editorControlIcon
 */
/**
 * Creates an SVG icon element.
 * @param {'down'|'up'|'right'|'close'} name
 * @returns {SVGElement}
 */
export function editorControlIcon(name) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(namespace, 'path');
  path.setAttribute('d', {
    down: 'M6 9l6 6 6-6',
    up: 'M6 15l6-6 6 6',
    right: 'M9 6l6 6-6 6',
    close: 'M6 6l12 12M18 6L6 18',
  }[name]);
  svg.append(path);
  return svg;
}