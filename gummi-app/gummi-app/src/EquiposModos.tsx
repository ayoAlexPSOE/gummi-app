// Formas de hacer los equipos además del reparto automático:
//  - A mano: el admin coloca a cada jugador en un equipo, viendo en directo cómo van de igualados.
//  - Capitanes: los elige el admin o salen 2 al azar con media parecida, y eligen por turnos.
//    Cada ronda elige uno de cada equipo, y la empieza el que va "por detrás"
//    (su suma más lo que le falta, calculado con la media de los que quedan libres). Nadie elige más de 2 seguidas.
// Los dos terminan en un reparto (id → 'A' | 'B') que luego se revisa y se guarda como siempre.
// Capitanes también puede hacerse a distancia: cada capitán elige desde su móvil (DraftEnVivo,
// script 44): el turno espera lo que haga falta y se avisa al que le toca.
import { useEffect, useMemo, useState } from 'react'
import Avatar from './Avatar'
import { vibra } from './movil'
import { supabase } from './supabase'
import { aviso, confirmar } from './dialogos'

type Eq = 'A' | 'B'
type Equipo = { nombre: string; ui?: string }
type Props = {
  jugadores: any[]
  mediaDe: (id: string) => number
  equipos: [Equipo, Equipo]
  onListo: (b: Record<string, Eq>) => void
  onCancelar: () => void
}

const esPortero = (j: any) => j.posicion === 'portero'
const suma = (ids: string[], mediaDe: (id: string) => number) => ids.reduce((s, i) => s + mediaDe(i), 0)
const mediaIds = (ids: string[], mediaDe: (id: string) => number) => (ids.length ? Math.round(suma(ids, mediaDe) / ids.length) : 0)
const nombreCorto = (j: any) => j?.apodo || j?.nombre || '¿?'

// Barra que enseña qué equipo va más fuerte y por cuánto (diferencia de medias)
function Balanza({ a, b, mediaDe, equipos }: { a: string[]; b: string[]; mediaDe: (id: string) => number; equipos: [Equipo, Equipo] }) {
  const ma = mediaIds(a, mediaDe)
  const mb = mediaIds(b, mediaDe)
  const dif = a.length && b.length ? ma - mb : 0
  const pos = Math.max(-1, Math.min(1, dif / 8)) // ±8 de media = barra al tope
  const igualados = Math.abs(dif) <= 1
  return (
    <div className="balanza">
      <div className="balanza-eq" style={{ ['--eq' as any]: equipos[0].ui }}><b>{equipos[0].nombre}</b><span>{a.length ? ma : '–'}</span></div>
      <div className="balanza-barra">
        <i style={{ left: `${50 - pos * 50}%` }} className={igualados ? 'ok' : ''} />
        <small>{!a.length || !b.length ? 'Sin datos aún' : igualados ? '⚖️ Igualados' : `${dif > 0 ? equipos[0].nombre : equipos[1].nombre} +${Math.abs(dif)}`}</small>
      </div>
      <div className="balanza-eq der" style={{ ['--eq' as any]: equipos[1].ui }}><span>{b.length ? mb : '–'}</span><b>{equipos[1].nombre}</b></div>
    </div>
  )
}

function FilaJugador({ j, mediaDe, children, onClick, extra, oculta }: { oculta?: boolean; j: any; mediaDe: (id: string) => number; children?: any; onClick?: () => void; extra?: string }) {
  return (
    <div className={'em-fila' + (onClick ? ' toca' : '')} onClick={onClick}>
      <Avatar p={j} size={30} />
      <span className="em-nombre">{esPortero(j) && '🧤 '}{nombreCorto(j)}{extra && <small className="mut"> · {extra}</small>}</span>
      <b className="em-media">{oculta ? '–' : mediaDe(j.id)}</b>
      {children}
    </div>
  )
}

