// Banda de la beta: estilo (Actual/Calle/Estadio) y, según el estilo, neón y brillo o fondo y letra.
// Solo existe en la beta; se guarda en este móvil (localStorage).
import { useEffect, useState } from 'react'

const NEONES = [
  ['actual', 'Cian y rosa'],
  ['cian', 'Cian'],
  ['blanco', 'Blanco'],
  ['dorado', 'Dorado'],
  ['morado', 'Morado'],
  ['verde', 'Verde'],
] as const
const BRILLOS = [['medio', 'Normal'], ['brillante', 'Brillante'], ['suave', 'Suave']] as const
const CLAVE = 'gummi-neon-beta'
const CLAVE_TEMA = 'gummi-tema-beta'
const CFONDOS = [['negro', 'Negro'], ['plata', 'Plata'], ['azul', 'Azul']] as const
const LETRAS = [['barlow', 'Barlow'], ['oswald', 'Oswald']] as const
const CLAVE_CALLE = 'gummi-calle-beta'
// Letras para títulos y números de Estadio (el texto normal sigue en Inter). Cada una se descarga solo si se elige.
const LETRAS_ESTADIO = [['archivo', 'Archivo'], ['actual', 'Actual'], ['montserrat', 'Montserrat'], ['barlow', 'Barlow'], ['saira', 'Saira'], ['outfit', 'Outfit']] as const
const CARGAR_LETRA: Record<string, () => Promise<unknown>> = {
  archivo: () => import('@fontsource-variable/archivo/wdth.css'),
  actual: () => Promise.resolve(),
  montserrat: () => Promise.all([import('@fontsource/montserrat/700.css'), import('@fontsource/montserrat/800.css')]),
  barlow: () => Promise.all([import('@fontsource/barlow-semi-condensed/700.css'), import('@fontsource/barlow-semi-condensed/800.css')]),
  saira: () => Promise.all([import('@fontsource/saira/700.css'), import('@fontsource/saira/800.css')]),
  outfit: () => Promise.all([import('@fontsource/outfit/700.css'), import('@fontsource/outfit/800.css')]),
}
const CLAVE_LETRA_ESTADIO = 'gummi-estadio-letra-beta'
const TEMAS = [['actual', 'Actual'], ['calle', 'Calle'], ['estadio', 'Estadio']] as const

function leer(): [number, number] {
  try {
    const [n, b] = (localStorage.getItem(CLAVE) || '').split('|')
    return [Math.max(0, NEONES.findIndex((x) => x[0] === n)), Math.max(0, BRILLOS.findIndex((x) => x[0] === b))]
  } catch { return [0, 0] }
}

export default function BandaBeta() {
  const [[n, b], set] = useState(leer)
  const [tema, setTema] = useState<string>(() => { try { const t = localStorage.getItem(CLAVE_TEMA); return TEMAS.some((x) => x[0] === t) ? t! : 'actual' } catch { return 'actual' } })
  const calle = tema === 'calle'
  const estadio = tema === 'estadio'
  const siguienteTema = () => setTema(TEMAS[(TEMAS.findIndex((x) => x[0] === tema) + 1) % TEMAS.length][0])
  const [[cf, le], setC] = useState<[number, number]>(() => {
    try {
      const [f, l] = (localStorage.getItem(CLAVE_CALLE) || '').split('|')
      return [Math.max(0, CFONDOS.findIndex((x) => x[0] === f)), Math.max(0, LETRAS.findIndex((x) => x[0] === l))]
    } catch { return [0, 0] }
  })
  useEffect(() => {
    const d = document.documentElement.dataset
    if (!calle) { delete d.cfondo; delete d.letra; return }
    if (CFONDOS[cf][0] === 'azul') delete d.cfondo; else d.cfondo = CFONDOS[cf][0]
    d.letra = LETRAS[le][0]
    try { localStorage.setItem(CLAVE_CALLE, CFONDOS[cf][0] + '|' + LETRAS[le][0]) } catch { /* da igual */ }
  }, [calle, cf, le])
  // Estadio: letra Archivo (la del estilo) o la actual de la app (Inter)
  const [lEst, setLEst] = useState(() => { try { return Math.max(0, LETRAS_ESTADIO.findIndex((x) => x[0] === localStorage.getItem(CLAVE_LETRA_ESTADIO))) } catch { return 0 } })
  useEffect(() => {
    const d = document.documentElement.dataset
    if (!estadio) { delete d.eletra; return }
    d.eletra = LETRAS_ESTADIO[lEst][0]
    CARGAR_LETRA[LETRAS_ESTADIO[lEst][0]]()
    try { localStorage.setItem(CLAVE_LETRA_ESTADIO, LETRAS_ESTADIO[lEst][0]) } catch { /* da igual */ }
  }, [estadio, lEst])
  useEffect(() => {
    const d = document.documentElement.dataset
    if (calle) {
      d.tema = 'calle'
      // letras del estilo calle: solo se descargan si se activa
      import('@fontsource-variable/archivo/wdth.css')
      import('@fontsource/oswald/700.css')
      import('@fontsource/barlow-condensed/800.css')
    } else if (estadio) {
      d.tema = 'estadio'
      // títulos y números en Archivo (con ancho variable); el texto sigue en Inter
      import('@fontsource-variable/archivo/wdth.css')
    } else delete d.tema
    try { localStorage.setItem(CLAVE_TEMA, tema) } catch { /* da igual */ }
  }, [tema])
  useEffect(() => {
    const d = document.documentElement.dataset
    if (tema !== 'actual') { delete d.neon; delete d.brillo; return }
    d.neon = NEONES[n][0]
    d.brillo = BRILLOS[b][0]
    try { localStorage.setItem(CLAVE, NEONES[n][0] + '|' + BRILLOS[b][0]) } catch { /* sin almacenamiento: da igual */ }
  }, [n, b, tema])
  return (
    <div className="beta-banda" style={{ display: 'flex' }}>
      <span className="clic" style={{ flex: 1, borderRight: '1px solid #0003' }} onClick={siguienteTema}>
        ✨ Estilo: {TEMAS.find((x) => x[0] === tema)![1]}
      </span>
      {estadio && (
        <span className="clic" style={{ flex: 1 }} onClick={() => setLEst((lEst + 1) % LETRAS_ESTADIO.length)}>
          🔤 Letra: {LETRAS_ESTADIO[lEst][1]}
        </span>
      )}
      {calle && <>
      <span className="clic" style={{ flex: 1, borderRight: '1px solid #0003' }} onClick={() => setC([(cf + 1) % CFONDOS.length, le])}>
        🌌 Fondo: {CFONDOS[cf][1]}
      </span>
      <span className="clic" style={{ flex: 1 }} onClick={() => setC([cf, (le + 1) % LETRAS.length])}>
        🔤 Letra: {LETRAS[le][1]}
      </span>
      </>}
      {tema === 'actual' && <>
      <span className="clic" style={{ flex: 1, borderRight: '1px solid #0003' }} onClick={() => set([(n + 1) % NEONES.length, b])}>
        🎨 Neón: {NEONES[n][1]}
      </span>
      <span className="clic" style={{ flex: 1 }} onClick={() => set([n, (b + 1) % BRILLOS.length])}>
        💡 Brillo: {BRILLOS[b][1]}
      </span>
      </>}
    </div>
  )
}
