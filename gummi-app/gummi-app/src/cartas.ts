// Catálogo de cartas que se pueden conseguir (beta).
// Bases: se desbloquean al llegar a cierta media. Especiales: por hazañas o por jugar en ciertas fechas.
import { supabase } from './supabase'

export type DatosCartas = {
  media: number | null
  partidos: number
  goles: number
  asistencias: number
  mvps: number
  victorias: number
  maxGolesPartido: number
  maxRacha: number
  maxInvicto: number // partidos seguidos sin perder
  colores: number
  golEnDiciembre: boolean
  golHalloween: boolean
  mvpHalloween: boolean
  jugadorDelMes: boolean
  partidosDiciembre: number
  jugoAnoNuevo: boolean
  jugoHalloween: boolean
  jugoInvierno: boolean
  jugoVerano: boolean
  onceIdeal?: number // veces en el once ideal (script 49)
  cartas?: number // cartas conseguidas (sin contar la de Coleccionista)
  tengo?: Set<string> // cartas que Supabase dice que tiene (script 29); si no hay, se calcula aquí
}

export type DefCarta = {
  id: string
  nombre: string
  grupo: 'base' | 'especial' | 'tienda'
  emoji?: string
  claro?: boolean // fondo claro: texto oscuro
  como: string
  progreso: (d: DatosCartas) => [number, number] // [llevas, necesitas]
  // Texto bajo la barra (si no, "llevas/necesitas"). Para las de un solo partido o seguidas
  etiqueta?: (llevas: number) => string
}

const media = (min: number) => (d: DatosCartas): [number, number] => [Math.min(min, Math.round(d.media ?? 0)), min]
const si = (b: boolean): [number, number] => [b ? 1 : 0, 1]
const hasta = (n: number, v: number): [number, number] => [Math.min(n, v), n]

// Escalera por media: de la más sencilla a la más espectacular
const ESCALERA: [string, string, number, string?, boolean?][] = [
  ['cuero', 'Cuero', 35],
  ['fiesta', 'Fiesta', 42],
  ['cristal', 'Cristal', 48],
  ['carmesi', 'Carmesí', 52],
  ['plata', 'Plata', 55, '', true],
  ['rayo', 'Rayo', 60, '', true],
  ['oro', 'Oro', 65, '', true],
  ['sangre', 'Sangre', 68],
  ['cadenas', 'Desatado', 71],
  ['neon', 'Neón', 73],
  ['conference', 'Conference', 75],
  ['elite', 'Oro élite', 77],
  ['europa', 'Europa', 79],
  ['futuro', 'Futuro', 81],
  ['nextgen', 'Next gen', 83],
  ['galactica', 'Galáctica', 85],
  ['champions', 'Champions', 87],
  ['tormenta', 'Tormenta', 89],
  ['trofeo', 'Orejona', 91],
  ['toty', 'TOTY', 93],
  ['icono', 'Balón de Oro', 95],
]