function ColumnaEquipo({ eq, ids, jug, equipo, mediaDe, onQuitar, capitan, turno, oculta = () => false }: {
  oculta?: (id: string) => boolean // externos: su media solo la ve el admin
  eq: Eq; ids: string[]; jug: Record<string, any>; equipo: Equipo; mediaDe: (id: string) => number
  onQuitar?: (id: string) => void; capitan?: string; turno?: boolean
}) {
  return (
    <div className={'card equipo em-col eq-' + eq + (turno ? ' turno' : '')} style={equipo.ui ? { ['--eq' as any]: equipo.ui } : undefined}>
      <div className="equipo-cab"><b>{equipo.nombre}</b><span className="mut">{ids.length} · {mediaIds(ids.filter((i) => !oculta(i)), mediaDe) || '–'}</span></div>
      {ids.map((id) => (
        <div key={id} className={'eq-jug' + (onQuitar ? ' movible' : '')} onClick={onQuitar ? () => onQuitar(id) : undefined}>
          <Avatar p={jug[id]} size={24} />
          <span className="eq-nombre">{id === capitan && '©️ '}{esPortero(jug[id]) && '🧤 '}{nombreCorto(jug[id])}</span>
          <span className="mut eq-dato">{oculta(id) ? '–' : mediaDe(id)}</span>
        </div>
      ))}
      {ids.length === 0 && <div className="mut">Nadie aún</div>}
    </div>
  )
}

function avisoPorteros(a: string[], b: string[], jug: Record<string, any>) {
  const pa = a.filter((i) => esPortero(jug[i])).length
  const pb = b.filter((i) => esPortero(jug[i])).length
  if (pa + pb >= 2 && (pa === 0 || pb === 0)) return '🧤 Los porteros están en el mismo equipo'
  return null
}

/* ---------------- A mano ---------------- */
export function EquiposAMano({ jugadores, mediaDe, equipos, onListo, onCancelar }: Props) {
  const [b, setB] = useState<Record<string, Eq>>({})
  const jug = useMemo(() => Object.fromEntries(jugadores.map((j) => [j.id, j])), [jugadores])
  const libres = jugadores.filter((j) => !b[j.id]).sort((x, y) => mediaDe(y.id) - mediaDe(x.id))
  const a = jugadores.filter((j) => b[j.id] === 'A').map((j) => j.id)
  const bb = jugadores.filter((j) => b[j.id] === 'B').map((j) => j.id)
  const poner = (id: string, eq: Eq | null) => {
    vibra(8)
    setB((x) => { const n = { ...x }; if (eq) n[id] = eq; else delete n[id]; return n })
  }
  const porteros = avisoPorteros(a, bb, jug)
  return (
    <div className="em">
      <h2>✋ Equipos a mano</h2>
      <p className="mut">Pon a cada uno en su equipo. Toca a alguien de un equipo para devolverlo a la lista.</p>
      <Balanza a={a} b={bb} mediaDe={mediaDe} equipos={equipos} />
      {porteros && <div className="aviso">{porteros}</div>}
      {libres.length > 0 && (
        <div className="card em-libres">
          <div className="mut">Sin equipo ({libres.length})</div>
          {libres.map((j) => (
            <FilaJugador key={j.id} j={j} mediaDe={mediaDe}>
              <button className="mini em-a" style={equipos[0].ui ? { ['--eq' as any]: equipos[0].ui } : undefined} onClick={() => poner(j.id, 'A')}>{equipos[0].nombre}</button>
              <button className="mini em-b" style={equipos[1].ui ? { ['--eq' as any]: equipos[1].ui } : undefined} onClick={() => poner(j.id, 'B')}>{equipos[1].nombre}</button>
            </FilaJugador>
          ))}
        </div>
      )}
      <div className="equipos-grid">
        <ColumnaEquipo eq="A" ids={a} jug={jug} equipo={equipos[0]} mediaDe={mediaDe} onQuitar={(id) => poner(id, null)} />
        <ColumnaEquipo eq="B" ids={bb} jug={jug} equipo={equipos[1]} mediaDe={mediaDe} onQuitar={(id) => poner(id, null)} />
      </div>
      <div className="grid2 mt8">
        <button className="sec" onClick={onCancelar}>Cancelar</button>
        <button disabled={libres.length > 0} onClick={() => onListo(b)}>{libres.length ? `Faltan ${libres.length}` : 'Listo'}</button>
      </div>
    </div>
  )
}

