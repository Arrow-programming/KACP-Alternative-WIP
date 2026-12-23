/**
 * Canvas size limits and validation.
 * @module lib/canvasDimensions
 */
export const MIN_CANVAS_DIMENSION = 300;
export const MAX_CANVAS_DIMENSION = 900;

/**
 * Checks that a value is a whole number (or numeric string) within the allowed
 * canvas size, MIN_CANVAS_DIMENSION to MAX_CANVAS_DIMENSION inclusive.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidCanvasDimension(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '') return false;
  const dimension = Number(value);
  return Number.isSafeInteger(dimension)
    && dimension >= MIN_CANVAS_DIMENSION
    && dimension <= MAX_CANVAS_DIMENSION;
}

/**
 * Converts a stored or typed value to a usable canvas size. Invalid or
 * out-of-range values become 400; they are not clamped.
 *
 * @param {unknown} value
 * @returns {number}
 */
export function getCanvasDimension(value) {
  return isValidCanvasDimension(value) ? Number(value) : 400;
}