// Rareza y época de las cartas de tienda (igual que en la tabla tienda_cartas del script 47)
export const RAREZA_CARTA: Record<string, { rareza: string; temporada?: string }> = {
  gallery: { rareza: 'comun' }, festival: { rareza: 'comun' },
  otwretro: { rareza: 'rara' }, prolive: { rareza: 'rara' }, uclestrella: { rareza: 'rara' },
  primehero: { rareza: 'epica' }, scream: { rareza: 'epica', temporada: 'halloween' },
  brasil: { rareza: 'legendaria' }, screamhero: { rareza: 'legendaria', temporada: 'halloween' },
  navidadverde: { rareza: 'gummi', temporada: 'navidad' }, halloweengotica: { rareza: 'gummi', temporada: 'halloween' },
}
const NOMBRE_RAREZA: Record<string, string> = { comun: 'Común', rara: 'Rara', epica: 'Épica', legendaria: 'Legendaria', gummi: 'Gummi' }
const tienda = (id: string, nombre: string, emoji: string, claro = false): DefCarta => {
  const r = RAREZA_CARTA[id]
  const epoca = r.temporada === 'navidad' ? ' · solo 1 dic – 6 ene' : r.temporada === 'halloween' ? ' · solo 15 oct – 5 nov' : ''
  return { id, nombre, grupo: 'tienda', emoji, claro, como: `Sale en el sobre de cartas · ${NOMBRE_RAREZA[r.rareza]}${epoca}`, progreso: () => [0, 1] }
}
const CARTAS_TIENDA: DefCarta[] = [
  tienda('gallery', 'Gallery Excellence', '🪟', true),
  tienda('festival', 'Festival of Football', '🎉'),
  tienda('otwretro', 'Retro neón', '📼'),
  tienda('prolive', 'Pro Live', '🔺'),
  tienda('uclestrella', 'Noche de Champions', '⭐'),
  tienda('primehero', 'Prime Hero', '🤍', true),
  tienda('scream', 'Ultimate Scream', '😱'),
  tienda('brasil', 'Jogo Bonito', '🇧🇷'),
  tienda('screamhero', 'Scream Hero', '👻'),
  tienda('navidadverde', 'Navidad dorada', '🎁'),
  tienda('halloweengotica', 'Noche gótica', '🦇'),
]