/* ---------------- Capitanes ---------------- */
// ¿A quién le toca? Si un equipo lleva menos jugadores, a él. Si van iguales, empieza ronda el que va por detrás
// contando lo que le falta por elegir (lo mismo que calcula Supabase en el draft a distancia, script 71).
export function calcTurno(n: number, a: string[], b: string[], libres: string[], empieza: Eq | null, ultimo: Eq | null, mediaDe: (id: string) => number): Eq | null {
  const tope = Math.ceil(n / 2)
  if (!empieza || !libres.length) return null
  if (a.length >= tope) return 'B'
  if (b.length >= tope) return 'A'
  if (!ultimo) return empieza
  if (a.length !== b.length) return a.length < b.length ? 'A' : 'B'
  const mediaLibres = suma(libres, mediaDe) / libres.length
  const proyA = suma(a, mediaDe) + (tope - a.length) * mediaLibres
  const proyB = suma(b, mediaDe) + (tope - b.length) * mediaLibres
  if (Math.abs(proyA - proyB) > 0.5) return proyA < proyB ? 'A' : 'B'
  return ultimo === 'A' ? 'B' : 'A'
}

// Pareja de capitanes al azar entre los que tienen media parecida (diferencia ≤ 3;
// si no hay ninguna pareja así, entre las más parecidas). No salen porteros si hay otros.
// Un externo nunca es capitán: tienen que tener cuenta (PartidoDetalle no deja entrar aquí con menos de 2).
export const puedeSerCapitan = (j: any) => !!j.user_id && !j.es_externo
function sortearCapitanes(jugadores: any[], mediaDe: (id: string) => number, evitar?: [string, string]): [string, string] {
  const base = jugadores.filter(puedeSerCapitan)
  const pool = base.filter((j) => !esPortero(j)).length >= 2 ? base.filter((j) => !esPortero(j)) : base
  const parejas: { p: [string, string]; d: number }[] = []
  for (let i = 0; i < pool.length; i++)
    for (let k = i + 1; k < pool.length; k++)
      parejas.push({ p: [pool[i].id, pool[k].id], d: Math.abs(mediaDe(pool[i].id) - mediaDe(pool[k].id)) })
  if (!parejas.length) return evitar ?? [jugadores[0].id, jugadores[1].id] // no debería pasar: ya se comprueba antes de entrar
  const minD = Math.min(...parejas.map((x) => x.d))
  let buenas = parejas.filter((x) => x.d <= Math.max(3, minD))
  if (evitar && buenas.length > 1) buenas = buenas.filter((x) => !(x.p.includes(evitar[0]) && x.p.includes(evitar[1])))
  const el = buenas[Math.floor(Math.random() * buenas.length)].p
  return Math.random() < 0.5 ? el : [el[1], el[0]]
}

