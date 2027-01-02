import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { aviso, confirmar } from './dialogos'
import { configuracion, guardarCalidad, invalidar, perfilesActivos, medias as mediasPublicas } from './datos'
import { ESTADOS, decimales, horario, convocados, respuestaLocal, PLAZAS_DEFECTO } from './util'
import HorarioPicker, { Horario, aTimestamps, desdePartido } from './HorarioPicker'
import Avatar from './Avatar'
import Calidad, { aCalidad } from './Calidad'
import Comentarios from './Comentarios'
import FotoPartido from './FotoPartido'
import { Cargando, anadirCalendario, compartir, useAMedias, vibra } from './movil'
import { COLORES, cambiarEnEquipos, color, elegirColores, nombreEquipo, seParecen } from './equipos'
import { compartirImagen } from './imagen'
import ResumenPartido from './ResumenPartido'
import { puedeSerCapitan, EquiposAMano, EquiposCapitanes, DraftEnVivo } from './EquiposModos'

type Eq = 'A' | 'B'

const POSICIONES = ['defensa', 'medio', 'banda', 'delantero']
const NOTA_DEFECTO = 5

// Reparte a los jugadores en dos equipos lo más igualados posible
// (por nota y, en segundo lugar, por posición). Elige al azar entre las
// mejores combinaciones para que "Regenerar" dé propuestas distintas.
function generarEquipos(jug: any[], notaDe: (id: string) => number): Record<string, Eq> {
  const n = jug.length
  const res: Record<string, Eq> = {}
  if (n < 2) {
    for (const j of jug) res[j.id] = 'A'
    return res
  }
  const tamA = Math.floor(n / 2)
  const tamB = n - tamA
  const notas = jug.map((j) => notaDe(j.id))
  const esPortero = jug.map((j) => j.posicion === 'portero')
  const totalPorteros = esPortero.filter(Boolean).length
  const pos = jug.map((j) => POSICIONES.indexOf(j.posicion))
  const candidatos: { mask: number; coste: number }[] = []
  const limite = 1 << n

  for (let mask = 0; mask < limite; mask++) {
    if (n % 2 === 0 && !(mask & 1)) continue // evita duplicados A/B
    let cuenta = 0
    let sumA = 0
    let sumB = 0
    let porA = 0
    let porB = 0
    const posA = [0, 0, 0, 0]
    const posB = [0, 0, 0, 0]
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        cuenta++
        sumA += notas[i]
        if (esPortero[i]) porA++
        if (pos[i] >= 0) posA[pos[i]]++
      } else {
        sumB += notas[i]
        if (esPortero[i]) porB++
        if (pos[i] >= 0) posB[pos[i]]++
      }
    }
    if (cuenta !== tamA) continue
    let coste = Math.abs(sumA / tamA - sumB / tamB)
    if (totalPorteros >= 2) coste += 3 * Math.abs(porA - porB)
    for (let k = 0; k < 4; k++) coste += 0.08 * Math.abs(posA[k] - posB[k])
    candidatos.push({ mask, coste })
  }

  candidatos.sort((a, b) => a.coste - b.coste)
  const mejor = candidatos[0].coste
  const buenos = candidatos.filter((c) => c.coste <= mejor + 0.2).slice(0, 30)
  const elegido = buenos[Math.floor(Math.random() * buenos.length)]
  const invertir = Math.random() < 0.5
  jug.forEach((j, i) => {
    const enA = (elegido.mask & (1 << i)) !== 0
    res[j.id] = enA !== invertir ? 'A' : 'B'
  })
  return res
}


