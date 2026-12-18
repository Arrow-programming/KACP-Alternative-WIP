const modules = import.meta.glob(
  '../assets/Avatars/Leaves/*.{png,PNG,jpg,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const colors = ['Blue', 'Red', 'Yellow', 'Green', 'Purple']

export const avatarPresets = colors
  .map((color) => {
    const id = `leaf${color}`
    const entry = Object.entries(modules).find(([path]) =>
      path.split('/').pop().toLowerCase().startsWith(id.toLowerCase() + '.')
    )
    return entry ? { id, label: `${color} Leaf`, src: entry[1] } : null
  })
  .filter(Boolean)

export const avatarOptions = avatarPresets.map(({ id, label }) => ({
  id,
  label,
  value: `image:${id}`,
}))