export const CARTAS: DefCarta[] = [
  { id: 'bronce', nombre: 'Bronce', grupo: 'base', claro: true, como: 'La tiene todo el mundo', progreso: () => [1, 1] },
  ...ESCALERA.map(([id, nombre, min, emoji, claro]): DefCarta => ({ id, nombre, grupo: 'base', emoji: emoji || undefined, claro, como: `Llega a media ${min}`, progreso: media(min) })),

  { id: 'doblete', nombre: 'Doblete', grupo: 'especial', como: 'Marca 2 goles en un mismo partido', progreso: (d) => si(d.maxGolesPartido >= 2) },
  { id: 'hattrick', nombre: 'Hat-trick', grupo: 'especial', como: 'Marca 3 goles en un mismo partido', progreso: (d) => si(d.maxGolesPartido >= 3) },
  { id: 'poker', nombre: 'Póker', grupo: 'especial', claro: true, como: 'Marca 4 goles en un mismo partido', progreso: (d) => si(d.maxGolesPartido >= 4) },
  { id: 'racha', nombre: 'Imparable', grupo: 'especial', como: 'Gana 5 partidos seguidos', progreso: (d) => hasta(5, d.maxRacha), etiqueta: (n) => `Tu mejor racha: ${n} victoria${n === 1 ? '' : 's'} seguida${n === 1 ? '' : 's'}` },
  { id: 'invicto', nombre: 'Invicto', grupo: 'especial', como: 'Juega 10 partidos seguidos sin perder', progreso: (d) => hasta(10, d.maxInvicto), etiqueta: (n) => `Tu mejor racha: ${n} sin perder` },
  { id: 'mvp', nombre: 'MVP', grupo: 'especial', como: 'Sé MVP de un partido', progreso: (d) => hasta(1, d.mvps) },
  { id: 'goleador', nombre: 'Goleador', grupo: 'especial', como: 'Marca 50 goles en la peña', progreso: (d) => hasta(50, d.goles) },
  { id: 'asistente', nombre: 'Asistente', grupo: 'especial', como: 'Da 30 asistencias', progreso: (d) => hasta(30, d.asistencias) },
  { id: 'veterano', nombre: 'Veterano', grupo: 'especial', como: 'Juega 50 partidos', progreso: (d) => hasta(50, d.partidos) },
  { id: 'fiel', nombre: 'Fiel', grupo: 'especial', emoji: '🛡️', como: 'Juega 25 partidos', progreso: (d) => hasta(25, d.partidos) },
  { id: 'onceideal10', nombre: 'Habitual del once', grupo: 'especial', emoji: '💎', como: 'Sal 10 veces en el once ideal', progreso: (d) => hasta(10, d.onceIdeal ?? 0), etiqueta: (n) => `Has salido ${n} ${n === 1 ? 'vez' : 'veces'}` },
  { id: 'onceideal', nombre: 'Once ideal', grupo: 'especial', emoji: '⭐', como: 'Sal 20 veces en el once ideal', progreso: (d) => hasta(20, d.onceIdeal ?? 0), etiqueta: (n) => `Has salido ${n} ${n === 1 ? 'vez' : 'veces'}` },
  { id: 'onceideal35', nombre: 'Leyenda del once', grupo: 'especial', emoji: '🔺', como: 'Sal 35 veces en el once ideal', progreso: (d) => hasta(35, d.onceIdeal ?? 0), etiqueta: (n) => `Has salido ${n} ${n === 1 ? 'vez' : 'veces'}` },
  { id: 'colores', nombre: 'Arcoíris', grupo: 'especial', claro: true, como: 'Juega con los 4 colores de camiseta', progreso: (d) => hasta(4, d.colores) },
  { id: 'navidad', nombre: 'Navidad', grupo: 'especial', emoji: '🎄', como: 'Marca un gol en un partido de diciembre', progreso: (d) => si(d.golEnDiciembre) },
  { id: 'espiritu', nombre: 'Espíritu navideño', grupo: 'especial', emoji: '🎅', claro: true, como: 'Juega 3 partidos en un mismo diciembre', progreso: (d) => hasta(3, d.partidosDiciembre) },
  { id: 'anonuevo', nombre: 'Año nuevo', grupo: 'especial', emoji: '🥂', como: 'Juega un partido del 1 al 7 de enero', progreso: (d) => si(d.jugoAnoNuevo) },
  { id: 'halloween', nombre: 'Halloween', grupo: 'especial', emoji: '🎃', como: 'Juega un partido entre el 25 de octubre y el 5 de noviembre', progreso: (d) => si(d.jugoHalloween) },
  { id: 'lunasangre', nombre: 'Luna de sangre', grupo: 'especial', emoji: '🌕', como: 'Marca un gol en un partido de Halloween (25 oct – 5 nov)', progreso: (d) => si(d.golHalloween) },
  { id: 'casaencantada', nombre: 'Casa encantada', grupo: 'especial', emoji: '🏚️', como: 'Sé MVP de un partido de Halloween (25 oct – 5 nov)', progreso: (d) => si(d.mvpHalloween) },
  { id: 'jugadormes', nombre: 'Jugador del mes', grupo: 'especial', como: 'Sé MVP de todos los partidos de un mes (mínimo 2)', progreso: (d) => si(d.jugadorDelMes) },
  { id: 'invierno', nombre: 'Invierno', grupo: 'especial', emoji: '❄️', como: 'Juega un partido en enero o febrero', progreso: (d) => si(d.jugoInvierno) },
  { id: 'verano', nombre: 'Verano', grupo: 'especial', emoji: '☀️', como: 'Juega un partido en julio o agosto', progreso: (d) => si(d.jugoVerano) },
  // Cartas que solo salen en el sobre de cartas de la tienda (script 47). De momento solo en el entorno de apuestas.
  ...CARTAS_TIENDA,
  { id: 'coleccionista', nombre: 'Judio', grupo: 'especial', emoji: '🕎', como: 'Consigue 45 cartas de la colección, solo para absolutos judios sionistas', progreso: (d) => hasta(45, d.cartas ?? 0) },
]

export const carta = (id?: string | null) => CARTAS.find((c) => c.id === id)
export const conseguida = (c: DefCarta, d: DatosCartas) => {
  if (c.id === 'bronce') return true // la tiene todo el mundo, también los entrenadores
  if (d.tengo) return d.tengo.has(c.id)
  const [a, b] = c.progreso(d)
  return a >= b
}

