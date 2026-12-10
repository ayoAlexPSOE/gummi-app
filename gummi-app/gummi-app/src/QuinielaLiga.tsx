// Quiniela de 1ª División: 1 / X / 2 en cada partido de la jornada (script 36).
// Cada acierto da monedas; los partidos se cierran al empezar.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { aviso } from './dialogos'

const hora = (iso: string) => new Date(iso).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const signo = (p: any) => p.goles_local == null ? null : p.goles_local > p.goles_visitante ? '1' : p.goles_local < p.goles_visitante ? '2' : 'X'

export default function QuinielaLiga({ yo, onMonedas }: { yo: string; onMonedas?: () => void }) {
  const [partidos, setPartidos] = useState<any[] | null>(null)
  const [jornada, setJornada] = useState<number | null>(null)
  const [mios, setMios] = useState<Record<number, any>>({})
  const [falta, setFalta] = useState(false)

  const cargar = async () => {
    const r = await supabase.from('liga_partidos').select('*').order('fecha')
    if (r.error) { setFalta(true); return }
    const ps = r.data || []
    setPartidos(ps)
    // la tabla deja ver los de los demás en partidos ya empezados: me quedo solo con los míos
    const q = await supabase.from('quiniela').select('partido_id,pron,resultado').eq('jugador_id', yo)
    setMios(Object.fromEntries((q.data || []).map((x: any) => [x.partido_id, x])))
    if (jornada == null && ps.length) {
      // la jornada que toca: la primera con algún partido por jugar; si no, la última
      const sig = ps.find((p: any) => p.estado !== 'FINISHED')
      setJornada(sig ? sig.jornada : ps[ps.length - 1].jornada)
    }
  }
  useEffect(() => { cargar() }, [])

  if (falta) return <div className="card mut">Falta ejecutar el script 36 en Supabase.</div>
  if (!partidos) return <div className="card mut">Cargando…</div>
  if (!partidos.length) return <div className="card vacio"><span>🏟️</span>Todavía no hay partidos de La Liga cargados. Se traen solos cada hora.</div>

  const jornadas = [...new Set(partidos.map((p) => p.jornada))].sort((a, b) => a - b)
  const j = jornada ?? jornadas[0]
  const lista = partidos.filter((p) => p.jornada === j)
  const aciertos = lista.filter((p) => mios[p.id]?.resultado === 'acierto').length
  const decididos = lista.filter((p) => mios[p.id]?.resultado === 'acierto' || mios[p.id]?.resultado === 'fallo').length
  const puestos = lista.filter((p) => mios[p.id]).length
  const idx = jornadas.indexOf(j)
  // la jornada entera se cierra cuando empieza su primer partido
  const inicio = Math.min(...lista.filter((p) => p.estado !== 'POSTPONED' && p.estado !== 'CANCELLED').map((p) => new Date(p.fecha).getTime()))
  const jornadaAbierta = inicio > Date.now()
  const abierto = (p: any) => jornadaAbierta && (p.estado === 'SCHEDULED' || p.estado === 'TIMED')

  const poner = async (p: any, v: string) => {
    if (!abierto(p)) return
    const nuevo = mios[p.id]?.pron === v ? null : v
    setMios((m) => ({ ...m, [p.id]: nuevo ? { partido_id: p.id, pron: nuevo } : undefined }))
    const r = await supabase.rpc('pronosticar', { p_partido: p.id, p_pron: nuevo })
    if (r.error) { aviso(r.error.message, 'error'); cargar() } else onMonedas?.()
  }

  return (
    <>
      <div className="card ql-cab">
        <button className="sec mini" disabled={idx <= 0} onClick={() => setJornada(jornadas[idx - 1])}>‹</button>
        <div>
          <b>Jornada {j}</b>
          <div className="mut">{decididos ? `${aciertos} de ${decididos} acertados · +${aciertos * 20} 🪙` : `${puestos} de ${lista.length} puestos`}</div>
        </div>
        <button className="sec mini" disabled={idx >= jornadas.length - 1} onClick={() => setJornada(jornadas[idx + 1])}>›</button>
      </div>
      <div className="mut ql-reglas">{jornadaAbierta ? `Se cierra el ${hora(new Date(inicio).toISOString())}, al empezar el primer partido` : 'Jornada cerrada'} · Cada acierto +20 🪙 · Pleno +300 🪙</div>
      <div className="card ql-lista">
        {lista.map((p) => {
          const mio = mios[p.id]
          const res = signo(p)
          const ab = abierto(p)
          return (
            <div key={p.id} className={'ql-fila' + (mio?.resultado ? ' ' + mio.resultado : '')}>
              <div className="ql-equipos">
                <div className="ql-eq">{p.escudo_local && <img src={p.escudo_local} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden" }} />}<span>{p.local_corto || p.local}</span>{p.goles_local != null && <b>{p.goles_local}</b>}</div>
                <div className="ql-eq">{p.escudo_visitante && <img src={p.escudo_visitante} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden" }} />}<span>{p.visitante_corto || p.visitante}</span>{p.goles_visitante != null && <b>{p.goles_visitante}</b>}</div>
                <div className="mut ql-hora">{p.estado === 'FINISHED' ? 'Final' : p.estado === 'IN_PLAY' || p.estado === 'PAUSED' ? '🔴 En juego' : p.estado === 'POSTPONED' ? 'Aplazado' : hora(p.fecha)}</div>
              </div>
              <div className="ql-botones">
                {['1', 'X', '2'].map((v) => (
                  <button key={v} disabled={!ab}
                    className={'ql-b' + (mio?.pron === v ? ' sel' : '') + (res === v ? ' bueno' : '')}
                    onClick={() => poner(p, v)}>{v}</button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
