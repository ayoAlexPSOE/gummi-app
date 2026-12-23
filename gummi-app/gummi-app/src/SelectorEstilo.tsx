// Botones para elegir el estilo de la app. Se usa en el perfil y en las Novedades.
import { useEffect, useState } from 'react'
import { vibra } from './movil'
import { TEMAS, ponerTema, temaGuardado, type Tema } from './tema'

const CAMBIO = 'gummi-tema-cambio'

export default function SelectorEstilo() {
  const [tema, setTema] = useState<Tema>(temaGuardado)
  // si hay dos a la vez (Novedades abiertas desde el perfil), los dos marcan el mismo
  useEffect(() => {
    const f = (e: Event) => setTema((e as CustomEvent<Tema>).detail)
    window.addEventListener(CAMBIO, f)
    return () => window.removeEventListener(CAMBIO, f)
  }, [])
  const elegir = (t: Tema) => { ponerTema(t); window.dispatchEvent(new CustomEvent(CAMBIO, { detail: t })); vibra(10) }
  return (
    <div className="estilos" role="radiogroup" aria-label="Estilo de la app">
      {TEMAS.map(([id, n]) => (
        <button type="button" key={id} role="radio" aria-checked={tema === id} className={'sec estilo-' + id + (tema === id ? ' puesto' : '')} onClick={() => elegir(id)}>
          <span className="muestra" aria-hidden="true"><i /><i /><i /></span><b>{n}{tema === id ? ' ✓' : ''}</b>
        </button>
      ))}
    </div>
  )
}