// Carta base que te toca por media (la más alta de la escalera que alcanzas)
export const basePorMedia = (m: number | null | undefined) => {
  if (m == null) return 'sin'
  let id = 'bronce'
  for (const [cid, , min] of ESCALERA) if (m >= min) id = cid
  return id
}

// Carta elegida (de momento se guarda en este móvil; en la versión final irá a Supabase)
const CLAVE = 'gummi-carta-'
export const cartaElegida = (id: string): string | null => { try { return localStorage.getItem(CLAVE + id) } catch { return null } }
export const elegirCarta = (id: string, c: string): Promise<void> => {
  try { localStorage.setItem(CLAVE + id, c) } catch { /* sin almacenamiento */ }
  try { window.dispatchEvent(new CustomEvent('gummi-carta', { detail: { id, carta: c } })) } catch { /* nada */ }
  // Si ya está el script 29, se guarda en Supabase para que la vean todos
  // (los entrenadores no tienen apuntada la de bronce: para ellos, volver a bronce es quitar la elegida)
  return Promise.resolve(supabase.rpc('equipar_carta', { p_carta: c }))
    .then((r) => (r.error && c === 'bronce' ? supabase.rpc('equipar_carta', { p_carta: null }) : null))
    .then(() => {}, () => {})
}

// Cartas de un jugador guardadas en Supabase (script 29). null si el script no está.
export async function cartasServidor(jugador: string): Promise<{ id: string; abierta: boolean }[] | null> {
  const r = await supabase.from('cartas_jugador').select('carta_id,abierta').eq('jugador_id', jugador)
  if (r.error) return null
  return (r.data || []).map((x: any) => ({ id: x.carta_id, abierta: x.abierta }))
}

// Todo lo necesario para saber qué cartas tiene un jugador
// Ganador(es) del MVP de un partido cerrado (se guarda en memoria: no cambia)
const mvpCache = new Map<number, Promise<string[]>>()
function mvpDe(partido: number): Promise<string[]> {
  if (!mvpCache.has(partido)) {
    mvpCache.set(partido, Promise.resolve(supabase.rpc('mvp_resultado', { p_partido: partido })).then((r: any) => {
      const filas: any[] = r.data || []
      const max = Math.max(0, ...filas.map((f) => f.num_votos))
      return max > 0 ? filas.filter((f) => f.num_votos === max).map((f) => f.jugador_id) : []
    }))
  }
  return mvpCache.get(partido)!
}

