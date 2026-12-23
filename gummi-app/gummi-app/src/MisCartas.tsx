// Colección de cartas del perfil (beta): las conseguidas se pueden poner; las bloqueadas
// dicen qué hay que hacer y cuánto te falta.
import { CARTAS, DatosCartas, conseguida } from './cartas'
import Carta from './Carta'
import { vibra } from './movil'

export default function MisCartas({ yo, nota, datos, elegida, onElegir }: { yo: any; nota: number | null; datos: DatosCartas | null; elegida: string; onElegir: (id: string) => void }) {
  if (!datos) return <p className="mut">Cargando cartas…</p>
  const total = CARTAS.filter((c) => conseguida(c, datos)).length
  const grupo = (g: 'base' | 'especial' | 'tienda', titulo: string) => (
    <>
      <div className="mc-titulo">{titulo}</div>
      <div className="mc-grid">
        {CARTAS.filter((c) => c.grupo === g).map((c) => {
          const ok = conseguida(c, datos)
          const [a, b] = c.progreso(datos)
          return (
            <div key={c.id} className={'mc-item' + (ok ? '' : ' bloqueada') + (elegida === c.id ? ' puesta' : '')}>
              <Carta p={yo} nota={nota} skin={c.id} onClick={ok ? () => { vibra(); onElegir(c.id) } : undefined} />
              {!ok && <span className="mc-candado">🔒</span>}
              <div className="mc-nombre">{c.emoji ? c.emoji + ' ' : ''}{c.nombre}{elegida === c.id && <span className="mc-puesta">PUESTA</span>}</div>
              <div className="mc-como">{c.como}</div>
              {!ok && (a >= b ? (
                <div className="mc-num mc-llega">✨ ¡Conseguida! Te llega en unos minutos</div>
              ) : (
                <>
                  {b > 1 && <div className="mc-barra"><i style={{ width: (100 * a) / b + '%' }} /></div>}
                  {b > 1 && <div className="mc-num">{c.etiqueta ? c.etiqueta(a) : `${a}/${b}`}</div>}
                </>
              ))}
            </div>
          )
        })}
      </div>
    </>
  )
  return (
    <div className="mis-cartas">
      <p className="mut">Tienes <b>{total}</b> de {CARTAS.length}. Toca una conseguida para ponértela.</p>
      {grupo('base', 'Por media')}
      {grupo('especial', 'Especiales')}
      {CARTAS.some((c) => c.grupo === 'tienda') && grupo('tienda', 'De la tienda (sobre de cartas)')}
    </div>
  )
}
