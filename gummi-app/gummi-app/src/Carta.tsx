// Carta estilo FIFA del jugador: media grande, posición, foto y nombre.
// El color de la carta depende de la media (bronce, plata, oro y TOTY).
import { useEffect, useState } from 'react'
import { abrevPos } from './equipos'
import { recortar } from './recorte'
import { Distintivo } from './EnRacha'
import type { Racha } from './rachas'
import { carta as defCarta, basePorMedia } from './cartas'

// Todas las cartas del catálogo tienen fondo de imagen (public/cartas/<id>.webp).
// La imagen mide 510×714: el marco (420×588) en el centro y alrededor sitio para puntas y adornos.
// v=2 obliga a los móviles a bajar las nuevas.
const fondo = (t: string) => (defCarta(t) ? { backgroundImage: `url(${import.meta.env.BASE_URL}cartas/${t}.webp?v=2)` } : {})
const clases = (t: string) => { const d = defCarta(t); return d ? ' con-fondo' + (d.claro ? ' fondo-claro' : '') : '' }

// Nombres largos: letra más pequeña y más junta para que quepan enteros
const tamNombre = (n: string) => {
  const l = n.length
  if (l <= 10) return undefined
  if (l <= 13) return { fontSize: '9.5cqw', letterSpacing: '0' }
  // Muy largos: en dos líneas (siguen centrados en la misma franja)
  return { fontSize: '8.2cqw', letterSpacing: '0', whiteSpace: 'normal' as const, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const }
}

export default function Carta({ p, nota, onClick, mini, ancho, skin, racha }: { p: any; nota: number | null | undefined; onClick?: () => void; mini?: boolean; ancho?: number; skin?: string | null; racha?: Racha | null }) {
  const n = nota == null ? null : Math.round(Number(nota))
  // skin = carta elegida (bronce, oro, navidad…); si no hay, la que toca por media
  const def = defCarta(skin)
  // Un entrenador sin media (no juega) lleva la de bronce, con ENT en vez de la posición
  const ent = !!p.es_entrenador
  const tipo = def ? def.id : ent && n == null ? 'bronce' : basePorMedia(n)
  const pos = ent ? 'ENT' : abrevPos(p.posicion)
  const num = n ?? (ent ? '📋' : '–')
  const nombre = (p.apodo || p.nombre || '?') as string
  // Foto sin fondo (se calcula una vez y se guarda); mientras tanto, la foto normal difuminada
  const [rec, setRec] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setRec(null)
    if (p.foto_url) recortar(p.foto_url).then((r) => { if (vivo) setRec(r) })
    return () => { vivo = false }
  }, [p.foto_url, mini])
  if (mini) {
    // Versión pequeña para listas: solo la forma, el color y la media
    return (
      <span className={'carta carta-mini carta-' + tipo + clases(tipo) + (p.foto_url ? ' con-foto' : '')} style={{ ...fondo(tipo), ...(ancho ? { width: ancho } : {}) }} aria-label={n != null ? 'Media ' + n : 'Sin media'}>
        <span className="carta-brillo" />
        {p.foto_url && <img className={'mini-foto' + (rec ? ' recorte' : '')} src={rec || p.foto_url} alt="" loading="lazy" />}
        <b className="carta-media">{num}</b>
        <span className="carta-pos">{pos || ''}</span>
      </span>
    )
  }
  return (
    <button type="button" className={'carta carta-' + tipo + clases(tipo)} onClick={onClick} style={{ ...fondo(tipo), ...(ancho ? { width: ancho } : {}) }} aria-label={`${nombre}${n != null ? ', media ' + n : ''}`}>
      <span className="carta-brillo" />
      <span className="carta-izq">
        <b className="carta-media">{num}</b>
        <span className="carta-pos">{pos || '—'}</span>
      </span>
      <span className="carta-foto">
        {p.foto_url ? (rec ? <img className="recorte" src={rec} alt="" /> : <img src={p.foto_url} alt="" loading="lazy" />) : (
          <svg className="carta-silueta" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="34" r="19" /><path d="M14 100c0-24 16-38 36-38s36 14 36 38z" /></svg>
        )}
      </span>
      <Distintivo r={racha} />
      <span className="carta-nombre"><span style={tamNombre(nombre)}>{nombre}</span></span>
      <span className="carta-pie">{(() => { const d = defCarta(tipo); return d ? (d.emoji ? d.emoji + ' ' : '') + d.nombre.toUpperCase() : 'SIN MEDIA' })()}</span>
    </button>
  )
}
