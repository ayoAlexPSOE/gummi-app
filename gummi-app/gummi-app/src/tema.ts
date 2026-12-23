// Estilo de la app: el de siempre, Estadio o Calle. Se elige en el perfil y se guarda en este móvil.
export const TEMAS = [
  ['actual', 'Actual', 'Azul Champions con brillos'],
  ['estadio', 'Estadio', 'Azul noche, sobrio'],
  ['calle', 'Calle', 'Negro y naranja'],
] as const
export type Tema = (typeof TEMAS)[number][0]
const CLAVE = 'gummi-tema'
const FONDO: Record<Tema, string> = { actual: '#040826', estadio: '#090c13', calle: '#0c0c0c' }

export const temaGuardado = (): Tema => {
  try { const t = localStorage.getItem(CLAVE); return TEMAS.some((x) => x[0] === t) ? (t as Tema) : 'actual' } catch { return 'actual' }
}

export function ponerTema(t: Tema) {
  const d = document.documentElement.dataset
  if (t === 'actual') delete d.tema
  else {
    d.tema = t
    // la letra de títulos y números solo se descarga si se usa
    import('@fontsource/montserrat/700.css'); import('@fontsource/montserrat/800.css')
  }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', FONDO[t])
  try { localStorage.setItem(CLAVE, t) } catch { /* sin almacenamiento */ }
}