export function EquiposCapitanes({ jugadores, mediaDe, equipos, onListo, onCancelar, onRemoto }: Props & { onRemoto?: (caps: [string, string], empieza: Eq) => Promise<void> }) {
  const jug = useMemo(() => Object.fromEntries(jugadores.map((j) => [j.id, j])), [jugadores])
  const n = jugadores.length
  const tope = Math.ceil(n / 2)
  const [caps, setCaps] = useState<[string, string]>(() => sortearCapitanes(jugadores, mediaDe))
  const [empieza, setEmpieza] = useState<Eq | null>(null) // null = aún no se ha lanzado la moneda
  const [lanzando, setLanzando] = useState(false)
  const [elecciones, setElecciones] = useState<{ id: string; eq: Eq }[]>([])
  const [enMiMovil, setEnMiMovil] = useState(false) // elegir aquí en vez de cada uno en su móvil
  const [enviando, setEnviando] = useState(false)

  const a = [caps[0], ...elecciones.filter((x) => x.eq === 'A').map((x) => x.id)]
  const b = [caps[1], ...elecciones.filter((x) => x.eq === 'B').map((x) => x.id)]
  const libres = jugadores.filter((j) => !a.includes(j.id) && !b.includes(j.id)).sort((x, y) => mediaDe(y.id) - mediaDe(x.id))

  const turno = calcTurno(n, a, b, libres.map((j) => j.id), empieza, elecciones.length ? elecciones[elecciones.length - 1].eq : null, mediaDe)
  // Si solo queda sitio en un equipo, el resto va solo allí
  const soloUno = turno && (a.length >= tope || b.length >= tope)

  // Elegir un capitán a dedo; si ya era el otro, se cambian
  const candidatos = jugadores.filter(puedeSerCapitan).sort((x, y) => nombreCorto(x).localeCompare(nombreCorto(y), 'es'))
  const ponerCapitan = (i: 0 | 1, id: string) => {
    vibra(10)
    setCaps(([x, y]) => (i === 0 ? [id, id === y ? x : y] : [id === x ? y : x, id]))
  }

  const elegir = (id: string) => {
    if (!turno) return
    vibra(15)
    setElecciones((x) => [...x, { id, eq: turno }])
  }
  const completarResto = () => {
    if (!turno) return
    setElecciones((x) => [...x, ...libres.map((j) => ({ id: j.id, eq: turno }))])
  }
  const lanzar = () => {
    setLanzando(true)
    vibra(30)
    setTimeout(() => { setEmpieza(Math.random() < 0.5 ? 'A' : 'B'); setLanzando(false); vibra(20) }, 1100)
  }
  const terminar = () => {
    const res: Record<string, Eq> = {}
    for (const id of a) res[id] = 'A'
    for (const id of b) res[id] = 'B'
    onListo(res)
  }
  const capDe = (eq: Eq) => jug[eq === 'A' ? caps[0] : caps[1]]
  const porteros = avisoPorteros(a, b, jug)

  return (
    <div className="em">
      <h2>👑 Capitanes</h2>
      {empieza && !enMiMovil && onRemoto ? (
        <>
          <div className="aviso">🪙 Empieza eligiendo <b>{nombreCorto(capDe(empieza))}</b> ({equipos[empieza === 'A' ? 0 : 1].nombre.toLowerCase()})</div>
          <p className="mut">Cada capitán elige desde su móvil cuando le toque: le llega un aviso y su turno espera lo que haga falta. Lo elegido solo lo ven los dos capitanes hasta que estén los equipos. Si 24 horas antes del partido no han terminado, la app completa los equipos sola (si lo lanzas con menos de 30 horas de margen, 3 horas antes).</p>
          <button style={{ width: '100%' }} disabled={enviando} onClick={async () => { setEnviando(true); await onRemoto(caps, empieza); setEnviando(false) }}>
            {enviando ? 'Empezando…' : '📱 Empezar el draft (cada uno en su móvil)'}
          </button>
          <div className="grid2 mt8">
            <button className="sec" onClick={() => { vibra(10); setEnMiMovil(true) }}>🤝 Elegir aquí, en mi móvil</button>
            <button className="sec" onClick={onCancelar}>Cancelar</button>
          </div>
        </>
      ) : !empieza ? (
        <>
          <p className="mut">Elige tú a los dos capitanes o sácalos al azar. Luego eligen por turnos: en cada ronda elige uno de cada equipo, y empieza el que va por detrás en media.</p>
          <div className="em-caps">
            {(['A', 'B'] as Eq[]).map((eq, i) => (
              <div key={eq} className="card em-cap" style={equipos[i].ui ? { ['--eq' as any]: equipos[i].ui } : undefined}>
                <div className="mut">Capitán {equipos[i].nombre.toLowerCase()}</div>
                <Avatar p={capDe(eq)} size={56} />
                <b>{nombreCorto(capDe(eq))}</b>
                <span className="em-media grande">{mediaDe(caps[i])}</span>
                {/* el desplegable va invisible encima del botón: se ve "Cambiar" y se abre la lista del móvil */}
                <span className="em-elige">Cambiar ▾
                  <select value={caps[i]} disabled={lanzando} onChange={(e) => ponerCapitan(i as 0 | 1, e.target.value)} aria-label={`Elegir capitán de ${equipos[i].nombre.toLowerCase()}`}>
                    {candidatos.map((j) => <option key={j.id} value={j.id}>{esPortero(j) ? '🧤 ' : ''}{nombreCorto(j)} · {mediaDe(j.id)}</option>)}
                  </select>
                </span>
              </div>
            ))}
          </div>
          <div className={'em-moneda' + (lanzando ? ' gira' : '')} aria-hidden="true">🪙</div>
          <div className="grid2">
            <button className="sec" disabled={lanzando} onClick={() => { vibra(10); setCaps(sortearCapitanes(jugadores, mediaDe, caps)) }}>🎲 Al azar</button>
            <button disabled={lanzando} onClick={lanzar}>{lanzando ? 'Lanzando…' : '🪙 ¿Quién empieza?'}</button>
          </div>
          <button className="sec mt8" style={{ width: '100%' }} onClick={onCancelar}>Cancelar</button>
        </>
      ) : (
        <>
          {elecciones.length === 0 && <div className="aviso">🪙 Empieza eligiendo <b>{nombreCorto(capDe(empieza))}</b> ({equipos[empieza === 'A' ? 0 : 1].nombre.toLowerCase()})</div>}
          <Balanza a={a} b={b} mediaDe={mediaDe} equipos={equipos} />
          {turno ? (
            <div className="em-turno" style={equipos[turno === 'A' ? 0 : 1].ui ? { ['--eq' as any]: equipos[turno === 'A' ? 0 : 1].ui } : undefined}>
              <Avatar p={capDe(turno)} size={34} />
              <span><b>Elige {nombreCorto(capDe(turno))}</b><small className="mut"> · {equipos[turno === 'A' ? 0 : 1].nombre}{soloUno ? ' (solo queda sitio aquí)' : ''}</small></span>
            </div>
          ) : (
            <div className="aviso">✅ Equipos hechos. Revísalos y dale a Listo.</div>
          )}
          {porteros && !turno && <div className="aviso">{porteros}</div>}
          {libres.length > 0 && (
            <div className="card em-libres">
              <div className="mut">Por elegir ({libres.length})</div>
              {libres.map((j) => <FilaJugador key={j.id} j={j} mediaDe={mediaDe} extra={j.posicion || undefined} onClick={() => elegir(j.id)} />)}
              {soloUno && libres.length > 1 && <button className="sec mt8" style={{ width: '100%' }} onClick={completarResto}>Pasar a todos los que quedan</button>}
            </div>
          )}
          <div className="equipos-grid">
            <ColumnaEquipo eq="A" ids={a} jug={jug} equipo={equipos[0]} mediaDe={mediaDe} capitan={caps[0]} turno={turno === 'A'} />
            <ColumnaEquipo eq="B" ids={b} jug={jug} equipo={equipos[1]} mediaDe={mediaDe} capitan={caps[1]} turno={turno === 'B'} />
          </div>
          <div className="grid3 mt8">
            <button className="sec" onClick={onCancelar}>Cancelar</button>
            <button className="sec" disabled={!elecciones.length} onClick={() => { vibra(10); setElecciones((x) => x.slice(0, -1)) }}>↩️ Deshacer</button>
            <button disabled={libres.length > 0} onClick={terminar}>Listo</button>
          </div>
        </>
      )}
    </div>
  )
}

