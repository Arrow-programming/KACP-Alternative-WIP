/**
 * Images that programs can load with getImage.
 * @module lib/programImages
 */
let modules = {};
try {
  modules = import.meta.glob(
    '../assets/Avatars/**/*.{png,PNG,jpg,JPG,jpeg,webp,svg}',
    { eager: true, query: '?inline', import: 'default' },
  );
} catch {
  // import.meta.glob isn't available outside vite
}

/**
 * Images that programs can load, sorted by name. Each has `name`, `label`, `group` and `src`.
 * @type {Object[]}
 */
export const programImages = Object.entries(modules).map(([path, src]) => {
  const filename = path.split('/').pop().replace(/\.[^.]+$/, '');
  const id = filename[0].toLowerCase() + filename.slice(1);
  const group = path.split('/').at(-2);
  return { name: `avatars/${id}`, label: id, group, src };
}).sort((a, b) => a.name.localeCompare(b.name));

export const programImageSources = Object.fromEntries(programImages.map(image => [image.name, image.src]));