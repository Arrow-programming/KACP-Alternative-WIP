// Inline assets so images also work in opaque-origin sandbox frames and captures.
// The same directory powers profile avatars; new files automatically join the library.
let modules = {};
try {
  modules = import.meta.glob(
    '../assets/Avatars/**/*.{png,PNG,jpg,JPG,jpeg,webp,svg}',
    { eager: true, query: '?inline', import: 'default' },
  );
} catch {
  // Plain Node imports (renderer detection tests) don't have Vite asset transforms.
}

export const programImages = Object.entries(modules).map(([path, src]) => {
  const filename = path.split('/').pop().replace(/\.[^.]+$/, '');
  const id = filename[0].toLowerCase() + filename.slice(1);
  const group = path.split('/').at(-2);
  return { name: `avatars/${id}`, label: id, group, src };
}).sort((a, b) => a.name.localeCompare(b.name));

export const programImageSources = Object.fromEntries(programImages.map(image => [image.name, image.src]));