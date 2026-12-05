// Banda de la beta: tocándola se cambia el fondo de la app para probar diseños.
// Solo existe en la beta; se guarda en este móvil (localStorage).
import { useEffect, useState } from 'react'

const FONDOS = [
  ['estrellas', 'Estrellas (el actual)'],
  ['estadio', 'Estadio de noche'],
  ['cesped', 'Césped'],
  ['aurora', 'Aurora'],
  ['carbono', 'Carbono'],
  ['pro', 'Diseño Pro'],
] as const
const CLAVE = 'gummi-fondo-beta'

export default function BandaBeta() {
  const [i, setI] = useState(() => {
    try { return Math.max(0, FONDOS.findIndex((f) => f[0] === localStorage.getItem(CLAVE))) } catch { return 0 }
  })
  useEffect(() => {
    const id = FONDOS[i][0]
    if (id === 'estrellas') delete document.documentElement.dataset.fondo
    else document.documentElement.dataset.fondo = id
    try { localStorage.setItem(CLAVE, id) } catch { /* sin almacenamiento: da igual */ }
  }, [i])
  return (
    <div className="beta-banda clic" onClick={() => setI((i + 1) % FONDOS.length)}>
      🧪 BETA · Fondo: {FONDOS[i][1]} <span style={{ opacity: 0.7 }}>(toca para cambiar)</span>
    </div>
  )
}
