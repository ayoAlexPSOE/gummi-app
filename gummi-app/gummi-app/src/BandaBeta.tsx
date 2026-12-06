// Banda de la beta: toca la IZQUIERDA para cambiar el color del neón y la DERECHA para cambiar el brillo.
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

function leer(): [number, number] {
  try {
    const [n, b] = (localStorage.getItem(CLAVE) || '').split('|')
    return [Math.max(0, NEONES.findIndex((x) => x[0] === n)), Math.max(0, BRILLOS.findIndex((x) => x[0] === b))]
  } catch { return [0, 0] }
}

export default function BandaBeta() {
  const [[n, b], set] = useState(leer)
  const [calle, setCalle] = useState(() => { try { return localStorage.getItem(CLAVE_TEMA) === 'calle' } catch { return false } })
  useEffect(() => {
    const d = document.documentElement.dataset
    if (calle) {
      d.tema = 'calle'
      // letras del estilo calle: solo se descargan si se activa
      import('@fontsource/anton/400.css')
      import('@fontsource-variable/archivo/wdth.css')
    } else delete d.tema
    try { localStorage.setItem(CLAVE_TEMA, calle ? 'calle' : 'actual') } catch { /* da igual */ }
  }, [calle])
  useEffect(() => {
    const d = document.documentElement.dataset
    if (calle) { delete d.neon; delete d.brillo; return }
    d.neon = NEONES[n][0]
    d.brillo = BRILLOS[b][0]
    try { localStorage.setItem(CLAVE, NEONES[n][0] + '|' + BRILLOS[b][0]) } catch { /* sin almacenamiento: da igual */ }
  }, [n, b, calle])
  return (
    <div className="beta-banda" style={{ display: 'flex' }}>
      <span className="clic" style={{ flex: 1, borderRight: '1px solid #0003' }} onClick={() => setCalle(!calle)}>
        ✨ Estilo: {calle ? 'Calle' : 'Actual'}
      </span>
      {!calle && <>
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
