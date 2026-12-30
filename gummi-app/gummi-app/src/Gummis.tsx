// Tu saldo de Gummis en la cabecera. Al tocarlo se explica cómo se gana cada cosa.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAtras } from './movil'
import { miles } from './util'

const GANAR: [string, [string, string][]][] = [
  ['⚽ En los partidos', [['Jugar', '+150'], ['Ganar', '+50'], ['Cada gol', '+20'], ['Cada asistencia', '+10'], ['Salir en el once ideal', '+50'], ['Ser MVP', '+250']]],
  ['🎮 En los juegos', [['Apostar', 'según la cuota'], ['Quiniela, cada acierto', '+15'], ['Quiniela, el pleno', '25.000'], ['Leyenda del día', 'de 10 a 50'], ['Penaltis', 'lo que os juguéis'], ['Ruleta', 'hasta 35 a 1']]],
]

export default function Gummis({ saldo, onTienda }: { saldo: number | null; onTienda: () => void }) {
  const [abierto, setAbierto] = useState(false)
  useAtras(abierto, () => setAbierto(false))
  useEffect(() => {
    if (!abierto) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto])
  if (saldo == null) return null
  const n = miles(saldo)
  return (
    <>
      <button className="gm-saldo" onClick={() => setAbierto(true)} aria-label={`Tienes ${n} Gummis. Ver cómo se ganan`}>🪙 {n}</button>
      {abierto && createPortal(
        <div className="modal-fondo" onClick={() => setAbierto(false)}>
          <div className="modal gm-modal" role="dialog" aria-modal="true" aria-label="Tus Gummis" onClick={(e) => e.stopPropagation()}>
            <div className="gm-total"><span className="mut">Tus Gummis</span><b>🪙 {n}</b></div>
            {GANAR.map(([t, filas]) => (
              <div key={t} className="gm-grupo">
                <b>{t}</b>
                {filas.map(([q, c]) => <div key={q}><span>{q}</span><b>{c}</b></div>)}
              </div>
            ))}
            <p className="mut">Los del partido llegan al cerrarse la votación. Si te quedas con menos de 100, cada semana te damos 200.</p>
            <div className="modal-botones">
              <button className="sec" onClick={() => setAbierto(false)}>Cerrar</button>
              <button onClick={() => { setAbierto(false); onTienda() }}>🛒 Ir a la tienda</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