export default function PartidoDetalle({ id, yo, onBack, onVotar }: { id: number; yo: any; onBack: () => void; onVotar?: () => void }) {
  const admin = yo.rol === 'admin'
  const [p, setP] = useState<any>(null)
  const [perfiles, setPerfiles] = useState<any[]>([])
  // Jugadores (sin entrenadores) para convocatoria, equipos y goles
  const jugadoresP = perfiles.filter((j) => !j.es_entrenador)
  // Entrenadores metidos en este partido (pueden votar aunque no jueguen)
  const [entrenadores, setEntrenadores] = useState<string[]>([])
  const [conv, setConv] = useState<any[]>([])
  const [part, setPart] = useState<any[]>([])
  const [eventos, setEventos] = useState<any[]>([])
  // Goles en propia (script 50): van aparte para no contar como gol suyo. null = falta el script
  const [propias, setPropias] = useState<string[] | null>(null)   // jugador_id de cada gol en propia (guardados)
  const [propiasEd, setPropiasEd] = useState<string[]>([])         // mientras se editan
  const [notas, setNotas] = useState<Record<string, any>>({})
  const [borrador, setBorrador] = useState<Record<string, Eq> | null>(null)
  const [modoEq, setModoEq] = useState<null | 'elegir' | 'mano' | 'capitanes'>(null) // cómo hacer los equipos
  const [draftActivo, setDraftActivo] = useState(false) // draft de capitanes en marcha (script 44)
  const [mediasPub, setMediasPub] = useState<Record<string, number>>({})
  const [editando, setEditando] = useState(false)
  const [cont, setCont] = useState<Record<string, { g: number; a: number; p: number }>>({})
  const [ga, setGa] = useState('')
  const [gb, setGb] = useState('')
  const [manual, setManual] = useState(false)
  const [busy, setBusy] = useState(false)
  const [colores, setColores] = useState<[string, string] | null>(null) // colores en el borrador
  const [editDatos, setEditDatos] = useState<{ hor: Horario; lugar: string } | null>(null)
  const [mvp, setMvp] = useState<any[]>([])
  const [plazas, setPlazas] = useState(PLAZAS_DEFECTO)
  const [haciendoImg, setHaciendoImg] = useState(false)
  const [verResumen, setVerResumen] = useState(false)
  const [nuevoExt, setNuevoExt] = useState('')
  const convRef = useRef<any[]>([]) // la convocatoria tal como está guardada
  const cola = useRef<Promise<any>>(Promise.resolve())
  const [ajustando, setAjustando] = useState(0) // cambios de convocatoria pasando a los equipos
  const nombreDe = useRef<Record<string, string>>({}) // nombres de los externos recién creados
  const [calidades, setCalidades] = useState<Record<string, string>>({}) // calidad 1-10 puesta a mano (solo admin)
  const [calidadExt, setCalidadExt] = useState('') // calidad 1-10 del externo nuevo
  const [votosP, setVotosP] = useState<{ votos: any[]; mvp: any[]; permitido: boolean } | null>(null) // solo admin

  const [tocado, setTocado] = useState(false) // goles o marcador cambiados sin guardar
  useAMedias(tocado || !!borrador || (modoEq !== null && modoEq !== 'elegir') || !!editDatos)

  // conservar = true: no pisa los goles y el marcador que se estén apuntando y aún no se han guardado
  const cargar = async (conservar = false) => {
    const [pp, pr, cv, pa, ev] = await Promise.all([
      supabase.from('partidos').select('*').eq('id', id).single(),
      perfilesActivos(),
      supabase.from('convocatorias').select('*').eq('partido_id', id),
      supabase.from('participaciones').select('*').eq('partido_id', id),
      supabase.from('eventos').select('*').eq('partido_id', id),
    ])
    supabase.from('entrenadores_partido').select('entrenador_id').eq('partido_id', id)
      .then((r) => setEntrenadores(r.error ? [] : (r.data || []).map((x: any) => x.entrenador_id)))
    setP(pp.data)
    setPerfiles(pr.data || [])
    setConv(cv.data || []); convRef.current = cv.data || []
    // Por orden alfabético: el orden en que llegan delataría en qué orden se eligieron en el draft
    const nom = Object.fromEntries((pr.data || []).map((x: any) => [x.id, x.apodo || x.nombre]))
    setPart([...(pa.data || [])].sort((x: any, y: any) => (nom[x.jugador_id] || '').localeCompare(nom[y.jugador_id] || '', 'es')))
    configuracion().then((cf) => { if (!cf.error && cf.data?.plazas) setPlazas(cf.data.plazas) })
    // Admin: votos de este partido (quién ha votado qué), si tiene activado verlos
    if (yo.rol === 'admin' && (pp.data?.estado === 'jugado' || pp.data?.estado === 'cerrado')) {
      Promise.all([
        configuracion(),
        supabase.from('votos').select('votante_id,votado_id,nota').eq('partido_id', id),
        supabase.from('votos_mvp').select('votante_id,votado_id').eq('partido_id', id),
      ]).then(([cf, v, m]) => setVotosP({ votos: v.data || [], mvp: m.data || [], permitido: !!cf.data?.admin_ve_votos }))
    }
    setEventos(ev.data || [])
    const gp = await supabase.from('goles_propia').select('jugador_id').eq('partido_id', id).order('id')
    const lp = gp.error ? null : (gp.data || []).map((x: any) => x.jugador_id as string)
    setPropias(lp)
    if (!conservar) setPropiasEd(lp || [])

    const c: Record<string, { g: number; a: number; p: number }> = {}
    for (const x of pa.data || []) c[x.jugador_id] = { g: 0, a: 0, p: x.paradas || 0 }
    for (const e of ev.data || []) {
      if (c[e.jugador_id]) c[e.jugador_id][e.tipo === 'gol' ? 'g' : 'a']++
    }
    if (conservar) setCont((antes) => Object.fromEntries(Object.keys(c).map((j) => [j, antes[j] || c[j]])))
    else {
      setTocado(false)
      setCont(c)
      setManual(pp.data?.goles_a != null)
      setGa(pp.data?.goles_a != null ? String(pp.data.goles_a) : '')
      setGb(pp.data?.goles_b != null ? String(pp.data.goles_b) : '')
    }

    // El MVP solo se muestra cuando ha terminado la ventana de votación.
    if (pp.data?.votacion_hasta && new Date(pp.data.votacion_hasta).getTime() < Date.now()) {
      const m = await supabase.rpc('mvp_resultado', { p_partido: id })
      setMvp(m.error ? [] : m.data || [])
    } else {
      setMvp([])
    }

    // ¿Hay un draft de capitanes a medias? (si el script 44 no está, simplemente no hay)
    const dr = await supabase.from('drafts').select('estado').eq('partido_id', id).maybeSingle()
    setDraftActivo(!dr.error && dr.data?.estado === 'en_curso')
    mediasPublicas().then((m) => setMediasPub(m.data || {}), () => {})

    if (admin) await cargarNotas()
  }
  // Solo admin: medias de todos y la calidad que ha puesto a mano
  const cargarNotas = async () => {
    const [n, mm] = await Promise.all([supabase.rpc('notas_jugadores'), supabase.from('notas_manuales').select('jugador_id,nota')])
    if (!n.error) setNotas(Object.fromEntries((n.data || []).map((r: any) => [r.jugador_id, r])))
    if (!mm.error) setCalidades(Object.fromEntries((mm.data || []).map((r: any) => [r.jugador_id, aCalidad(r.nota)])))
  }
  useEffect(() => { cargar() }, [id])

  // El marcador se calcula solo a partir de los goles, hasta que se edite a mano.
  useEffect(() => {
    if (manual) return
    let a = 0
    let b = 0
    for (const x of part) {
      const g = cont[x.jugador_id]?.g || 0
      const pp = propiasEd.filter((j) => j === x.jugador_id).length   // en propia: suma al equipo contrario
      if (x.equipo === 'A') { a += g; b += pp }
      else { b += g; a += pp }
    }
    setGa(String(a))
    setGb(String(b))
  }, [cont, manual, part, propiasEd])

  if (!p) return <Cargando />

  const perfilDe = (jid: string) => perfiles.find((x) => x.id === jid)
  const nombre = (jid: string) => {
    const j = perfilDe(jid)
    return j ? j.apodo || j.nombre : '?'
  }
  // El generador trabaja en escala 1-10; las medias vienen de 0 a 99.
  const notaDe = (jid: string) => (notas[jid]?.nota != null ? Number(notas[jid].nota) / 10 : NOTA_DEFECTO)
  const media = (ids: string[]) =>
    ids.length ? Math.round((10 * ids.reduce((s, i) => s + notaDe(i), 0)) / ids.length) : '–'
  const respDe = (jid: string) => conv.find((c) => c.jugador_id === jid)?.respuesta || ''
  const golesDe = (jid: string, tipo: string) =>
    eventos.filter((e) => e.jugador_id === jid && e.tipo === tipo).length

  const recargarConv = async () => {
    const r = await supabase.from('convocatorias').select('*').eq('partido_id', id)
    if (r.error) return
    const antes = convocados(convRef.current, id, plazas).titulares
    convRef.current = r.data || []
    setConv(r.data || [])
    // Con los equipos hechos, un cambio en la convocatoria pasa solo a los equipos (de uno en uno, por si se toca rápido)
    cola.current = cola.current.then(() => pasarAEquipos(antes)).catch(() => {})
    await cola.current
  }
  const pasarAEquipos = async (antes: string[]) => {
    if (!admin || p.estado !== 'equipos' || draftActivo) return
    const ahora = convocados(convRef.current, id, plazas).titulares
    const salen = antes.filter((j) => !ahora.includes(j)), entran = ahora.filter((j) => !antes.includes(j))
    if (salen.length || entran.length) await aplicarCambios(salen, entran)
  }
  const aplicarCambios = async (salen: string[], entran: string[]) => {
    const pa = await supabase.from('participaciones').select('*').eq('partido_id', id)
    if (pa.error) return aviso(pa.error.message, 'error')
    if (!pa.data.length) return
    const viejos: Record<string, Eq> = Object.fromEntries(pa.data.map((x: any) => [x.jugador_id, x.equipo]))
    const nuevos = cambiarEnEquipos(viejos, salen, entran, notaDe)
    if (!(await escribirEquipos(pa.data, nuevos))) return
    // Si estaba editando los equipos, el cambio entra también en lo que tiene a medias
    setBorrador((b) => (b ? cambiarEnEquipos(b, salen, entran, notaDe) : b))
    const t: string[] = []
    const quien = (j: string) => nombreDe.current[j] || nombre(j)
    const fuera = salen.filter((j) => viejos[j]), dentro = entran.filter((j) => !viejos[j])
    if (fuera.length) t.push(`${fuera.map(quien).join(', ')} fuera de los equipos`)
    for (const j of dentro) t.push(`${quien(j)} entra en ${nombreEquipo(nuevos[j], colorDe(nuevos[j])).toLowerCase()}`)
    if (t.length) aviso('🔁 ' + t.join('. '), 'ok')
    await cargar(true)
  }
  // Guarda solo lo que cambia entre lo que hay y lo nuevo. Devuelve false si algo falla
  const escribirEquipos = async (hay: any[], b: Record<string, Eq>) => {
    const fallo = async (r: any) => { if (r.error) { aviso(r.error.message, 'error'); await cargar(true); return true } return false }
    const salen = hay.filter((x) => !b[x.jugador_id]).map((x) => x.jugador_id)
    if (salen.length && await fallo(await supabase.from('participaciones').delete().eq('partido_id', id).in('jugador_id', salen))) return false
    for (const x of hay) {
      const eq = b[x.jugador_id]
      if (eq && eq !== x.equipo && await fallo(await supabase.from('participaciones').update({ equipo: eq }).eq('partido_id', id).eq('jugador_id', x.jugador_id))) return false
    }
    const nuevas = Object.keys(b).filter((j) => !hay.some((x) => x.jugador_id === j))
      .sort((x, y) => nombre(x).localeCompare(nombre(y), 'es')) // sin rastro del orden de elección
      .map((j) => ({ partido_id: id, jugador_id: j, equipo: b[j], posicion: perfilDe(j)?.posicion ?? null }))
    return !(nuevas.length && await fallo(await supabase.from('participaciones').insert(nuevas)))
  }

  const setResp = async (jugador_id: string, respuesta: string) => {
    setAjustando((n) => n + 1)
    try { await guardarResp(jugador_id, respuesta) } finally { setAjustando((n) => n - 1) }
  }
  const guardarResp = async (jugador_id: string, respuesta: string) => {
    vibra()
    setConv((cs) => respuestaLocal(cs, id, jugador_id, respuesta))
    if (!respuesta) {
      const { error } = await supabase
        .from('convocatorias').delete().eq('partido_id', id).eq('jugador_id', jugador_id)
      if (error) return aviso(error.message, 'error')
    } else {
      const { error } = await supabase.from('convocatorias').upsert(
        { partido_id: id, jugador_id, respuesta, updated_at: new Date().toISOString() },
        { onConflict: 'partido_id,jugador_id' }
      )
      if (error) return aviso(error.message, 'error')
    }
    await recargarConv()
  }

  // ---------- equipos ----------
  // Juegan los primeros en apuntarse hasta llenar las plazas; el resto, de reserva
  const { titulares, reservas } = convocados(conv, id, plazas)
  const confirmados = titulares.map((jid) => perfilDe(jid)).filter(Boolean) as any[]
  const reservaDe = (jid: string) => reservas.indexOf(jid)
  // Equipos descuadrados con la convocatoria: quién sobra (ya no viene) y quién falta (viene y no tiene equipo)
  const sobran = part.filter((x) => respDe(x.jugador_id) !== 'voy').map((x) => x.jugador_id as string)
  const faltan = part.length ? titulares.filter((j) => perfilDe(j) && !part.some((x) => x.jugador_id === j)) : []

  const mediaDe = (jid: string) =>
    notas[jid]?.nota != null ? Math.round(Number(notas[jid].nota)) : mediasPub[jid] != null ? Math.round(mediasPub[jid]) : NOTA_DEFECTO * 10
  const empezarDraft = async (caps: [string, string], empieza: Eq) => {
    const c = colores || (p.color_a && p.color_b ? [p.color_a, p.color_b] : null)
    const r = await supabase.rpc('draft_empezar', {
      p_partido: id, p_capitan_a: caps[0], p_capitan_b: caps[1], p_jugadores: confirmados.map((j) => j.id),
      p_empieza: empieza, p_color_a: c?.[0] ?? null, p_color_b: c?.[1] ?? null,
    })
    if (r.error) {
      return aviso(/draft_empezar|does not exist|schema cache/.test(r.error.message) ? 'Falta ejecutar el script 44 en Supabase.' : r.error.message, 'error')
    }
    vibra(25)
    aviso('📱 Draft empezado: avisamos a los capitanes')
    setModoEq(null)
    setColores(null)
    await cargar()
    irAEquipos()
  }
  const irAEquipos = () => setTimeout(() => document.getElementById('equipos')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  // Elegir cómo se hacen los equipos: automático, a mano o con capitanes
  const empezarEquipos = (modo: 'auto' | 'mano' | 'capitanes') => {
    if (confirmados.length < 2) return aviso('Hacen falta al menos 2 jugadores con "Voy".')
    if (modo === 'auto') { setModoEq(null); return generar() }
    if (modo === 'capitanes' && confirmados.filter(puedeSerCapitan).length < 2) return aviso('Para jugar con capitanes hacen falta al menos 2 con cuenta: los externos no pueden ser capitanes.')
    vibra(15)
    if (!colores) setColores(p.color_a && p.color_b ? [p.color_a, p.color_b] : elegirColores())
    setBorrador(null)
    setModoEq(modo)
    irAEquipos()
  }
  const equiposListos = (b: Record<string, Eq>) => {
    setModoEq(null)
    setBorrador(b)
    irAEquipos()
  }
  const generar = () => {
    if (confirmados.length < 2) return aviso('Hacen falta al menos 2 jugadores con "Voy".')
    if (confirmados.length > 20) return aviso('Demasiados jugadores para repartir (máximo 20).')
    vibra(20)
    // Si el partido ya tiene colores se mantienen; si no, se eligen solos.
    if (!colores) setColores(p.color_a && p.color_b ? [p.color_a, p.color_b] : elegirColores())
    setBorrador(generarEquipos(confirmados, notaDe))
    setTimeout(() => document.getElementById('equipos')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  // Editar los equipos ya hechos sin rehacerlos: parte de los equipos guardados.
  // Quien ya no viene sale, y quien se apuntó después ocupa su hueco.
  const editarEquipos = () => {
    const b = cambiarEnEquipos(Object.fromEntries(part.map((x) => [x.jugador_id, x.equipo as Eq])), sobran, faltan, notaDe)
    vibra(15)
    setColores(p.color_a && p.color_b ? [p.color_a, p.color_b] : elegirColores())
    setBorrador(b)
    setTimeout(() => document.getElementById('equipos')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const mover = (jid: string) => {
    if (!borrador) return
    vibra(8)
    setBorrador({ ...borrador, [jid]: borrador[jid] === 'A' ? 'B' : 'A' })
  }

  const guardarEquipos = async () => {
    if (!borrador) return
    setBusy(true)
    if (!(await escribirEquipos(part, borrador))) { setBusy(false); return }
    const cambios: any = p.estado === 'convocatoria' ? { estado: 'equipos' } : {}
    if (colores) { cambios.color_a = colores[0]; cambios.color_b = colores[1] }
    if (Object.keys(cambios).length) {
      const u = await supabase.from('partidos').update(cambios).eq('id', id)
      // Sin el script 14 todavía: se guarda sin colores
      if (u.error && /color_/.test(u.error.message) && cambios.estado) await supabase.from('partidos').update({ estado: 'equipos' }).eq('id', id)
    }
    vibra(25)
    setBorrador(null)
    setColores(null)
    await cargar()
    setBusy(false)
  }

  // Colores de camiseta: en el borrador se guardan con los equipos; si ya están hechos, al momento.
  const colorDe = (eq: Eq): string | null => (colores ? colores[eq === 'A' ? 0 : 1] : eq === 'A' ? p.color_a : p.color_b) || null
  const cambiarColor = async (eq: Eq, nuevo: string) => {
    vibra(8)
    const otro = colorDe(eq === 'A' ? 'B' : 'A')
    let a = eq === 'A' ? nuevo : colorDe('A') || ''
    let b = eq === 'B' ? nuevo : colorDe('B') || ''
    // Si choca con el otro equipo, el otro pasa a un color que se distinga
    if (otro && seParecen(nuevo, otro)) {
      const alt = COLORES.find((x) => !seParecen(x.id, nuevo))!.id
      if (eq === 'A') b = alt; else a = alt
    }
    if (borrador) { setColores([a, b]); return }
    const u = await supabase.from('partidos').update({ color_a: a || null, color_b: b || null }).eq('id', id)
    if (u.error) return aviso(/color_/.test(u.error.message) ? 'Falta ejecutar en Supabase el script 14_banda_colores.sql.' : u.error.message, 'error')
    setP({ ...p, color_a: a || null, color_b: b || null })
  }
  const selectorColores = () => (
    <div className="card camisetas">
      <b>👕 Camisetas</b>
      {(['A', 'B'] as Eq[]).map((eq) => {
        const mio = colorDe(eq)
        const otro = colorDe(eq === 'A' ? 'B' : 'A')
        return (
          <div key={eq} className="camiseta-fila">
            <span className="mut">{nombreEquipo(eq, mio)}</span>
            <div className="muestras">
              {COLORES.map((x) => (
                <button key={x.id} type="button" className={'muestra' + (mio === x.id ? ' on' : '') + (otro && seParecen(x.id, otro) && mio !== x.id ? ' choca' : '')}
                  style={{ ['--m' as any]: x.hex }} onClick={() => cambiarColor(eq, x.id)} aria-label={x.nombre} title={x.nombre} />
              ))}
            </div>
          </div>
        )
      })}
      <div className="mut fs12">Tachado: se confunde con el color del otro equipo.</div>
    </div>
  )

  // ---------- entrenadores ----------
  const meterEntrenador = async (eid: string) => {
    if (!eid) return
    const { error } = await supabase.from('entrenadores_partido').insert({ partido_id: id, entrenador_id: eid })
    if (error) return aviso(error.message, 'error')
    setEntrenadores((x) => [...x, eid])
  }
  const quitarEntrenador = async (eid: string) => {
    const { error } = await supabase.from('entrenadores_partido').delete().eq('partido_id', id).eq('entrenador_id', eid)
    if (error) return aviso(error.message, 'error')
    setEntrenadores((x) => x.filter((y) => y !== eid))
  }

  // ---------- resultado, goles y asistencias ----------
  // Portero: el que juega de portero ese partido (o lo tiene como posición en su perfil)
  const esPorteroEn = (jid: string) => {
    const x = part.find((y) => y.jugador_id === jid)
    return (x?.posicion || perfilDe(jid)?.posicion) === 'portero'
  }
  const ajustar = (jid: string, campo: 'g' | 'a' | 'p', delta: number) => {
    const actual = cont[jid] || { g: 0, a: 0, p: 0 }
    setTocado(true)
    setCont({ ...cont, [jid]: { ...actual, [campo]: Math.max(0, actual[campo] + delta) } })
  }

  // Gol en propia de alguien del equipo `eq`: suma (o resta) uno al rival. Si el marcador se calcula solo,
  // ya lo hace el efecto de arriba; si está puesto a mano (p. ej. al editar un partido ya guardado), se ajusta aquí.
  const sumarRival = (eq: Eq, d: number) => {
    setTocado(true)
    if (!manual) return
    if (eq === 'A') setGb((x) => String(Math.max(0, (Number(x) || 0) + d)))
    else setGa((x) => String(Math.max(0, (Number(x) || 0) + d)))
  }

  const guardarResultado = async () => {
    if (p.estado !== 'jugado' &&
        !(await confirmar('¿Cerrar el partido? Se abrirá la votación durante 24 horas.', { si: 'Cerrar partido' }))) return
    setBusy(true)
    const filas: any[] = []
    for (const x of part) {
      const c = cont[x.jugador_id]
      if (!c) continue
      for (let i = 0; i < c.g; i++) filas.push({ partido_id: id, jugador_id: x.jugador_id, tipo: 'gol' })
      for (let i = 0; i < c.a; i++) filas.push({ partido_id: id, jugador_id: x.jugador_id, tipo: 'asistencia' })
    }
    const del = await supabase.from('eventos').delete().eq('partido_id', id)
    if (del.error) { setBusy(false); return aviso(del.error.message, 'error') }
    if (filas.length) {
      const ins = await supabase.from('eventos').insert(filas)
      if (ins.error) { setBusy(false); return aviso(ins.error.message, 'error') }
    }
    if (propias !== null) {
      const dp = await supabase.from('goles_propia').delete().eq('partido_id', id)
      if (dp.error) { setBusy(false); return aviso(dp.error.message, 'error') }
      if (propiasEd.length) {
        const ip = await supabase.from('goles_propia').insert(propiasEd.map((jid) => ({ partido_id: id, jugador_id: jid })))
        if (ip.error) { setBusy(false); return aviso(ip.error.message, 'error') }
      }
    }
    const upd = await supabase.from('partidos')
      .update({ goles_a: Number(ga) || 0, goles_b: Number(gb) || 0, estado: 'jugado' })
      .eq('id', id)
    if (upd.error) { setBusy(false); return aviso(upd.error.message, 'error') }
    // Paradas de los porteros
    for (const x of part) {
      if (!esPorteroEn(x.jugador_id)) continue
      const n = cont[x.jugador_id]?.p || 0
      if ((x.paradas || 0) === n) continue
      const r = await supabase.from('participaciones').update({ paradas: n }).eq('partido_id', id).eq('jugador_id', x.jugador_id)
      if (r.error) { aviso('No se pudieron guardar las paradas. ¿Has ejecutado el script 26 en Supabase?\n\n' + r.error.message, 'error'); break }
    }
    setEditando(false)
    invalidar('ranking')
    try { await supabase.rpc('mantenimiento', { p_forzar: true }) } catch { /* sin SQL de avisos todavía */ }
    await cargar()
    setBusy(false)
  }

  // Añadir o quitar a alguien de un equipo ya hecho (llegó tarde, se cambió, faltó…)
  const anadirAlEquipo = async (jid: string, eq: Eq) => {
    if (!jid) return
    setBusy(true)
    const { error } = await supabase.from('participaciones').insert({ partido_id: id, jugador_id: jid, equipo: eq, posicion: perfilDe(jid)?.posicion || null })
    if (!error) {
      // si no estaba apuntado como "Voy", se le apunta para que cuadre todo
      await supabase.from('convocatorias').upsert({ partido_id: id, jugador_id: jid, respuesta: 'voy', updated_at: new Date().toISOString() }, { onConflict: 'partido_id,jugador_id' })
    }
    setBusy(false)
    if (error) return aviso(error.message, 'error')
    vibra(15)
    aviso(`✅ ${nombre(jid)} añadido a ${nombreEquipo(eq, colorDe(eq)).toLowerCase()}`, 'ok')
    cargar(true)
  }
  const quitarDelEquipo = async (jid: string) => {
    if (!(await confirmar(`¿Quitar a ${nombre(jid)} de este partido? Se borrarán sus goles y asistencias de este partido.`, { si: 'Quitar', peligro: true }))) return
    setBusy(true)
    await supabase.from('eventos').delete().eq('partido_id', id).eq('jugador_id', jid)
    if (propias !== null) await supabase.from('goles_propia').delete().eq('partido_id', id).eq('jugador_id', jid)
    setPropiasEd((l) => l.filter((x) => x !== jid))
    const { error } = await supabase.from('participaciones').delete().eq('partido_id', id).eq('jugador_id', jid)
    setBusy(false)
    if (error) return aviso(error.message, 'error')
    cargar(true)
  }

  const editarDatos = () => setEditDatos({ hor: desdePartido(p), lugar: p.lugar || '' })
  const guardarDatos = async () => {
    if (!editDatos || !editDatos.hor.fecha) return
    const t = aTimestamps(editDatos.hor)
    let r: any = await supabase.from('partidos')
      .update({ fecha: t.fecha, fecha_fin: t.fecha_fin, lugar: editDatos.lugar.trim() || null }).eq('id', id)
    if (r.error && /fecha_fin/.test(r.error.message)) {
      r = await supabase.from('partidos').update({ fecha: t.fecha, lugar: editDatos.lugar.trim() || null }).eq('id', id)
    }
    if (r.error) return aviso(r.error.message, 'error')
    setEditDatos(null)
    cargar()
  }

  const borrar = async () => {
    if (!(await confirmar('¿Borrar este partido y todo lo asociado? No se puede deshacer.', { si: 'Borrar', peligro: true }))) return
    const { error } = await supabase.from('partidos').delete().eq('id', id)
    if (error) return aviso(error.message, 'error')
    invalidar('ranking')
    onBack()
  }

  // ---------- cerrar la votación antes de las 24 h (admin) ----------
  const cerrarVotacion = async () => {
    const votaron = new Set((votosP?.votos || []).map((v) => v.votante_id)).size
    if (!(await confirmar(`¿Cerrar ya la votación?${votosP ? ` Han votado ${votaron} de ${part.filter((x) => !perfilDe(x.jugador_id)?.es_externo).length}.` : ''} Se calcula el MVP y se avisa a todos.`, { si: 'Cerrar votación' }))) return
    setBusy(true)
    const { error } = await supabase.rpc('cerrar_votacion', { p_partido: id })
    setBusy(false)
    if (error) return aviso(/cerrar_votacion/.test(error.message) ? 'Falta ejecutar en Supabase el script 19_avisos.sql' : error.message, 'error')
    invalidar('ranking')
    aviso('✅ Votación cerrada', 'ok')
    cargar()
  }

  // ---------- externo nuevo desde la convocatoria ----------
  const anadirExterno = async (e: any) => {
    e.preventDefault()
    const nombreExt = nuevoExt.trim()
    if (!nombreExt || busy) return
    setBusy(true)
    const ins = await supabase.from('perfiles').insert({ nombre: nombreExt, es_externo: true }).select('id').single()
    if (ins.error) { setBusy(false); return aviso(ins.error.message, 'error') }
    await supabase.from('convocatorias').upsert(
      { partido_id: id, jugador_id: ins.data.id, respuesta: 'voy', updated_at: new Date().toISOString() },
      { onConflict: 'partido_id,jugador_id' }
    )
    const fallo = calidadExt ? await guardarCalidad(ins.data.id, calidadExt) : null
    nombreDe.current[ins.data.id] = nombreExt
    setNuevoExt(''); setCalidadExt('')
    invalidar('perfiles')
    if (fallo) aviso(`${nombreExt} está apuntado, pero no se ha guardado su calidad. Pónsela en Plantilla › Lista › ⋯`, 'error')
    else aviso(`✅ ${nombreExt} añadido y apuntado`, 'ok')
    await cargarPerfilesYConv()
    setBusy(false)
  }

  // Tras crear un externo: se recargan los nombres y, si los equipos están hechos, entra en uno
  const cargarPerfilesYConv = async () => {
    const pf = await perfilesActivos()
    if (pf.data) setPerfiles(pf.data)
    await cargarNotas()
    await recargarConv()
  }

  // Cambiar la calidad de un externo que ya está en el partido
  const cambiarCalidad = async (jid: string, v: string) => {
    vibra(8)
    const antes = calidades[jid] ?? ''
    setCalidades((c) => ({ ...c, [jid]: v }))
    const fallo = await guardarCalidad(jid, v)
    if (fallo) { setCalidades((c) => ({ ...c, [jid]: antes })); return aviso(fallo, 'error') }
    await cargarNotas()
    aviso(part.length || borrador ? '✅ Calidad guardada. Los equipos ya hechos no cambian solos' : '✅ Calidad guardada', 'ok')
  }

  // ---------- imagen para compartir ----------
  const imagen = async () => {
    setHaciendoImg(true)
    const eq = (letra: Eq) => ({
      nombre: nombreEquipo(letra, colorDe(letra)),
      hex: color(colorDe(letra))?.hex || null,
      jugadores: idsGuardados(letra).map((jid) => ({ nombre: nombre(jid), g: golesDe(jid, 'gol'), a: golesDe(jid, 'asistencia') })),
    })
    try {
      await compartirImagen({
        modo: jugado && p.goles_a != null ? 'resultado' : 'equipos',
        fecha: horario(p, true).replace(/^./, (x: string) => x.toUpperCase()),
        lugar: p.lugar,
        a: eq('A'), b: eq('B'),
        golesA: p.goles_a, golesB: p.goles_b,
        mvp: mvp.length ? mvp.filter((m) => m.num_votos === mvp[0].num_votos).map((m) => nombre(m.jugador_id)).join(' y ') : null,
      }, `gummi-${p.id}.png`)
    } catch (e: any) { aviso(e?.message || 'No se pudo crear la imagen', 'error') }
    setHaciendoImg(false)
  }

  // ---------- compartir ----------
  const textoCompartir = () => {
    const cab = `⚽ Partido · ${horario(p, true)}${p.lugar ? ' · ' + p.lugar : ''}`
    const lista = (ids: string[]) => ids.map(nombre).join(', ')
    if (jugado && p.goles_a != null) {
      const goleadores = Object.entries(eventos.reduce((m: any, e: any) => {
        if (e.tipo === 'gol') m[e.jugador_id] = (m[e.jugador_id] || 0) + 1
        return m
      }, {})).map(([j, n]: any) => `${nombre(j)}${n > 1 ? ' ×' + n : ''}`)
        .concat([...new Set(propias || [])].map((j) => { const n = (propias || []).filter((x) => x === j).length; return `${nombre(j)} (p.p.${n > 1 ? ' ×' + n : ''})` }))
        .join(', ')
      return `${cab}\n🏁 ${nombreEquipo('A', p.color_a)} ${p.goles_a} – ${p.goles_b} ${nombreEquipo('B', p.color_b)}${goleadores ? '\n⚽ ' + goleadores : ''}${p.votacion_hasta && new Date(p.votacion_hasta).getTime() > Date.now() ? '\n🗳️ ¡Votación abierta 24 h!' : ''}`
    }
    if (part.length > 0) {
      const eqTxt = (eq: Eq) => `${color(colorDe(eq))?.emoji || (eq === 'A' ? '🅰️' : '🅱️')} ${nombreEquipo(eq, colorDe(eq))}: ${lista(idsGuardados(eq))}`
      return `${cab}\n${eqTxt('A')}\n${eqTxt('B')}`
    }
    const van = confirmados.map((j) => j.apodo || j.nombre)
    const dudan = jugadoresP.filter((j) => respDe(j.id) === 'duda').map((j) => j.apodo || j.nombre)
    const res = reservas.map((jid) => nombre(jid))
    return `${cab}\n✅ Van (${van.length}/${plazas}): ${van.join(', ') || 'nadie todavía'}${res.length ? `\n🕓 Reservas: ${res.join(', ')}` : ''}${dudan.length ? `\n🤔 Dudan: ${dudan.join(', ')}` : ''}\n¿Te apuntas?`
  }

  // ---------- pintado ----------
  const puedeEditarEquipos = admin && (p.estado === 'convocatoria' || p.estado === 'equipos')
  const mostrarEditor = admin && part.length > 0 && (p.estado === 'equipos' || (p.estado === 'jugado' && editando))
  const jugado = p.estado === 'jugado' || p.estado === 'cerrado'

  const renderEquipo = (letra: Eq, ids: string[], editable: boolean) => (
    <div className={'card equipo eq-' + letra} key={letra} style={color(colorDe(letra)) ? { ['--eq' as any]: color(colorDe(letra))!.ui } : undefined}>
      <div className="equipo-cab">
        <b>{color(colorDe(letra)) && <span className="camiseta" style={{ ['--m' as any]: color(colorDe(letra))!.hex }} />}{nombreEquipo(letra, colorDe(letra))}</b>
        <span className="mut">{ids.length}{admin && !jugado ? ` · ${media(ids)}` : ''}</span>
      </div>
      {ids.map((jid) => {
        const g = jugado ? golesDe(jid, 'gol') : 0
        const a = jugado ? golesDe(jid, 'asistencia') : 0
        const pp = jugado ? (propias || []).filter((x) => x === jid).length : 0
        return (
          <div key={jid} className={'eq-jug' + (editable ? ' movible' : '') + (jid === yo.id ? ' yo' : '')} onClick={editable ? () => mover(jid) : undefined}>
            <Avatar p={perfilDe(jid)} size={26} />
            <span className="eq-nombre">{esPorteroEn(jid) && <span title="Portero">🧤 </span>}{nombre(jid)}</span>
            <span className="mut eq-dato">
              {admin && !jugado && (notas[jid]?.nota != null ? Math.round(Number(notas[jid].nota)) : '–')}
              {g > 0 && `⚽${g > 1 ? g : ''}`}
              {a > 0 && ` 🅰️${a > 1 ? a : ''}`}
              {pp > 0 && <span className="eq-propia" title="Gol en propia"> ⚽p.p.{pp > 1 ? '×' + pp : ''}</span>}
              {jugado && esPorteroEn(jid) && (part.find((y) => y.jugador_id === jid)?.paradas || 0) > 0 && ` 🧤${part.find((y) => y.jugador_id === jid)!.paradas}`}
            </span>
          </div>
        )
      })}
      {ids.length === 0 && <div className="mut">Nadie</div>}
    </div>
  )
  const idsGuardados = (eq: Eq) => part.filter((x) => x.equipo === eq).map((x) => x.jugador_id)
  const idsBorrador = (eq: Eq) =>
    Object.keys(borrador || {}).filter((k) => (borrador as any)[k] === eq)

  const proximo = !jugado && new Date(p.fecha_fin || p.fecha).getTime() > Date.now()
  // En la lista del admin solo salen los externos de este partido; los demás, en el desplegable para añadirlos
  const enPartido = (j: any) => !!respDe(j.id) || part.some((x) => x.jugador_id === j.id)
  const externosLibres = jugadoresP.filter((j) => j.es_externo && !enPartido(j))
    .sort((x, y) => (x.apodo || x.nombre).localeCompare(y.apodo || y.nombre, 'es'))
  const sinResponder = jugadoresP.filter((j) => !respDe(j.id) && !j.es_externo)
  const miResp = respDe(yo.id)

  return (
    <>
      <div className="row barra-detalle">
        <button className="sec mini" onClick={onBack}>← Volver</button>
        <span className={'tag estado-' + p.estado}>{ESTADOS[p.estado]}</span>
        <span className="f1" />
        {proximo && <button className="sec mini ico" onClick={() => anadirCalendario(p)} aria-label="Añadir al calendario" title="Añadir al calendario">🗓️</button>}
        {part.length > 0 && <button className="sec mini ico" disabled={haciendoImg} onClick={imagen} aria-label="Compartir imagen" title="Compartir imagen">🖼️</button>}
        <button className="sec mini ico" onClick={() => compartir(textoCompartir())} aria-label="Compartir texto" title="Compartir por WhatsApp">📤</button>
      </div>
      <h2 className="titulo-partido">{horario(p, true)}</h2>
      <div className="mut">
        📍 {p.lugar || 'Lugar por confirmar'}
        {admin && !editDatos && <button className="sec mini" style={{ marginLeft: 10 }} onClick={editarDatos}>Editar</button>}
      </div>
      {admin && editDatos && (
        <div className="card">
          <HorarioPicker valor={editDatos.hor} onChange={(hor) => setEditDatos({ ...editDatos, hor })} />
          <input className="mt8" placeholder="Lugar" value={editDatos.lugar} onChange={(e) => setEditDatos({ ...editDatos, lugar: e.target.value })} />
          <div className="row mt8">
            <button onClick={guardarDatos}>Guardar</button>
            <button className="sec" onClick={() => setEditDatos(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {/* ---- Mi respuesta (jugadores) ---- */}
      {!admin && !yo.es_entrenador && p.estado === 'convocatoria' && (
        <>
        <div className="respuesta mt14">
          {[['voy', 'Voy', '✅'], ['duda', 'Duda', '🤔'], ['no_voy', 'No voy', '❌']].map(([v, t, ic]) => (
            <button key={v} className={miResp === v ? 'sel' : 'sec'} onClick={() => setResp(yo.id, v)} aria-pressed={miResp === v}>
              <span>{ic}</span>{t}
            </button>
          ))}
        </div>
        {reservaDe(yo.id) >= 0 && <div className="aviso reserva-aviso">🕓 Estás de <b>reserva nº {reservaDe(yo.id) + 1}</b>. Si alguien se borra, entras tú y te avisamos.</div>}
        </>
      )}

      {puedeEditarEquipos && !borrador && !modoEq && !draftActivo && (
        <button className="gen-equipos" onClick={() => (confirmados.length < 2 ? aviso('Hacen falta al menos 2 jugadores con "Voy".') : (vibra(10), setModoEq('elegir'), irAEquipos()))}>
          ⚡ {part.length > 0 ? 'Rehacer equipos' : 'Hacer equipos'}
          <span>{confirmados.length} {confirmados.length === 1 ? 'jugador va' : 'jugadores van'}{confirmados.length < 2 ? ' · marca antes quién va, más abajo' : ''}{reservas.length ? ` · ${reservas.length} de reserva` : ''}</span>
        </button>
      )}

      {jugado && p.goles_a != null && (
        <div className="marcador">
          <div className="marcador-eq" style={color(p.color_a) ? { ['--eq' as any]: color(p.color_a)!.ui } : undefined}>{color(p.color_a) ? <><span className="camiseta grande" style={{ ['--m' as any]: color(p.color_a)!.hex }} /><b className="pequeno">{color(p.color_a)!.plural}</b></> : <><span className="mut">Equipo</span><b>A</b></>}</div>
          <div className="marcador-num">{p.goles_a}<i>–</i>{p.goles_b}</div>
          <div className="marcador-eq" style={color(p.color_b) ? { ['--eq' as any]: color(p.color_b)!.ui } : undefined}>{color(p.color_b) ? <><span className="camiseta grande" style={{ ['--m' as any]: color(p.color_b)!.hex }} /><b className="pequeno">{color(p.color_b)!.plural}</b></> : <><span className="mut">Equipo</span><b>B</b></>}</div>
        </div>
      )}

      {jugado && p.goles_a != null && <button className="sec w100 my10" onClick={() => setVerResumen(true)}>📲 Resumen para el grupo</button>}
      {verResumen && <ResumenPartido id={id} onCerrar={() => setVerResumen(false)} />}

      {jugado && mvp.length > 0 && (
        <div className="card mvp">
          <span className="mvp-corona">👑</span>
          <span className="f1">
            <div className="mut">MVP del partido</div>
            <b>{mvp.filter((m) => m.num_votos === mvp[0].num_votos).map((m) => nombre(m.jugador_id)).join(' y ')}</b>
          </span>
          <span className="mut">{mvp[0].num_votos} {mvp[0].num_votos === 1 ? 'voto' : 'votos'}</span>
        </div>
      )}
      {/* Recuento del MVP: cuántos votos sacó cada uno (sin decir quién votó a quién) */}
      {jugado && mvp.length > 1 && (
        <details className="card mvp-recuento">
          <summary>📊 Recuento del MVP <span className="mut">· {mvp.reduce((s, m) => s + m.num_votos, 0)} votos</span></summary>
          {mvp.slice(0, 4).map((m) => (
            <div key={m.jugador_id} className={'mvp-barra' + (m.num_votos === mvp[0].num_votos ? ' gana' : '') + (m.jugador_id === yo.id ? ' yo' : '')}>
              <span className="conv-nombre"><Avatar p={perfilDe(m.jugador_id)} size={24} /><span>{nombre(m.jugador_id)}</span></span>
              <span className="mvp-barra-fondo"><span style={{ width: `${(100 * m.num_votos) / mvp[0].num_votos}%` }} /></span>
              <b>{m.num_votos}</b>
            </div>
          ))}
        </details>
      )}
      {jugado && p.votacion_hasta && new Date(p.votacion_hasta).getTime() > Date.now() && (
        <div className="aviso">🗳️ Votación abierta hasta el {new Date(p.votacion_hasta).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.
          {onVotar && (part.some((x) => x.jugador_id === yo.id) || entrenadores.includes(yo.id)) && <button className="w100 mt8" onClick={onVotar}>Votar o cambiar mi voto</button>}
          {admin && <button className="sec mini w100 mt8" disabled={busy} onClick={cerrarVotacion}>🔒 Cerrar la votación ya (sale el MVP)</button>}
        </div>
      )}

      {/* ---- Votos del partido (solo admin) ---- */}
      {admin && votosP && (
        <details className="card votos-admin" open>
          <summary>🔒 Votos del partido <span className="mut">· solo los ves tú</span></summary>
          {!votosP.permitido ? (
            <p className="mut">Tienes desactivado ver quién vota a quién. Actívalo en Perfil › 🔧 admin › Votaciones.</p>
          ) : votosP.votos.length === 0 && votosP.mvp.length === 0 ? (
            <p className="mut">Todavía no ha votado nadie.</p>
          ) : (
            <>
              <div className="mut fs12 my4">
                Han votado {new Set(votosP.votos.map((v) => v.votante_id)).size} de {part.filter((x) => !perfilDe(x.jugador_id)?.es_externo).length}
              </div>
              {part
                .map((x) => {
                  const recibidos = votosP.votos.filter((v) => v.votado_id === x.jugador_id)
                  const media = recibidos.length ? recibidos.reduce((s, v) => s + Number(v.nota), 0) / recibidos.length : null
                  return { jid: x.jugador_id, recibidos, media }
                })
                .filter((x) => x.recibidos.length > 0)
                .sort((a, b) => (b.media ?? -1) - (a.media ?? -1))
                .map(({ jid, recibidos, media }) => (
                  <div key={jid} className="voto-admin">
                    <span className="conv-nombre"><Avatar p={perfilDe(jid)} size={26} /><span>{nombre(jid)}</span></span>
                    <span className="voto-admin-media">{media !== null ? decimales(media, 1) : '–'}<small>{recibidos.length} {recibidos.length === 1 ? 'voto' : 'votos'}</small></span>
                    {recibidos.length > 0 && (
                      <div className="voto-admin-lista">
                        {recibidos.sort((a, b) => Number(b.nota) - Number(a.nota)).map((v) => (
                          <span key={v.votante_id} className="voto-chip" style={{ ['--c' as any]: `hsl(${Number(v.nota) * 12} 75% 55%)` }}>
                            {nombre(v.votante_id)} <b>{Number(v.nota)}</b>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              {votosP.mvp.length > 0 && (
                <div className="mt14">
                  <b>👑 Votos al MVP</b>
                  {Object.entries(votosP.mvp.reduce((m: any, v: any) => { (m[v.votado_id] ||= []).push(v.votante_id); return m }, {}))
                    .sort((a: any, b: any) => b[1].length - a[1].length)
                    .map(([jid, quienes]: any) => (
                      <div key={jid} className="mut fs12 my4"><b className="txt">{nombre(jid)}</b> · {quienes.length} ({quienes.map(nombre).join(', ')})</div>
                    ))}
                </div>
              )}
            </>
          )}
        </details>
      )}

      {/* ---- Foto del equipo ganador ---- */}
      {jugado && <FotoPartido p={p} admin={admin} onCambio={() => cargar(tocado)} />}

      {/* ---- Equipos ---- */}
      <div id="equipos" style={{ scrollMarginTop: 70 }} />
      {modoEq === 'elegir' && (
        <div className="card modos-eq">
          <div className="row"><b className="f1">¿Cómo hacemos los equipos?</b><button className="sec mini" onClick={() => setModoEq(null)}>Cerrar</button></div>
          <button className="modo-eq" onClick={() => empezarEquipos('auto')}><span>⚡</span><b>Automático</b><small>Los iguala la app por medias y posiciones. Luego puedes mover a quien quieras.</small></button>
          <button className="modo-eq" onClick={() => empezarEquipos('mano')}><span>✋</span><b>A mano</b><small>Los haces tú, viendo cómo de igualados quedan.</small></button>
          <button className="modo-eq" onClick={() => empezarEquipos('capitanes')}><span>👑</span><b>Capitanes</b><small>Salen 2 capitanes al azar con media parecida y eligen por turnos.</small></button>
        </div>
      )}
      {(modoEq === 'mano' || modoEq === 'capitanes') && (() => {
        const eqs: [{ nombre: string; ui?: string }, { nombre: string; ui?: string }] = [
          { nombre: nombreEquipo('A', colorDe('A')), ui: color(colorDe('A'))?.ui },
          { nombre: nombreEquipo('B', colorDe('B')), ui: color(colorDe('B'))?.ui },
        ]
        const props = { jugadores: confirmados, mediaDe, equipos: eqs, onListo: equiposListos, onCancelar: () => { setModoEq(null); setColores(null) } }
        return modoEq === 'mano' ? <EquiposAMano {...props} /> : <EquiposCapitanes {...props} onRemoto={empezarDraft} />
      })()}
      {draftActivo && !modoEq && (
        <DraftEnVivo partido={id} yo={yo} admin={admin} perfiles={perfiles} mediaDe={mediaDe}
          equipos={[
            { nombre: nombreEquipo('A', colorDe('A')), ui: color(colorDe('A'))?.ui },
            { nombre: nombreEquipo('B', colorDe('B')), ui: color(colorDe('B'))?.ui },
          ]}
          onCambio={() => { invalidar(); cargar() }} />
      )}
      {(borrador || part.length > 0) && !modoEq && !draftActivo && <h2>Equipos</h2>}
      {modoEq || draftActivo ? null : borrador ? (
        <>
          <p className="mut">Toca un jugador para pasarlo al otro equipo.</p>
          <div className="equipos-grid">
            {renderEquipo('A', idsBorrador('A'), true)}
            {renderEquipo('B', idsBorrador('B'), true)}
          </div>
          {selectorColores()}
          <div className="grid3">
            <button className="sec" onClick={generar}>🔀 Otra</button>
            <button className="sec" onClick={() => { setBorrador(null); setColores(null) }}>Cancelar</button>
            <button disabled={busy} onClick={guardarEquipos}>Guardar</button>
          </div>
        </>
      ) : part.length > 0 ? (
        <>
          <div className="equipos-grid">
            {renderEquipo('A', idsGuardados('A'), false)}
            {renderEquipo('B', idsGuardados('B'), false)}
          </div>
          {puedeEditarEquipos && !busy && !ajustando && sobran.length + faltan.length > 0 && (
            <div className="aviso eq-descuadre">
              <span>⚠️ Los equipos no cuadran con la convocatoria.{sobran.length > 0 && <> <b>{sobran.map(nombre).join(', ')}</b> ya no {sobran.length > 1 ? 'vienen' : 'viene'}.</>}{faltan.length > 0 && <> <b>{faltan.map(nombre).join(', ')}</b> no {faltan.length > 1 ? 'tienen' : 'tiene'} equipo.</>}</span>
              <button disabled={busy} onClick={async () => { setBusy(true); await aplicarCambios(sobran, faltan); setBusy(false) }}>🔁 Ponerlos al día</button>
            </div>
          )}
          {puedeEditarEquipos && <button className="sec editar-equipos" onClick={editarEquipos}>✏️ Editar equipos</button>}
          {admin && p.estado !== 'cerrado' && selectorColores()}
        </>
      ) : (
        !puedeEditarEquipos && (p.estado === 'convocatoria') && <p className="mut mt14">Los equipos se harán cuando se cierre la convocatoria.</p>
      )}

      {/* ---- Convocatoria ---- */}
      {(p.estado === 'convocatoria' || p.estado === 'equipos') && (
        <>
          <h2>Convocatoria · {confirmados.length}/{plazas}</h2>
          {!admin && (
            <div className="card">
              {[['voy', '✅ Van'], ['reserva', '🕓 Reservas (por orden)'], ['duda', '🤔 Dudan'], ['no_voy', '❌ No van']].map(([r, t]) => {
                const lista = r === 'voy' ? confirmados : r === 'reserva' ? (reservas.map((jid) => perfilDe(jid)).filter(Boolean) as any[]) : jugadoresP.filter((j) => respDe(j.id) === r)
                if (!lista.length) return null
                return (
                  <div key={r} className="conv-grupo">
                    <div className="mut">{t} ({lista.length})</div>
                    <div className="conv-lista">
                      {lista.map((j) => (
                        <span key={j.id} className={'conv-jug' + (j.id === yo.id ? ' yo' : '')}><Avatar p={j} size={22} />{r === 'reserva' ? `${reservaDe(j.id) + 1}. ` : ''}{j.apodo || j.nombre}</span>
                      ))}
                    </div>
                  </div>
                )
              })}
              {sinResponder.length > 0 && (
                <div className="conv-grupo">
                  <div className="mut">⏳ Sin responder ({sinResponder.length})</div>
                  <div className="mut fs12">{sinResponder.map((j) => j.apodo || j.nombre).join(', ')}</div>
                </div>
              )}
            </div>
          )}
          {admin && (
            <div className="card conv-admin-card">
              <p className="mut mt0">Marca la respuesta de cada uno (vuelve a tocar para quitarla).</p>
              {jugadoresP.filter((j) => !j.es_externo || enPartido(j)).map((j) => {
                const r = respDe(j.id)
                return (
                  <div key={j.id} className={'fila conv-admin' + (j.es_externo ? ' ext' : '')}>
                    <span className="conv-nombre">
                      <Avatar p={j} size={26} />
                      <span>{j.apodo || j.nombre}</span>
                      {j.es_externo && <span className="tag">externo</span>}
                      {reservaDe(j.id) >= 0 && <span className="tag tag-reserva" title="Reserva">R{reservaDe(j.id) + 1}</span>}
                    </span>
                    {j.es_externo && <Calidad de={j.apodo || j.nombre} valor={calidades[j.id] ?? ''} onCambio={(v) => cambiarCalidad(j.id, v)} />}
                    <span className="seg">
                      {[['voy', '✅'], ['duda', '🤔'], ['no_voy', '❌']].map(([v, ic]) => (
                        <button key={v} className={r === v ? 'on' : ''} onClick={() => setResp(j.id, r === v ? '' : v)} aria-pressed={r === v} aria-label={`${j.apodo || j.nombre}: ${v === 'voy' ? 'va' : v === 'duda' ? 'duda' : 'no va'}`}>{ic}</button>
                      ))}
                    </span>
                  </div>
                )
              })}
              {externosLibres.length > 0 && (
                <select className="externo-previo" value="" disabled={busy} onChange={(e) => { if (e.target.value) setResp(e.target.value, 'voy') }} aria-label="Añadir un externo que ya tienes">
                  <option value="">＋ Externo de otras veces ({externosLibres.length})</option>
                  {externosLibres.map((j) => <option key={j.id} value={j.id}>{j.apodo || j.nombre}{calidades[j.id] ? ` · ${calidades[j.id].replace('.', ',')}` : ''}</option>)}
                </select>
              )}
              {/* Invitado sin cuenta: se crea como externo y queda apuntado a este partido */}
              <form className="externo-nuevo" onSubmit={anadirExterno}>
                <input placeholder="＋ Externo nuevo (nombre)" value={nuevoExt} onChange={(e) => setNuevoExt(e.target.value)} aria-label="Nombre del externo" />
                <Calidad valor={calidadExt} onCambio={setCalidadExt} />
                <button type="submit" disabled={!nuevoExt.trim() || busy}>Añadir</button>
              </form>
              <p className="mut fs12 mb0">La calidad (1-10) sirve para igualar los equipos y solo la veis tú y, durante un draft, los capitanes; si no la pones, cuenta como un 5. Un externo no necesita cuenta: se guardan sus partidos y, si un día se la creas, lo vinculas desde Plantilla y conserva todo.</p>
            </div>
          )}
        </>
      )}

      {/* ---- Resultado, goles y asistencias ---- */}
      {mostrarEditor && (
        <>
          <h2>Goles y asistencias</h2>
          <p className="mut">Apúntalos después del partido. El marcador se suma solo.</p>
          <div className="card editor-equipos">
            {(['A', 'B'] as Eq[]).map((eq) => (
              <div key={eq} className="editor-col">
                <div className="mut editor-eq">{nombreEquipo(eq, colorDe(eq))}</div>
                {part.filter((x) => x.equipo === eq).map((x) => {
                  const c = cont[x.jugador_id] || { g: 0, a: 0, p: 0 }
                  const por = esPorteroEn(x.jugador_id)
                  return (
                    <div key={x.jugador_id} className="fila editor-fila">
                      <span className="conv-nombre"><Avatar p={perfilDe(x.jugador_id)} size={24} /><span>{por && '🧤 '}{nombre(x.jugador_id)}</span>
                        <button className="sec mini ico editor-quitar" disabled={busy} onClick={() => quitarDelEquipo(x.jugador_id)} aria-label={`Quitar a ${nombre(x.jugador_id)}`}>✕</button>
                      </span>
                      <span className="contador">
                        <button className="sec" onClick={() => ajustar(x.jugador_id, 'g', -1)} disabled={!c.g} aria-label="Quitar gol">−</button>
                        <span className={c.g ? 'on' : ''}>⚽{c.g}</span>
                        <button className="sec" onClick={() => { vibra(8); ajustar(x.jugador_id, 'g', 1) }} aria-label="Sumar gol">+</button>
                      </span>
                      <span className="contador">
                        <button className="sec" onClick={() => ajustar(x.jugador_id, 'a', -1)} disabled={!c.a} aria-label="Quitar asistencia">−</button>
                        <span className={c.a ? 'on' : ''}>🅰️{c.a}</span>
                        <button className="sec" onClick={() => { vibra(8); ajustar(x.jugador_id, 'a', 1) }} aria-label="Sumar asistencia">+</button>
                      </span>
                      {por && (
                        <span className="contador contador-paradas">
                          <button className="sec" onClick={() => ajustar(x.jugador_id, 'p', -1)} disabled={!c.p} aria-label="Quitar parada">−</button>
                          <span className={c.p ? 'on' : ''}>🧤{c.p}</span>
                          <button className="sec" onClick={() => { vibra(8); ajustar(x.jugador_id, 'p', 1) }} aria-label="Sumar parada">+</button>
                        </span>
                      )}
                    </div>
                  )
                })}
                {propias !== null && (() => {
                  const delEq = part.filter((x) => x.equipo === eq).map((x) => x.jugador_id)
                  const mias = propiasEd.map((jid, i) => ({ jid, i })).filter((x) => delEq.includes(x.jid))
                  return (
                    <div className="propias">
                      {mias.map(({ jid, i }) => (
                        <span key={i} className="propia-chip">⚽ p.p. {nombre(jid)}
                          <button className="sec mini ico" disabled={busy} onClick={() => { setPropiasEd((l) => l.filter((_, k) => k !== i)); sumarRival(eq, -1) }} aria-label={`Quitar gol en propia de ${nombre(jid)}`}>✕</button>
                        </span>
                      ))}
                      <select className="editor-anadir" value="" disabled={busy} onChange={(e) => { if (e.target.value) { vibra(8); setPropiasEd((l) => [...l, e.target.value]); sumarRival(eq, 1) } }} aria-label="Apuntar gol en propia">
                        <option value="">＋ Gol en propia de…</option>
                        {delEq.map((jid) => <option key={jid} value={jid}>{nombre(jid)}</option>)}
                      </select>
                    </div>
                  )
                })()}
                {(() => {
                  const fuera = jugadoresP.filter((j) => !part.some((x) => x.jugador_id === j.id))
                  if (!fuera.length) return null
                  const van = fuera.filter((j) => respDe(j.id) === 'voy')
                  const resto = fuera.filter((j) => respDe(j.id) !== 'voy')
                  return (
                    <select className="editor-anadir" value="" disabled={busy} onChange={(e) => anadirAlEquipo(e.target.value, eq)} aria-label={`Añadir jugador a ${nombreEquipo(eq, colorDe(eq))}`}>
                      <option value="">＋ Añadir a {nombreEquipo(eq, colorDe(eq)).toLowerCase()}…</option>
                      {van.length > 0 && <optgroup label="Apuntados sin equipo">{van.map((j) => <option key={j.id} value={j.id}>{j.apodo || j.nombre}</option>)}</optgroup>}
                      <optgroup label="Resto de la plantilla">{resto.map((j) => <option key={j.id} value={j.id}>{j.apodo || j.nombre}{j.es_externo ? ' (externo)' : ''}</option>)}</optgroup>
                    </select>
                  )
                })()}
              </div>
            ))}
          </div>
          <div className="marcador editable">
            <div className="marcador-eq" style={color(p.color_a) ? { ['--eq' as any]: color(p.color_a)!.ui } : undefined}>{color(p.color_a) ? <><span className="camiseta grande" style={{ ['--m' as any]: color(p.color_a)!.hex }} /><b className="pequeno">{color(p.color_a)!.plural}</b></> : <><span className="mut">Equipo</span><b>A</b></>}</div>
            <div className="marcador-num">
              <input type="number" inputMode="numeric" min={0} value={ga} onChange={(e) => { setTocado(true); setManual(true); setGa(e.target.value) }} aria-label="Goles equipo A" />
              <i>–</i>
              <input type="number" inputMode="numeric" min={0} value={gb} onChange={(e) => { setTocado(true); setManual(true); setGb(e.target.value) }} aria-label="Goles equipo B" />
            </div>
            <div className="marcador-eq" style={color(p.color_b) ? { ['--eq' as any]: color(p.color_b)!.ui } : undefined}>{color(p.color_b) ? <><span className="camiseta grande" style={{ ['--m' as any]: color(p.color_b)!.hex }} /><b className="pequeno">{color(p.color_b)!.plural}</b></> : <><span className="mut">Equipo</span><b>B</b></>}</div>
          </div>
          <p className="mut">Los goles en propia se suman solos al otro equipo. Si algo no cuadra, puedes corregir el marcador a mano.</p>
          <div className="row">
            {editando && <button className="sec" onClick={() => { setEditando(false); cargar() }}>Cancelar</button>}
            <button className="f1" disabled={busy} onClick={guardarResultado}>
              {p.estado === 'jugado' ? 'Guardar cambios' : '🏁 Guardar y cerrar partido'}
            </button>
          </div>
        </>
      )}

      {admin && p.estado === 'jugado' && !editando && part.length > 0 && (
        <button className="sec w100 mt14" onClick={() => setEditando(true)}>✏️ Editar resultado y goles</button>
      )}

      {/* ---- Entrenadores invitados (votan sin jugar ni ocupar plaza) ---- */}
      {(entrenadores.length > 0 || (admin && perfiles.some((j) => j.es_entrenador))) && (
        <div className="card mt14">
          <b>📋 Entrenador{entrenadores.length === 1 ? '' : 'es'} del partido</b>
          <div className="mut fs12">No juega{entrenadores.length === 1 ? '' : 'n'} ni ocupa{entrenadores.length === 1 ? '' : 'n'} plaza, pero puede{entrenadores.length === 1 ? '' : 'n'} votar a los que jueguen.</div>
          {entrenadores.map((eid) => (
            <div key={eid} className="fila mt6">
              <span className="conv-nombre"><Avatar p={perfilDe(eid)} size={24} /><span>{nombre(eid)}</span></span>
              {admin && <button className="sec mini ico" disabled={busy} onClick={() => quitarEntrenador(eid)} aria-label={`Quitar a ${nombre(eid)}`}>✕</button>}
            </div>
          ))}
          {admin && (() => {
            const libres = perfiles.filter((j) => j.es_entrenador && !entrenadores.includes(j.id))
            if (!libres.length) return null
            return (
              <select className="mt8" value="" disabled={busy} onChange={(e) => meterEntrenador(e.target.value)} aria-label="Meter entrenador">
                <option value="">＋ Meter entrenador en este partido…</option>
                {libres.map((j) => <option key={j.id} value={j.id}>{j.apodo || j.nombre}</option>)}
              </select>
            )
          })()}
        </div>
      )}

      {jugado && <Comentarios partidoId={id} yo={yo} perfiles={perfiles} />}

      {admin && (
        <button className="sec peligro w100 mt28" onClick={borrar}>🗑️ Borrar partido</button>
      )}
    </>
  )
}
