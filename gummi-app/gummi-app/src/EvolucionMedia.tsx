// Gráfica de la evolución de la media del jugador (perfil).
// Lee historial_media() (script 34). Si el script no está o hay menos de 2 puntos, no se muestra.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

type Punto = { partido_id: number | null; fecha: string | null; media: number; cambio: number }

const W = 320, H = 150, PI = 30, PD = 14, PA = 14, PB = 24 // márgenes: izq, der, arriba, abajo

const fecha = (f: string | null) => (f ? new Date(f).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' }) : 'Inicio')
const signo = (n: number) => (n > 0 ? '+' : '') + n.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export default function EvolucionMedia({ jugador }: { jugador?: string }) {
  const [pts, setPts] = useState<Punto[] | null>(null)
  const [sel, setSel] = useState<number | null>(null)

  useEffect(() => {
    supabase.rpc('historial_media', jugador ? { p_jugador: jugador } : {}).then(({ data, error }) => {
      setPts(error ? [] : ((data as any[]) || []).map((p) => ({ ...p, media: Number(p.media), cambio: Number(p.cambio) })))
    })
  }, [jugador])

  if (!pts || pts.length < 2) return null

  const vals = pts.map((p) => p.media)
  let lo = Math.floor(Math.min(...vals) - 2), hi = Math.ceil(Math.max(...vals) + 2)
  if (hi - lo < 6) { const m = (hi + lo) / 2; lo = Math.floor(m - 3); hi = Math.ceil(m + 3) }
  const x = (i: number) => PI + (i * (W - PI - PD)) / (pts.length - 1)
  const y = (v: number) => PA + ((hi - v) * (H - PA - PB)) / (hi - lo)
  const linea = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.media).toFixed(1)}`).join(' ')
  const area = `${linea} L${x(pts.length - 1).toFixed(1)},${H - PB} L${x(0).toFixed(1)},${H - PB} Z`
  const marcas = [lo, Math.round((lo + hi) / 2), hi]
  // etiquetas del eje x: primera, última y alguna intermedia sin pisarse
  const cada = Math.max(1, Math.ceil(pts.length / 5))
  const ultimo = pts[pts.length - 1]
  const total = Math.round((ultimo.media - pts[0].media) * 10) / 10
  const i = sel ?? pts.length - 1
  const p = pts[i]

  return (
    <div className="card evo">
      <div className="evo-cab">
        <div>
          <div className="mut">Desde el inicio</div>
          <b className={total >= 0 ? 'evo-sube' : 'evo-baja'}>{signo(total)}</b>
        </div>
        <div className="evo-sel">
          <div className="mut">{i === 0 ? 'Media de partida' : `Partido ${fecha(p.fecha)}`}</div>
          <b>{Math.round(p.media)}</b>
          {i > 0 && <span className={p.cambio >= 0 ? 'evo-sube' : 'evo-baja'}> {signo(p.cambio)}</span>}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="evo-svg" role="img" aria-label={`Evolución de la media: de ${Math.round(pts[0].media)} a ${Math.round(ultimo.media)}`}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={PI} x2={W - PD} y1={y(m)} y2={y(m)} className="evo-rejilla" />
            <text x={PI - 6} y={y(m) + 3.5} textAnchor="end" className="evo-eje">{m}</text>
          </g>
        ))}
        <path d={area} className="evo-area" />
        <path d={linea} className="evo-linea" />
        {pts.map((q, k) => (
          k === 0 || k === pts.length - 1 || (k % cada === 0 && pts.length - 1 - k >= cada) ? (
            <text key={'t' + k} x={x(k)} y={H - 6} textAnchor={k === 0 ? 'start' : k === pts.length - 1 ? 'end' : 'middle'} className="evo-eje">{fecha(q.fecha)}</text>
          ) : null
        ))}
        {sel !== null && <line x1={x(i)} x2={x(i)} y1={PA} y2={H - PB} className="evo-guia" />}
        {pts.map((q, k) => (
          <g key={k} onClick={() => setSel(k === sel ? null : k)} className="clic">
            <rect x={x(k) - 14} y={PA - 6} width={28} height={H - PA - PB + 12} fill="transparent" />
            <circle cx={x(k)} cy={y(q.media)} r={k === i ? 5 : 3.5} className={k === i ? 'evo-punto on' : 'evo-punto'} />
          </g>
        ))}
      </svg>
      <div className="mut evo-pie">Toca un punto para ver ese partido. La carta enseña la media redondeada.</div>
    </div>
  )
}
