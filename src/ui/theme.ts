/** Light or dark: what the phone says, unless he chose one in Settings. index.html applies it before anything is drawn. */
export type Look = 'auto' | 'light' | 'dark'

const phone = matchMedia('(prefers-color-scheme: dark)')

export function getLook(): Look {
  const v = localStorage.getItem('look')
  return v === 'light' || v === 'dark' ? v : 'auto'
}

function paint() {
  const look = getLook()
  const dark = look === 'auto' ? phone.matches : look === 'dark'
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? '#0a0b0e' : '#f4f4f5'
}

export function setLook(look: Look) {
  if (look === 'auto') localStorage.removeItem('look')
  else localStorage.setItem('look', look)
  paint()
}

phone.addEventListener('change', paint)
paint()