/* ---------------- Draft a distancia (cada capitán en su móvil) ---------------- */
// Es secreto: lo elegido solo lo ven los dos capitanes hasta que están los equipos (script 70). Los demás ven a quién
// le toca y cuántos van. El admin tampoco lo ve de entrada, pero puede destaparlo para elegir por un capitán.
// Se refresca solo cada pocos segundos mientras esté abierto.
export function DraftEnVivo({ partido, yo, admin, perfiles, mediaDe: mediaPub, equipos, onCambio }: {
  partido: number; yo: any; admin: boolean; perfiles: any[]; mediaDe: (id: string) => number
  equipos: [Equipo, Equipo]; onCambio: () => void
}) {
  const [d, setD] = useState<any>(null)
  const [el, setEl] = useState<any[]>([])
  const [destapado, setDestapado] = useState(false) // solo admin que no es capitán
  const [van, setVan] = useState<number | null>(null) // cuántos van elegidos (script 70)
  const [turnoSrv, setTurnoSrv] = useState<Eq | null | undefined>(undefined) // lo dice Supabase (script 66)
  // Medias de los que juegan, con los externos. Supabase solo se las da a los dos capitanes y mientras dura el draft (script 69)
  const [medCap, setMedCap] = useState<Record<string, number> | null>(null)
  const [busy, setBusy] = useState(false)
  const jug = useMemo(() => Object.fromEntries(perfiles.map((j) => [j.id, j])), [perfiles])

  const cargar = async () => {
    const [r1, r2, r3, r4] = await Promise.all([
      supabase.from('drafts').select('*').eq('partido_id', partido).maybeSingle(),
      supabase.from('draft_elecciones').select('*').eq('partido_id', partido).order('orden'),
      supabase.rpc('draft_turno', { p_partido: partido }),
      supabase.rpc('draft_elegidos', { p_partido: partido }),
    ])
    if (r1.error) return
    if (r1.data?.estado !== 'en_curso') { onCambio(); return } // terminado o cancelado: que se recargue el partido
    setD(r1.data)
    setEl(r2.data || [])
    setVan(r4.error ? null : Number(r4.data))
    setTurnoSrv(r3.error ? undefined : ((r3.data as Eq | null) ?? null))
  }
  useEffect(() => {
    cargar()
    const t = setInterval(() => { if (document.visibilityState === 'visible') cargar() }, 6000)
    return () => clearInterval(t)
  }, [partido])

  const soyCapitan = !!d && (d.capitan_a === yo.id || d.capitan_b === yo.id)
  useEffect(() => {
    setMedCap(null)
    if (!soyCapitan || admin) return
    let vale = true
    supabase.rpc('draft_medias', { p_partido: partido }).then((r) => {
      if (vale && !r.error && r.data?.length) setMedCap(Object.fromEntries((r.data as any[]).map((x) => [x.jugador_id, x.media])))
    })
    return () => { vale = false }
  }, [soyCapitan, admin, partido, d?.created_at])

  if (!d) return null
  const mediaDe = (id: string) => medCap?.[id] ?? mediaPub(id)
  const oculta = (id: string) => !admin && !medCap && !!jug[id]?.es_externo
  const visibles = (ids: string[]) => ids.filter((i) => !oculta(i))
  const a = [d.capitan_a, ...el.filter((x) => x.equipo === 'A').map((x) => x.jugador_id)]
  const b = [d.capitan_b, ...el.filter((x) => x.equipo === 'B').map((x) => x.jugador_id)]
  const libres = (d.jugadores as string[]).filter((id) => !a.includes(id) && !b.includes(id)).sort((x, y) => Number(oculta(x)) - Number(oculta(y)) || mediaDe(y) - mediaDe(x))
  // El turno lo dice Supabase, que tiene las medias de todos; si el script 66 no está, se calcula aquí
  const turno = turnoSrv !== undefined ? turnoSrv : calcTurno(d.jugadores.length, a, b, libres, d.empieza, el.length ? el[el.length - 1].equipo : null, mediaDe)
  const puedoVer = soyCapitan || (admin && destapado)
  const capTurno = turno ? jug[turno === 'A' ? d.capitan_a : d.capitan_b] : null
  const meToca = !!capTurno && capTurno.id === yo.id
  const puedoElegir = meToca || admin
  const ultima = [...el].reverse().find((x) => !x.automatico)
  const puedoDeshacer = !!ultima && (admin || ultima.elegido_por === yo.id)
  const eqTurno = turno ? equipos[turno === 'A' ? 0 : 1] : null

  const elegir = async (id: string) => {
    if (!puedoElegir || busy) return
    if (!meToca && !(await confirmar(`¿Elegir a ${nombreCorto(jug[id])} por ${nombreCorto(capTurno)}?`))) return
    setBusy(true)
    vibra(15)
    const r = await supabase.rpc('draft_elegir', { p_partido: partido, p_jugador: id })
    setBusy(false)
    if (r.error) { aviso(r.error.message, 'error'); return cargar() }
    if (r.data === 'terminado') { vibra(30); aviso('✅ ¡Equipos hechos!'); return onCambio() }
    cargar()
  }
  const deshacer = async () => {
    setBusy(true)
    const r = await supabase.rpc('draft_deshacer', { p_partido: partido })
    setBusy(false)
    if (r.error) aviso(r.error.message, 'error')
    cargar()
  }
  const cancelar = async () => {
    if (!(await confirmar('¿Cancelar el draft? Se pierde lo elegido hasta ahora.'))) return
    const r = await supabase.rpc('draft_cancelar', { p_partido: partido })
    if (r.error) return aviso(r.error.message, 'error')
    onCambio()
  }

  const destapar = async () => {
    if (await confirmar('Vas a ver a quién ha elegido cada capitán. Los demás seguirán sin verlo.', { si: 'Ver el draft', no: 'Mejor no' })) setDestapado(true)
  }
  const porElegir = d.jugadores.length - 2

  return (
    <div className="em draft">
      <h2>👑 Draft de capitanes</h2>
      <div className="em-caps peq">
        {(['A', 'B'] as Eq[]).map((eq, i) => {
          const c = jug[eq === 'A' ? d.capitan_a : d.capitan_b]
          return (
            <div key={eq} className="card em-cap" style={equipos[i].ui ? { ['--eq' as any]: equipos[i].ui } : undefined}>
              <Avatar p={c} size={40} />
              <b>{nombreCorto(c)}</b>
              <span className="mut">Capitán {equipos[i].nombre.toLowerCase()}</span>
            </div>
          )
        })}
      </div>
      {puedoVer && <Balanza a={visibles(a)} b={visibles(b)} mediaDe={mediaDe} equipos={equipos} />}
      {puedoVer && [...a, ...b].some(oculta) && <p className="mut fs12" style={{ textAlign: 'center' }}>Sin contar a los externos: su media es privada. Los turnos sí la tienen en cuenta.</p>}
      {medCap && [...a, ...b, ...libres].some((i) => jug[i]?.es_externo) && <p className="mut fs12" style={{ textAlign: 'center' }}>👑 La media de los externos solo la veis los capitanes, y solo durante el draft.</p>}
      {capTurno && (
        <div className={'em-turno' + (meToca ? ' mio' : '')} style={eqTurno?.ui ? { ['--eq' as any]: eqTurno.ui } : undefined}>
          <Avatar p={capTurno} size={34} />
          <span>
            <b>{meToca ? '¡Te toca elegir!' : `Le toca a ${nombreCorto(capTurno)}`}</b>
            <small className="mut"> · {eqTurno?.nombre}{!meToca && admin && puedoVer ? ' (puedes elegir por él)' : ''}</small>
          </span>
        </div>
      )}
      {!puedoVer && (
        <div className="card em-secreto">
          <span aria-hidden="true">🤫</span>
          <b>Los capitanes están eligiendo en secreto</b>
          {van != null && <>
            <div className="em-avance" role="progressbar" aria-valuemin={0} aria-valuemax={porElegir} aria-valuenow={van} aria-label="Jugadores elegidos"><i style={{ width: `${porElegir ? (van / porElegir) * 100 : 0}%` }} /></div>
            <span className="mut">{van === 1 ? 'Va 1 elegido' : `Van ${van} elegidos`} de {porElegir}</span>
          </>}
          <span className="mut">Los equipos se verán cuando hayan acabado.</span>
        </div>
      )}
      {puedoVer && libres.length > 0 && (
        <div className="card em-libres">
          <div className="mut">Por elegir ({libres.length}){puedoElegir ? ' · toca para elegir' : ''}</div>
          {libres.map((id) => (
            <FilaJugador key={id} oculta={oculta(id)} j={jug[id] || { id, nombre: '¿?' }} mediaDe={mediaDe} extra={jug[id]?.posicion || undefined}
              onClick={puedoElegir && !busy ? () => elegir(id) : undefined} />
          ))}
        </div>
      )}
      {puedoVer && <div className="equipos-grid">
        <ColumnaEquipo eq="A" ids={a} jug={jug} equipo={equipos[0]} mediaDe={mediaDe} oculta={oculta} capitan={d.capitan_a} turno={turno === 'A'} />
        <ColumnaEquipo eq="B" ids={b} jug={jug} equipo={equipos[1]} mediaDe={mediaDe} oculta={oculta} capitan={d.capitan_b} turno={turno === 'B'} />
      </div>}
      {(puedoDeshacer || admin) && (
        <div className="grid2 mt8">
          {admin && !puedoVer ? <button className="sec" onClick={destapar}>👁 Ver el draft</button> : puedoDeshacer ? <button className="sec" disabled={busy} onClick={deshacer}>↩️ Deshacer última</button> : <span />}
          {admin && <button className="sec" onClick={cancelar}>Cancelar draft</button>}
        </div>
      )}
    </div>
  )
}
