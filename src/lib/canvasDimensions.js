export const MAX_CANVAS_DIMENSION = 900;

export function isValidCanvasDimension(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '') return false;
  const dimension = Number(value);
  return Number.isSafeInteger(dimension) && dimension >= 1 && dimension <= MAX_CANVAS_DIMENSION;
}

export function getCanvasDimension(value) {
  return isValidCanvasDimension(value) ? Number(value) : 400;
}
