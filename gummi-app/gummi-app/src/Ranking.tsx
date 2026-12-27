import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { perfilesActivos, ranking } from './datos'
import Ficha from './Ficha'
import Logros from './Logros'
import Avatar from './Avatar'
import Carta from './Carta'
import { cartaElegida } from './cartas'
import { medias as cargarMedias } from './datos'
import { Cargando, useAtras } from './movil'
import { decimales } from './util'

type Cat = {
  id: string
  titulo: string
  unidad: string
  valor: (r: any) => number | null
  nota?: string
  corto: string
  icono: string
}

const MIN_PARTIDOS = 3

const CATEGORIAS: Cat[] = [
  { id: 'goles', titulo: 'Goleadores', corto: 'Goles', icono: '⚽', unidad: 'goles', valor: (r) => r.goles },
  { id: 'asistencias', titulo: 'Asistentes', corto: 'Asist.', icono: '🅰️', unidad: 'asist.', valor: (r) => r.asistencias },
  { id: 'ga', titulo: 'Goles + asist.', corto: 'G+A', icono: '⚡', unidad: 'G+A', valor: (r) => r.goles + r.asistencias },
  { id: 'mvps', titulo: 'MVP', corto: 'MVP', icono: '🏆', unidad: 'MVP', valor: (r) => r.mvps },
  { id: 'victorias', titulo: 'Victorias', corto: 'Victorias', icono: '✅', unidad: 'victorias', valor: (r) => r.victorias },
  {
    id: 'pct',
    titulo: '% victorias',
    corto: '% Vict.',
    icono: '📈',
    unidad: '%',
    valor: (r) => (r.partidos >= MIN_PARTIDOS ? Math.round((100 * r.victorias) / r.partidos) : null),
    nota: `Hace falta haber jugado al menos ${MIN_PARTIDOS} partidos.`,
  },
  { id: 'partidos', titulo: 'Partidos', corto: 'Partidos', icono: '👟', unidad: 'partidos', valor: (r) => r.partidos },
  {
    id: 'gp',
    titulo: 'Goles por partido',
    corto: 'Gol/PJ',
    icono: '🎯',
    unidad: 'por partido',
    valor: (r) => (r.partidos >= MIN_PARTIDOS ? Math.round((100 * r.goles) / r.partidos) / 100 : null),
    nota: `Hace falta haber jugado al menos ${MIN_PARTIDOS} partidos.`,
  },
]

const MEDALLAS = ['🥇', '🥈', '🥉']

// Premios de temporada: se calculan con las estadísticas de esa temporada.
// "1 gol", "1 victoria"… en singular cuando el valor es 1
const SINGULAR: Record<string, string> = { goles: 'gol', victorias: 'victoria', partidos: 'partido', asistencias: 'asistencia' }
const uni = (u: string, v: any) => (Number(v) === 1 && SINGULAR[u]) || u

type Premio = { id: string; icono: string; titulo: string; unidad: string; valor: (r: any) => number | null }
const PREMIOS: Premio[] = [
  { id: 'bota', icono: '⚽', titulo: 'Bota de oro', unidad: 'goles', valor: (r) => r.goles },
  { id: 'asist', icono: '🅰️', titulo: 'Rey de las asistencias', unidad: 'asistencias', valor: (r) => r.asistencias },
  { id: 'mvp', icono: '👑', titulo: 'MVP de la temporada', unidad: 'MVP', valor: (r) => r.mvps },
  { id: 'decisivo', icono: '⚡', titulo: 'El más decisivo', unidad: 'goles + asist.', valor: (r) => r.goles + r.asistencias },
  { id: 'ganador', icono: '📈', titulo: 'Ganador nato', unidad: '% victorias', valor: (r) => r.pctOk ? Math.round((100 * r.victorias) / r.partidos) : null },
  { id: 'fijo', icono: '👟', titulo: 'Siempre presente', unidad: 'partidos', valor: (r) => r.partidos },
]
function calcularPremios(filas: any[]) {
  const maxPJ = Math.max(0, ...filas.map((r) => r.partidos))
  const minPJ = Math.max(MIN_PARTIDOS, Math.ceil(maxPJ * 0.4)) // para el % de victorias hay que haber jugado bastante
  const conPct = filas.map((r) => ({ ...r, pctOk: r.partidos >= minPJ }))
  return PREMIOS.map((pr) => {
    const vals = conPct.map((r) => ({ r, v: pr.valor(r) })).filter((x) => x.v !== null && (x.v as number) > 0)
    if (!vals.length) return { ...pr, ganadores: [] as any[], v: null as number | null, minPJ }
    const mejor = Math.max(...vals.map((x) => x.v as number))
    return { ...pr, ganadores: vals.filter((x) => x.v === mejor).map((x) => x.r), v: mejor, minPJ }
  })
}

