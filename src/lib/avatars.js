const modules = import.meta.glob(
  '../assets/Avatars/*/*.{png,PNG,jpg,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const groups = [
  { folder: 'Leaves', prefix: 'leaf', label: 'Leaf' },
  { folder: 'Birds', prefix: 'bird', label: 'Bird' },
  { folder: 'Dinos', prefix: 'dino', label: 'Dino' },
  { folder: 'Planets', prefix: 'planet', label: 'Planet' },
]

const colors = ['Blue', 'Red', 'Yellow', 'Green', 'Purple']

export const avatarPresets = groups.flatMap(({ folder, prefix, label }) =>
  colors
    .map((color) => {
      const id = `${prefix}${color}`
      const entry = Object.entries(modules).find(([path]) => {
        const parts = path.split('/')
        const dir = parts[parts.length - 2]
        const file = parts[parts.length - 1].toLowerCase()
        return dir === folder && file.startsWith(id.toLowerCase() + '.')
      })
      return entry ? { id, label: `${color} ${label}`, src: entry[1] } : null
    })
    .filter(Boolean)
)

export const avatarOptions = avatarPresets.map(({ id, label }) => ({
  id,
  label,
  value: `image:${id}`,
}))
