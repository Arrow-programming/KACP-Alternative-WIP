import leafBlue from '../assets/Avatars/Leaves/leafBlue.png'
import leafRed from '../assets/Avatars/Leaves/leafRed.png'
import leafYellow from '../assets/Avatars/Leaves/leafYellow.png'
import leafGreen from '../assets/Avatars/Leaves/leafGreen.png'
import leafPurple from '../assets/Avatars/Leaves/leafPurple.png'

export const avatarPresets = [
  { id: 'leafBlue',   label: 'Blue Leaf',   src: leafBlue },
  { id: 'leafRed',    label: 'Red Leaf',    src: leafRed },
  { id: 'leafYellow', label: 'Yellow Leaf', src: leafYellow },
  { id: 'leafGreen',  label: 'Green Leaf',  src: leafGreen },
  { id: 'leafPurple', label: 'Purple Leaf', src: leafPurple },
]

export const avatarOptions = avatarPresets.map(({ id, label }) => ({
  id,
  label,
  value: `image:${id}`,
}))
