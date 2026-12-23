// Quiniela: 1 / X / 2 en cada partido de la jornada (script 36). Desde el script 51:
// 10 de 1ª + 4 de 2ª (id negativo) y el Granada como pleno al 15.
// Cada acierto da monedas; los partidos se cierran al empezar.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { aviso } from './dialogos'
import { miles } from './util'

const hora = (iso: string) => new Date(iso).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
// LaLiga fija los horarios unas semanas antes; hasta entonces football-data pone las 00:00 UTC
const sinHora = (p: any) => p.estado === 'SCHEDULED' && new Date(p.fecha).getUTCHours() === 0 && new Date(p.fecha).getUTCMinutes() === 0
const signo = (p: any) => p.goles_local == null ? null : p.goles_local > p.goles_visitante ? '1' : p.goles_local < p.goles_visitante ? '2' : 'X'

export default function QuinielaLiga({ yo, onMonedas }: { yo: string; onMonedas?: () => void }) {
  const [partidos, setPartidos] = useState<any[] | null>(null)
  const [jornada, setJornada] = useState<number | null>(null)
  const [mios, setMios] = useState<Record<number, any>>({})
  const [mios15, setMios15] = useState<Record<number, any>>({})
  const [falta, setFalta] = useState(false)

  const cargar = async () => {
    const r = await supabase.from('liga_partidos').select('*').order('fecha')
    if (r.error) { setFalta(true); return }
    const ps = r.data || []
    setPartidos(ps)
    // la tabla deja ver los de los demás en partidos ya empezados: me quedo solo con los míos
    const q = await supabase.from('quiniela').select('partido_id,pron,resultado').eq('jugador_id', yo)
    setMios(Object.fromEntries((q.data || []).map((x: any) => [x.partido_id, x])))
    const q15 = await supabase.from('quiniela15').select('partido_id,goles_local,goles_visitante,resultado').eq('jugador_id', yo)
    setMios15(Object.fromEntries((q15.data || []).map((x: any) => [x.partido_id, x])))
    if (jornada == null && ps.length) {
      // la jornada que toca: la del próximo partido por jugar (por fecha); si no, la última
      const sig = ps.find((p: any) => p.estado !== 'FINISHED' && p.estado !== 'POSTPONED' && p.estado !== 'CANCELLED')
      setJornada(sig ? sig.jornada : ps[ps.length - 1].jornada)
    }
  }
  useEffect(() => { cargar() }, [])

  if (falta) return <div className="card mut">No se ha podido cargar. Cierra la app y vuelve a abrirla; si sigue igual, díselo al admin.</div>
  if (!partidos) return <div className="card mut">Cargando…</div>
  if (!partidos.length) return <div className="card vacio"><span>🏟️</span>Todavía no hay partidos. Se cargan solos: vuelve dentro de un rato.</div>

  const jornadas = [...new Set(partidos.map((p) => p.jornada))].sort((a, b) => a - b)
  const j = jornada ?? jornadas[0]
  const lista = partidos.filter((p) => p.jornada === j)
  const lista1x2 = lista.filter((p) => !p.pleno15)
  const aciertos = lista1x2.filter((p) => mios[p.id]?.resultado === 'acierto').length
  const decididos = lista1x2.filter((p) => mios[p.id]?.resultado === 'acierto' || mios[p.id]?.resultado === 'fallo').length
  const puestos = lista1x2.filter((p) => mios[p.id]).length + lista.filter((p) => p.pleno15 && mios15[p.id]?.goles_local && mios15[p.id]?.goles_visitante).length
  // lo ganado en la jornada, igual que en el servidor (script 53): con 12 o más aciertos se cobra solo el premio
  const de15 = lista.some((p) => p.id < 0) // quiniela de 15 (las jornadas antiguas eran de 10)
  const acierto15 = lista.some((p) => p.pleno15 && mios15[p.id]?.resultado === 'acierto')
  const terminada = lista.length > 0 && lista.every((p) => p.estado === 'FINISHED' || p.estado === 'CANCELLED')
  const fallados = lista1x2.filter((p) => p.estado !== 'CANCELLED').length - aciertos
  const premio = !de15 || !terminada ? 0 : fallados === 0 ? (acierto15 ? 25000 : 2500) : fallados === 1 ? 1500 : fallados === 2 ? 1000 : 0
  const ganado = premio || aciertos * (de15 ? 15 : 20) + (acierto15 ? (de15 ? 300 : 60) : 0)
  const idx = jornadas.indexOf(j)
  // la jornada entera se cierra cuando empieza su primer partido
  // (igual que en el servidor: los partidos adelantados semanas antes no cuentan, se cierran solos)
  const fechas = lista.filter((p) => p.estado !== 'POSTPONED' && p.estado !== 'CANCELLED').map((p) => new Date(p.fecha).getTime()).sort((a, b) => a - b)
  const centro = fechas.length ? fechas[Math.ceil(fechas.length / 2) - 1] : 0
  const inicio = Math.min(...fechas.filter((f) => f >= centro - 4 * 86400000))
  const jornadaAbierta = Number.isFinite(inicio) && inicio > Date.now() // sin fechas (todo aplazado) no está abierta
  // cada partido se cierra al empezar él (quien llega tarde puede poner los que quedan, pero ya no hará pleno)
  // la jornada se abre cuando LaLiga fija sus horarios (entonces se elige el pleno al 15, que es el último partido)
  const conHorarios = lista.some((p) => p.pleno15)
  const abierto = (p: any) => conHorarios && new Date(p.fecha).getTime() > Date.now() && (p.estado === 'SCHEDULED' || p.estado === 'TIMED')
  const quedan = lista.filter(abierto).length

  // Pleno al 15: goles de cada equipo (0, 1, 2 o M)
  const poner15 = async (p: any, lado: 'goles_local' | 'goles_visitante', v: string) => {
    if (!abierto(p)) return
    const act = mios15[p.id] || {}
    const nuevo = { ...act, partido_id: p.id, [lado]: act[lado] === v ? undefined : v }
    setMios15((m) => ({ ...m, [p.id]: nuevo }))
    if (!nuevo.goles_local || !nuevo.goles_visitante) {
      if (act.goles_local && act.goles_visitante) await supabase.rpc('pronosticar15', { p_partido: p.id, p_local: null, p_visitante: null })
      return
    }
    const r = await supabase.rpc('pronosticar15', { p_partido: p.id, p_local: nuevo.goles_local, p_visitante: nuevo.goles_visitante })
    if (r.error) { aviso(r.error.message, 'error'); cargar() }
  }

  const poner = async (p: any, v: string) => {
    if (!abierto(p)) return
    const nuevo = mios[p.id]?.pron === v ? null : v
    setMios((m) => ({ ...m, [p.id]: nuevo ? { partido_id: p.id, pron: nuevo } : undefined }))
    const r = await supabase.rpc('pronosticar', { p_partido: p.id, p_pron: nuevo })
    if (r.error) { aviso(r.error.message, 'error'); cargar() } else onMonedas?.()
  }

  // agrupar por día
  const dias: [string, any[]][] = []
  // el pleno al 15 va siempre el último, en su propio bloque (como en la quiniela real)
  for (const p of lista.filter((x) => !x.pleno15)) {
    const d = new Date(p.fecha).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
    const g = dias.find((x) => x[0] === d)
    if (g) g[1].push(p); else dias.push([d, [p]])
  }
  // en cada día, primero los de 1ª y luego los de 2ª
  for (const d of dias) d[1].sort((a, b) => (a.id < 0 ? 1 : 0) - (b.id < 0 ? 1 : 0))
  const p15 = lista.find((x) => x.pleno15)
  if (p15) dias.push(['⭐ Pleno al 15 · ' + new Date(p15.fecha).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }), [p15]])
  const escudo = (src: string | null) => src
    ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
    : <span className="ql-sin-escudo" />
  const pct = !lista.length ? 0 : Math.round(decididos ? (100 * decididos) / Math.max(1, lista1x2.length) : (100 * puestos) / lista.length)

  return (
    <>
      <div className="card ql-cab">
        <button className="ql-flecha" aria-label="Jornada anterior" disabled={idx <= 0} onClick={() => setJornada(jornadas[idx - 1])}>‹</button>
        <div className="ql-cab-centro">
          <div className="ql-cab-eti">Quiniela · {!conHorarios && lista.some((p) => p.estado === 'SCHEDULED' || p.estado === 'TIMED') ? 'Próximamente' : jornadaAbierta ? 'Abierta' : quedan ? 'En juego' : 'Terminada'}</div>
          <b>Jornada {j}</b>
          <div className="ql-cab-dato">
            {decididos
              ? <><span className="ql-big">{aciertos}</span>/{decididos} aciertos · <span className="ql-gana">+{miles(ganado)} 🪙</span></>
              : <><span className="ql-big">{puestos}</span>/{lista.length} puestos</>}
          </div>
          <div className="ql-barra"><i style={{ width: pct + '%' }} className={decididos ? 'res' : ''} /></div>
          <div className="ql-cierre">{!conHorarios && quedan === 0 && lista.some((p) => p.estado === 'SCHEDULED' || p.estado === 'TIMED') ? 'Se abre cuando LaLiga fije los horarios' : jornadaAbierta ? `Para optar a los 14, complétala antes del ${hora(new Date(inicio).toISOString())}` : quedan ? `Aún puedes poner ${quedan} ${quedan === 1 ? 'partido' : 'partidos'} (ya sin opción a los 14)` : 'Ya no se puede cambiar'}</div>
        </div>
        <button className="ql-flecha" aria-label="Jornada siguiente" disabled={idx >= jornadas.length - 1} onClick={() => setJornada(jornadas[idx + 1])}>›</button>
      </div>

      {dias.map(([dia, ps]) => (
        <div key={dia}>
          <div className="ql-dia">{dia}</div>
          <div className="card ql-lista">
            {ps.map((p) => {
              const mio = mios[p.id]
              const res = signo(p)
              const ab = abierto(p)
              const vivo = p.estado === 'IN_PLAY' || p.estado === 'PAUSED'
              return (
                <div key={p.id} className={'ql-partido' + (p.pleno15 ? ' es15' : '') + (!p.pleno15 && mio?.resultado ? ' ' + mio.resultado : '')}>
                  <div className="ql-enfrentamiento">
                    <div className="ql-equipo">{escudo(p.escudo_local)}<span>{p.local_corto || p.local}</span></div>
                    <div className={'ql-centro' + (vivo ? ' vivo' : '')}>
                      {p.goles_local != null
                        ? <b>{p.goles_local} - {p.goles_visitante}</b>
                        : sinHora(p) ? <b className="ql-hora pend">Por fijar</b>
                        : <b className="ql-hora">{new Date(p.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</b>}
                      {p.id < 0 && !p.pleno15 && <em className="ql-2a">2ª</em>}
                      <small>{p.estado === 'FINISHED' ? 'Final' : vivo ? 'En juego' : p.estado === 'POSTPONED' ? 'Aplazado' : ''}</small>
                    </div>
                    <div className="ql-equipo der"><span>{p.visitante_corto || p.visitante}</span>{escudo(p.escudo_visitante)}</div>
                  </div>
                  {p.pleno15 ? (() => {
                    const m = mios15[p.id] || {}
                    const real = (g: number | null) => g == null ? null : g >= 3 ? 'M' : String(g)
                    const fila = (lado: 'goles_local' | 'goles_visitante', nombre: string, realG: string | null) => (
                      <div className="ql15-fila">
                        <span className="ql15-eq">{nombre}</span>
                        {(['0', '1', '2', 'M'] as const).map((v) => {
                          const elegido = m[lado] === v
                          const cls = 'ql-op ql15-op' + (elegido ? ' sel' : '') + (realG === v ? ' real' : '') + (realG && elegido ? (realG === v ? ' bien' : ' mal') : '')
                          return <button key={v} disabled={!ab} className={cls} onClick={() => poner15(p, lado, v)}><b>{v}</b></button>
                        })}
                      </div>
                    )
                    return (
                      <div className={'ql15' + (m.resultado ? ' ' + m.resultado : '')}>
                        <div className="ql15-tit">⭐ Pleno al 15 · acierta los goles de cada uno <span>+300 🪙</span></div>
                        {fila('goles_local', p.local_corto || p.local, real(p.goles_local))}
                        {fila('goles_visitante', p.visitante_corto || p.visitante, real(p.goles_visitante))}
                        <div className="ql15-nota">M = 3 goles o más</div>
                      </div>
                    )
                  })() : (
                  <div className="ql-opciones">
                    {(['1', 'X', '2'] as const).map((v) => {
                      const elegido = mio?.pron === v
                      const cls = 'ql-op' + (elegido ? ' sel' : '') + (res && res === v ? ' real' : '') + (res && elegido ? (res === v ? ' bien' : ' mal') : '')
                      return (
                        <button key={v} disabled={!ab} className={cls} onClick={() => poner(p, v)}>
                          <b>{v}</b><small>{v === '1' ? 'Local' : v === 'X' ? 'Empate' : 'Visitante'}</small>
                        </button>
                      )
                    })}
                  </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
      <div className="card ql-premios">
        <b>🏆 Premios</b>
        <div><span>Cada acierto</span><b>+15 🪙</b></div>
        <div><span>Pleno al 15</span><b>+300 🪙</b></div>
        <div><span>12 aciertos</span><b>1.000 🪙</b></div>
        <div><span>13 aciertos</span><b>1.500 🪙</b></div>
        <div><span>Los 14</span><b>2.500 🪙</b></div>
        <div><span>Los 14 y el pleno al 15</span><b>25.000 🪙</b></div>
        <p className="mut">De 12 aciertos en adelante cobras ese premio en total, sin sumar los aciertos sueltos. Cada partido se cierra al empezar.</p>
      </div>
    </>
  )
}
