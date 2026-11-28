// Dark theme in the spirit of chat apps: darkest rail, darker sidebar, chat area,
// raised cards. Our own purple accent.
export const C = {
  rail: '#0f1014',
  side: '#16171c',
  bg: '#1c1d23',
  bg2: '#131418',
  bg3: '#0b0c0f',
  panel: '#24262e',
  panel2: '#2e313b',
  hover: '#2a2c35',
  line: '#2c2f3a',
  text: '#eef0f6',
  sub: '#b7bccb',
  muted: '#8a90a2',
  accent: '#7c5cff',
  accent2: '#9a82ff',
  green: '#3ddc84',
  red: '#f0475b',
  yellow: '#f0b232',
}

export function hue(name = '') {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
export const nameColor = (name) => `hsl(${hue(name)}, 50%, 45%)`
export const nameText = (name) => `hsl(${hue(name)}, 70%, 72%)`