export async function datosCartas(jugador: string, stats: any, media: number | null): Promise<DatosCartas> {
  const [pa, ev, oi] = await Promise.all([
    supabase.from('participaciones').select('partido_id,equipo').eq('jugador_id', jugador),
    supabase.from('eventos').select('partido_id,tipo').eq('jugador_id', jugador).eq('tipo', 'gol'),
    supabase.rpc('veces_once_ideal', { p_jugador: jugador }),   // sin el script 49 da error y cuenta 0
  ])
  const mias = pa.data || []
  const ids = [...new Set(mias.map((x: any) => x.partido_id))]
  const pr = ids.length ? await supabase.from('partidos').select('id,fecha,goles_a,goles_b,color_a,color_b').in('id', ids) : { data: [] as any[] }
  const partidos = new Map<number, any>((pr.data || []).map((x: any) => [x.id, { ...x, f: new Date(x.fecha) }]))
  const fechas = [...partidos.values()].map((x) => x.f as Date)
  const golesPorPartido = new Map<number, number>()
  for (const e of ev.data || []) golesPorPartido.set(e.partido_id, (golesPorPartido.get(e.partido_id) || 0) + 1)
  const mes = (d: Date) => d.getMonth() + 1

  // Racha de victorias seguidas (en orden de fecha, solo partidos con resultado)
  let racha = 0, maxRacha = 0, invicto = 0, maxInvicto = 0
  const colores = new Set<string>()
  const conMiEquipo = mias.map((m: any) => ({ ...partidos.get(m.partido_id), eq: m.equipo })).filter((x: any) => x.id)
  conMiEquipo.sort((a: any, b: any) => a.f - b.f)
  for (const p of conMiEquipo) {
    const col = p.eq === 'A' ? p.color_a : p.color_b
    if (col) colores.add(col)
    if (p.goles_a == null || p.goles_b == null) continue
    const gf = p.eq === 'A' ? p.goles_a : p.goles_b
    const gc = p.eq === 'A' ? p.goles_b : p.goles_a
    racha = gf > gc ? racha + 1 : 0
    maxRacha = Math.max(maxRacha, racha)
    invicto = gf >= gc ? invicto + 1 : 0
    maxInvicto = Math.max(maxInvicto, invicto)
  }
  // Partidos por cada diciembre (año) para "Espíritu navideño"
  const porDic = new Map<number, number>()
  for (const f of fechas) if (mes(f) === 12) porDic.set(f.getFullYear(), (porDic.get(f.getFullYear()) || 0) + 1)

  // MVP de cada partido ya cerrado (el o los más votados), para Halloween y Jugador del mes
  const srv = await cartasServidor(jugador)
  const cerrados = srv ? { data: [] as any[] } : await supabase.from('partidos').select('id,fecha,votacion_hasta').in('estado', ['jugado', 'cerrado'])
    .not('votacion_hasta', 'is', null).lt('votacion_hasta', new Date().toISOString()).order('fecha', { ascending: false }).limit(150)
  const lc = cerrados.data || []
  const ganadores = await Promise.all(lc.map((x: any) => mvpDe(x.id)))
  const soyMvp = new Set<number>(lc.filter((_: any, k: number) => ganadores[k].includes(jugador)).map((x: any) => x.id))
  const enHalloween = (f: Date) => (mes(f) === 10 && f.getDate() >= 25) || (mes(f) === 11 && f.getDate() <= 5)
  const porMes = new Map<string, number[]>()
  for (const x of lc) { const f = new Date(x.fecha); const k = f.getFullYear() + '-' + mes(f); porMes.set(k, [...(porMes.get(k) || []), x.id]) }
  const jugadorDelMes = [...porMes.values()].some((ids) => ids.length >= 2 && ids.every((id) => soyMvp.has(id)))

  const d: DatosCartas = {
    media,
    partidos: stats?.partidos || 0,
    onceIdeal: oi.error ? 0 : Number(oi.data) || 0,
    goles: stats?.goles || 0,
    asistencias: stats?.asistencias || 0,
    mvps: stats?.mvps || 0,
    victorias: stats?.victorias || 0,
    maxGolesPartido: Math.max(0, ...golesPorPartido.values()),
    maxRacha,
    maxInvicto,
    colores: colores.size,
    golEnDiciembre: [...golesPorPartido.keys()].some((id) => { const p = partidos.get(id); return !!p && mes(p.f) === 12 }),
    partidosDiciembre: Math.max(0, ...porDic.values()),
    jugoAnoNuevo: fechas.some((f) => mes(f) === 1 && f.getDate() <= 7),
    jugoHalloween: fechas.some(enHalloween),
    golHalloween: [...golesPorPartido.keys()].some((id) => { const p = partidos.get(id); return !!p && enHalloween(p.f) }),
    mvpHalloween: lc.some((x: any) => soyMvp.has(x.id) && enHalloween(new Date(x.fecha))),
    jugadorDelMes,
    jugoInvierno: fechas.some((f) => mes(f) === 1 || mes(f) === 2),
    jugoVerano: fechas.some((f) => mes(f) === 7 || mes(f) === 8),
  }
  if (srv) d.tengo = new Set(srv.map((x) => x.id))
  d.cartas = CARTAS.filter((c) => c.id !== 'coleccionista' && conseguida(c, d)).length
  return d
}
