export const C = {
  bg: '#16171c',
  bg2: '#111216',
  bg3: '#0b0c0f',
  panel: '#1d1f26',
  panel2: '#262934',
  line: '#2a2e3a',
  text: '#eceef4',
  muted: '#949aab',
  accent: '#7c5cff',
  accent2: '#9a82ff',
  green: '#3ddc84',
  red: '#f0475b',
}

export function hue(name = '') {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
export const nameColor = (name) => `hsl(${hue(name)}, 50%, 45%)`
