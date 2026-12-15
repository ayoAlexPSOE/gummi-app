// Formas de hacer los equipos además del reparto automático:
//  - A mano: el admin coloca a cada jugador en un equipo, viendo en directo cómo van de igualados.
//  - Capitanes: salen 2 capitanes al azar con media parecida y eligen por turnos.
//    Para que acaben igualados, elige siempre el equipo que va "por detrás"
//    (su suma más lo que le falta, calculado con la media de los que quedan libres).
// Los dos terminan en un reparto (id → 'A' | 'B') que luego se revisa y se guarda como siempre.
import { useMemo, useState } from 'react'
import Avatar from './Avatar'
import { vibra } from './movil'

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
const nombreCorto = (j: any) => j?.nombre || '¿?'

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

function FilaJugador({ j, mediaDe, children, onClick, extra }: { j: any; mediaDe: (id: string) => number; children?: any; onClick?: () => void; extra?: string }) {
  return (
    <div className={'em-fila' + (onClick ? ' toca' : '')} onClick={onClick}>
      <Avatar p={j} size={30} />
      <span className="em-nombre">{esPortero(j) && '🧤 '}{nombreCorto(j)}{extra && <small className="mut"> · {extra}</small>}</span>
      <b className="em-media">{mediaDe(j.id)}</b>
      {children}
    </div>
  )
}

function ColumnaEquipo({ eq, ids, jug, equipo, mediaDe, onQuitar, capitan, turno }: {
  eq: Eq; ids: string[]; jug: Record<string, any>; equipo: Equipo; mediaDe: (id: string) => number
  onQuitar?: (id: string) => void; capitan?: string; turno?: boolean
}) {
  return (
    <div className={'card equipo em-col eq-' + eq + (turno ? ' turno' : '')} style={equipo.ui ? { ['--eq' as any]: equipo.ui } : undefined}>
      <div className="equipo-cab"><b>{equipo.nombre}</b><span className="mut">{ids.length} · {ids.length ? mediaIds(ids, mediaDe) : '–'}</span></div>
      {ids.map((id) => (
        <div key={id} className={'eq-jug' + (onQuitar ? ' movible' : '')} onClick={onQuitar ? () => onQuitar(id) : undefined}>
          <Avatar p={jug[id]} size={24} />
          <span className="eq-nombre">{id === capitan && '©️ '}{esPortero(jug[id]) && '🧤 '}{nombreCorto(jug[id])}</span>
          <span className="mut eq-dato">{mediaDe(id)}</span>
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
// Pareja de capitanes al azar entre los que tienen media parecida (diferencia ≤ 3;
// si no hay ninguna pareja así, entre las más parecidas). No salen porteros si hay otros.
function sortearCapitanes(jugadores: any[], mediaDe: (id: string) => number, evitar?: [string, string]): [string, string] {
  const pool = jugadores.filter((j) => !esPortero(j)).length >= 2 ? jugadores.filter((j) => !esPortero(j)) : jugadores
  const parejas: { p: [string, string]; d: number }[] = []
  for (let i = 0; i < pool.length; i++)
    for (let k = i + 1; k < pool.length; k++)
      parejas.push({ p: [pool[i].id, pool[k].id], d: Math.abs(mediaDe(pool[i].id) - mediaDe(pool[k].id)) })
  const minD = Math.min(...parejas.map((x) => x.d))
  let buenas = parejas.filter((x) => x.d <= Math.max(3, minD))
  if (evitar && buenas.length > 1) buenas = buenas.filter((x) => !(x.p.includes(evitar[0]) && x.p.includes(evitar[1])))
  const el = buenas[Math.floor(Math.random() * buenas.length)].p
  return Math.random() < 0.5 ? el : [el[1], el[0]]
}

export function EquiposCapitanes({ jugadores, mediaDe, equipos, onListo, onCancelar }: Props) {
  const jug = useMemo(() => Object.fromEntries(jugadores.map((j) => [j.id, j])), [jugadores])
  const n = jugadores.length
  const tope = Math.ceil(n / 2)
  const [caps, setCaps] = useState<[string, string]>(() => sortearCapitanes(jugadores, mediaDe))
  const [empieza, setEmpieza] = useState<Eq | null>(null) // null = aún no se ha lanzado la moneda
  const [lanzando, setLanzando] = useState(false)
  const [elecciones, setElecciones] = useState<{ id: string; eq: Eq }[]>([])

  const a = [caps[0], ...elecciones.filter((x) => x.eq === 'A').map((x) => x.id)]
  const b = [caps[1], ...elecciones.filter((x) => x.eq === 'B').map((x) => x.id)]
  const libres = jugadores.filter((j) => !a.includes(j.id) && !b.includes(j.id)).sort((x, y) => mediaDe(y.id) - mediaDe(x.id))

  // ¿A quién le toca? Al que va por detrás contando lo que le falta por elegir.
  const turno: Eq | null = (() => {
    if (!empieza || !libres.length) return null
    if (a.length >= tope) return 'B'
    if (b.length >= tope) return 'A'
    if (!elecciones.length) return empieza
    const mediaLibres = suma(libres.map((j) => j.id), mediaDe) / libres.length
    const faltanA = tope - a.length
    const faltanB = tope - b.length
    const proyA = suma(a, mediaDe) + faltanA * mediaLibres
    const proyB = suma(b, mediaDe) + faltanB * mediaLibres
    if (Math.abs(proyA - proyB) > 0.5) return proyA < proyB ? 'A' : 'B'
    if (a.length !== b.length) return a.length < b.length ? 'A' : 'B'
    return elecciones[elecciones.length - 1].eq === 'A' ? 'B' : 'A'
  })()
  // Si solo queda sitio en un equipo, el resto va solo allí
  const soloUno = turno && (a.length >= tope || b.length >= tope)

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
      {!empieza ? (
        <>
          <p className="mut">Salen al azar dos capitanes con media parecida. Luego eligen por turnos: elige siempre el equipo que va por detrás, así acaban igualados.</p>
          <div className="em-caps">
            {(['A', 'B'] as Eq[]).map((eq, i) => (
              <div key={eq} className="card em-cap" style={equipos[i].ui ? { ['--eq' as any]: equipos[i].ui } : undefined}>
                <div className="mut">Capitán {equipos[i].nombre.toLowerCase()}</div>
                <Avatar p={capDe(eq)} size={56} />
                <b>{nombreCorto(capDe(eq))}</b>
                <span className="em-media grande">{mediaDe(caps[i])}</span>
              </div>
            ))}
          </div>
          <div className={'em-moneda' + (lanzando ? ' gira' : '')} aria-hidden="true">🪙</div>
          <div className="grid2">
            <button className="sec" disabled={lanzando} onClick={() => { vibra(10); setCaps(sortearCapitanes(jugadores, mediaDe, caps)) }}>🎲 Otros capitanes</button>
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