export default function Ranking({ yo, vistaInicial }: { yo: any; vistaInicial?: string }) {
  const [vista, setVista] = useState(vistaInicial === 'logros' || vistaInicial === 'premios' ? vistaInicial : 'tabla')
  const [filas, setFilas] = useState<any[] | null>(null)
  const [cat, setCat] = useState('goles')
  const [ficha, setFicha] = useState<string | null>(null)
  const [fallo, setFallo] = useState<string | false>(false)
  // Cartas pequeñas con la media en vez de la foto
  const [med, setMed] = useState<Record<string, number> | null>(null)
  useEffect(() => { cargarMedias().then((r) => setMed(r.data)) }, [])
  const [temporadas, setTemporadas] = useState<any[]>([])
  const [sel, setSel] = useState('') // id de temporada o 'todas'
  useAtras(ficha !== null, () => setFicha(null))

  useEffect(() => {
    if (ficha !== null) return
    ;(async () => {
      const t = await supabase.from('temporadas').select('*').order('id', { ascending: false })
      const lista = t.data || []
      setTemporadas(lista)
      setSel((s) => s || String((lista.find((x: any) => x.activa) || lista[0])?.id ?? 'todas'))
    })()
  }, [ficha])

  useEffect(() => {
    if (ficha !== null || sel === '') return
    ;(async () => {
      const [pr, rk] = await Promise.all([
        perfilesActivos(),
        ranking(sel === 'todas' ? null : Number(sel)),
      ])
      if (rk.error) {
        setFallo(rk.error.message || 'error desconocido')
        return
      }
      setFallo(false)
      const porId: Record<string, any> = {}
      for (const r of rk.data || []) porId[r.jugador_id] = r
      setFilas(
        (pr.data || []).map((j: any) => ({
          ...j,
          ...(porId[j.id] || { partidos: 0, victorias: 0, empates: 0, derrotas: 0, goles: 0, asistencias: 0, mvps: 0 }),
        }))
      )
    })()
  }, [ficha, sel])

  if (ficha !== null) return <Ficha id={ficha} yo={yo} onBack={() => setFicha(null)} />
  const selectorVista = (
    <div className="vistas">
      <button className={'sec' + (vista === 'tabla' ? ' on2' : '')} onClick={() => setVista('tabla')}>Clasificación</button>
      <button className={'sec' + (vista === 'premios' ? ' on2' : '')} onClick={() => setVista('premios')}>🏆 Premios</button>
      <button className={'sec' + (vista === 'logros' ? ' on2' : '')} onClick={() => setVista('logros')}>🏅 Logros</button>
    </div>
  )
  if (vista === 'logros') {
    return (
      <>
        {selectorVista}
        <Logros yo={yo} onFicha={(id) => setFicha(id)} />
      </>
    )
  }
  if (fallo) {
    return (
      <>
        {selectorVista}
        <h2>Ranking</h2>
        <p className="mut">No se pudo cargar el ranking.</p>
        <p className="mut" style={{ fontSize: 12 }}>Detalle: {fallo}</p>
      </>
    )
  }
  if (!filas) return <Cargando />

  const selectorTemporada = (
    <select value={sel} onChange={(e) => setSel(e.target.value)} className="sel-temporada" aria-label="Temporada">
      {temporadas.map((t) => (
        <option key={t.id} value={String(t.id)}>
          {t.nombre}{t.activa ? ' (actual)' : ''}
        </option>
      ))}
      <option value="todas">Histórico (todas)</option>
    </select>
  )

  if (vista === 'premios') {
    const temp = temporadas.find((t) => String(t.id) === sel)
    const cerrada = temp && !temp.activa
    const premios = calcularPremios(filas)
    const hay = premios.some((p) => p.ganadores.length)
    return (
      <>
        {selectorVista}
        {selectorTemporada}
        <div className={'card premios-cab' + (cerrada ? ' cerrada' : '')}>
          <span className="premios-trofeo">🏆</span>
          <span>
            <b>{sel === 'todas' ? 'Leyendas de la peña' : cerrada ? `Palmarés ${temp.nombre}` : `Así va la carrera${temp ? ' · ' + temp.nombre : ''}`}</b>
            <div className="mut">
              {sel === 'todas' ? 'Los mejores de todas las temporadas juntas.'
                : cerrada ? 'Temporada cerrada: estos son los campeones.'
                : 'Los premios se deciden al cerrar la temporada. Todavía hay tiempo para remontar.'}
            </div>
          </span>
        </div>
        {!hay && <div className="vacio"><span>🏆</span><b>Aún no hay premios que repartir</b><div className="mut">En cuanto se juegue el primer partido empieza la carrera.</div></div>}
        {hay && premios.map((pr) => (
          <div key={pr.id} className={'card premio' + (pr.ganadores.some((g) => g.id === yo.id) ? ' yo' : '')}>
            <span className="premio-ic">{pr.icono}</span>
            <span className="premio-txt">
              <span className="mut">{pr.titulo}</span>
              {pr.ganadores.length ? (
                <span className="premio-gan">
                  {pr.ganadores.slice(0, 3).map((g) => (
                    <span key={g.id} className="premio-jug" onClick={() => setFicha(g.id)}><Avatar p={g} size={26} />{g.apodo || g.nombre}</span>
                  ))}
                  {pr.ganadores.length > 3 && <span className="mut">y {pr.ganadores.length - 3} más</span>}
                </span>
              ) : <span className="mut">Desierto</span>}
              {pr.id === 'ganador' && pr.ganadores.length > 0 && <span className="mut premio-nota">Mínimo {pr.minPJ} partidos jugados</span>}
            </span>
            {pr.v !== null && <span className="premio-v"><b>{pr.v}{pr.id === 'ganador' ? '%' : ''}</b><span className="mut">{pr.id === 'ganador' ? 'victorias' : uni(pr.unidad, pr.v)}</span></span>}
          </div>
        ))}
      </>
    )
  }

  const actual = CATEGORIAS.find((c) => c.id === cat) as Cat
  const valorTxt = (v: any) => (actual.id === 'gp' ? decimales(v) : v)
  const ordenados = filas
    .map((r) => ({ r, v: actual.valor(r) }))
    .filter((x) => x.v !== null && (x.v > 0 || actual.id === 'pct'))
    .sort(
      (a, b) =>
        (b.v as number) - (a.v as number) ||
        b.r.partidos - a.r.partidos ||
        (a.r.apodo || a.r.nombre).localeCompare(b.r.apodo || b.r.nombre)
    )

  // Posición con empates: los que tienen el mismo valor comparten puesto.
  const puestos: number[] = []
  ordenados.forEach((x, i) => {
    puestos.push(i > 0 && ordenados[i - 1].v === x.v ? puestos[i - 1] : i + 1)
  })

  return (
    <>
      {selectorVista}
      {selectorTemporada}
      <div className="cats">
        {CATEGORIAS.map((c) => (
          <button key={c.id} className={'sec' + (cat === c.id ? ' on2' : '')} onClick={() => setCat(c.id)}>
            <span className="ic">{c.icono}</span>
            {c.corto}
          </button>
        ))}
      </div>
      <h2 className="mt14">{actual.titulo}</h2>
      {actual.nota && <p className="mut">{actual.nota}</p>}

      {ordenados.length === 0 && (
        <div className="vacio"><span>{actual.icono}</span><b>Todavía no hay datos</b><div className="mut">Aparecerán al jugarse y cerrarse los primeros partidos.</div></div>
      )}
      {ordenados.length >= 3 && (
        <div className="podio">
          {[1, 0, 2].map((i) => {
            const x = ordenados[i]
            return (
              <div key={x.r.id} className={'podio-p p' + (i + 1) + (x.r.id === yo.id ? ' yo' : '')} onClick={() => setFicha(x.r.id)}>
                <div className="podio-foto">
                  <span className="podio-medalla">{MEDALLAS[puestos[i] - 1] || puestos[i]}</span>
                  {med && !x.r.es_externo ? <Carta mini p={x.r} nota={med[x.r.id]} skin={x.r.carta || cartaElegida(x.r.id)} ancho={i === 0 ? 66 : 54} /> : <Avatar p={x.r} size={i === 0 ? 60 : 48} />}
                </div>
                <div className="podio-n">{x.r.apodo || x.r.nombre}</div>
                <div className="podio-v">{valorTxt(x.v)}<span> {uni(actual.unidad, x.v)}</span></div>
                <div className="podio-base">{puestos[i]}</div>
              </div>
            )
          })}
        </div>
      )}
      {ordenados.map((x, i) => (ordenados.length >= 3 && i < 3) ? null : (
        <div className={'card row rank-fila' + (x.r.id === yo.id ? ' yo' : '')} key={x.r.id} onClick={() => setFicha(x.r.id)}>
          <span className="rank-pos">
            {puestos[i] <= 3 ? MEDALLAS[puestos[i] - 1] : puestos[i]}
          </span>
          {med && !x.r.es_externo ? <Carta mini p={x.r} nota={med[x.r.id]} skin={x.r.carta || cartaElegida(x.r.id)} ancho={42} /> : <Avatar p={x.r} size={36} />}
          <span className="f1 min0">
            <b>{x.r.apodo || x.r.nombre}</b>
            {x.r.es_externo && <span className="tag" style={{ marginLeft: 6 }}>externo</span>}
            <div className="mut">{x.r.partidos} PJ · {x.r.victorias}V {x.r.empates}E {x.r.derrotas}D</div>
          </span>
          <span className="rank-val">
            {valorTxt(x.v)}
            <span className="mut"> {uni(actual.unidad, x.v)}</span>
          </span>
        </div>
      ))}

    </>
  )
}
