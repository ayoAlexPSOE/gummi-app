// Carta estilo FIFA del jugador: media grande, posición, foto y nombre.
// El color de la carta depende de la media (bronce, plata, oro y TOTY).
import { abrevPos } from './equipos'
import { carta as defCarta, basePorMedia } from './cartas'

// Todas las cartas del catálogo tienen fondo de imagen (public/cartas/<id>.webp)
const fondo = (t: string) => (defCarta(t) ? { backgroundImage: `url(${import.meta.env.BASE_URL}cartas/${t}.webp)` } : {})
const clases = (t: string) => { const d = defCarta(t); return d ? ' con-fondo' + (d.claro ? ' fondo-claro' : '') : '' }

export default function Carta({ p, nota, onClick, mini, ancho, skin }: { p: any; nota: number | null | undefined; onClick?: () => void; mini?: boolean; ancho?: number; skin?: string | null }) {
  const n = nota == null ? null : Math.round(Number(nota))
  // skin = carta elegida (bronce, oro, navidad…); si no hay, la que toca por media
  const def = defCarta(skin)
  const tipo = def ? def.id : basePorMedia(n)
  const nombre = (p.apodo || p.nombre || '?') as string
  const ini = nombre.slice(0, 2).toUpperCase()
  if (mini) {
    // Versión pequeña para listas: solo la forma, el color y la media
    return (
      <span className={'carta carta-mini carta-' + tipo + clases(tipo)} style={{ ...fondo(tipo), ...(ancho ? { width: ancho } : {}) }} aria-label={n != null ? 'Media ' + n : 'Sin media'}>
        <span className="carta-brillo" />
        <b className="carta-media">{n ?? '–'}</b>
        <span className="carta-pos">{abrevPos(p.posicion) || ''}</span>
      </span>
    )
  }
  return (
    <button type="button" className={'carta carta-' + tipo + clases(tipo)} onClick={onClick} style={{ ...fondo(tipo), ...(ancho ? { width: ancho } : {}) }} aria-label={`${nombre}${n != null ? ', media ' + n : ''}`}>
      <span className="carta-brillo" />
      <span className="carta-izq">
        <b className="carta-media">{n ?? '–'}</b>
        <span className="carta-pos">{abrevPos(p.posicion) || '—'}</span>
      </span>
      <span className="carta-foto">
        {p.foto_url ? <img src={p.foto_url} alt="" loading="lazy" /> : <span className="carta-ini">{ini}</span>}
      </span>
      <span className="carta-nombre">{nombre}</span>
      <span className="carta-linea" />
      <span className="carta-pie">{def ? (def.emoji ? def.emoji + ' ' : '') + def.nombre.toUpperCase() : tipo === 'toty' ? 'TOTY' : tipo === 'sin' ? 'SIN MEDIA' : tipo.toUpperCase()}</span>
    </button>
  )
}
