export const avatarPresets = [
  { id: 'orbit', label: 'Orbit', color: '#2A835F', shape: 'M32 13a19 19 0 1 0 0 38 19 19 0 0 0 0-38Zm0 6a13 13 0 1 1 0 26 13 13 0 0 1 0-26Zm18-5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z' },
  { id: 'spark', label: 'Spark', color: '#f39b36', shape: 'm32 9 5.7 16.3L54 32l-16.3 6.7L32 55l-5.7-16.3L10 32l16.3-6.7L32 9Z' },
  { id: 'leaf', label: 'Leaf', color: '#31a77b', shape: 'M51 12C29 12 13 21 13 38c0 8 6 14 14 14 17 0 26-18 24-40ZM17 48c7-9 16-16 27-23' },
  { id: 'diamond', label: 'Diamond', color: '#9a69d4', shape: 'm32 10 21 22-21 22-21-22 21-22Zm0 0v44m-21-22h42' },
  { id: 'flower', label: 'Flower', color: '#e16b87', shape: 'M32 30c-10-19-20-10-9 2-17-1-17 13 0 12-10 13 0 21 9 5 9 16 19 8 9-5 17 1 17-13 0-12 11-12 1-21-9-2Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z' },
  { id: 'wave', label: 'Wave', color: '#289fbd', shape: 'M10 24c8-8 16-8 24 0s16 8 20 0M10 34c8-8 16-8 24 0s16 8 20 0M10 44c8-8 16-8 24 0s16 8 20 0' },
];

export const avatarOptions = avatarPresets.map(({ id, label }) => ({ id, label, value: `shape:${id}` }));

const legacyMap = {
  orbit: 'leafBlue',
  spark: 'leafYellow',
  leaf: 'leafGreen',
  diamond: 'leafPurple',
  flower: 'leafRed',
  wave: 'leafBlue',
}

function Avatar({ value, size = 40 }) {
  const [kind, rawId] = (value ?? '').split(':')
  const id = kind === 'shape' ? legacyMap[rawId] : rawId
  const preset = avatarPresets.find((p) => p.id === id)

  if (!preset) return null

  return (
    <img src={preset.src}alt={preset.label} width={size}height={size}style={{ borderRadius: '50%', objectFit: 'cover' }}/>
  )
}
