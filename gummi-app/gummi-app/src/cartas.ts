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
  colores: number
  golEnDiciembre: boolean
  partidosDiciembre: number
  jugoAnoNuevo: boolean
  jugoHalloween: boolean
  jugoInvierno: boolean
  jugoVerano: boolean
  cartas?: number // cartas conseguidas (sin contar la de Coleccionista)
}

export type DefCarta = {
  id: string
  nombre: string
  grupo: 'base' | 'especial'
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
  ['plata', 'Plata', 55, '', true],
  ['rayo', 'Rayo', 60, '⚡', true],
  ['oro', 'Oro', 65, '', true],
  ['sangre', 'Sangre', 68, '🩸'],
  ['cadenas', 'Desatado', 71, '⛓️'],
  ['neon', 'Neón', 73, '💚'],
  ['conference', 'Conference', 75, '🏆'],
  ['elite', 'Oro élite', 77, '✨'],
  ['europa', 'Europa', 79, '🌍'],
  ['futuro', 'Futuro', 81, '🔮'],
  ['nextgen', 'Next gen', 83, '🚀'],
  ['galactica', 'Galáctica', 85, '🌌'],
  ['champions', 'Champions', 87, '⭐'],
  ['tormenta', 'Tormenta', 89, '🌩️'],
  ['trofeo', 'Orejona', 91, '🏆'],
  ['toty', 'TOTY', 93, '🌟'],
  ['icono', 'Icono', 95, '👑'],
]

export const CARTAS: DefCarta[] = [
  { id: 'bronce', nombre: 'Bronce', grupo: 'base', claro: true, como: 'La tiene todo el mundo', progreso: () => [1, 1] },
  ...ESCALERA.map(([id, nombre, min, emoji, claro]): DefCarta => ({ id, nombre, grupo: 'base', emoji: emoji || undefined, claro, como: `Llega a media ${min}`, progreso: media(min) })),

  { id: 'doblete', nombre: 'Doblete', grupo: 'especial', emoji: '✌️', como: 'Marca 2 goles en un mismo partido', progreso: (d) => si(d.maxGolesPartido >= 2) },
  { id: 'hattrick', nombre: 'Hat-trick', grupo: 'especial', emoji: '⚽', como: 'Marca 3 goles en un mismo partido', progreso: (d) => si(d.maxGolesPartido >= 3) },
  { id: 'poker', nombre: 'Póker', grupo: 'especial', emoji: '🃏', claro: true, como: 'Marca 4 goles en un mismo partido', progreso: (d) => si(d.maxGolesPartido >= 4) },
  { id: 'racha', nombre: 'Imparable', grupo: 'especial', emoji: '☢️', como: 'Gana 5 partidos seguidos', progreso: (d) => hasta(5, d.maxRacha), etiqueta: (n) => `Tu mejor racha: ${n} victoria${n === 1 ? '' : 's'} seguida${n === 1 ? '' : 's'}` },
  { id: 'mvp', nombre: 'MVP', grupo: 'especial', emoji: '🏆', como: 'Sé MVP de un partido', progreso: (d) => hasta(1, d.mvps) },
  { id: 'goleador', nombre: 'Goleador', grupo: 'especial', emoji: '🔥', como: 'Marca 50 goles en la peña', progreso: (d) => hasta(50, d.goles) },
  { id: 'asistente', nombre: 'Asistente', grupo: 'especial', emoji: '🎯', como: 'Da 30 asistencias', progreso: (d) => hasta(30, d.asistencias) },
  { id: 'veterano', nombre: 'Veterano', grupo: 'especial', emoji: '🎖️', como: 'Juega 50 partidos', progreso: (d) => hasta(50, d.partidos) },
  { id: 'colores', nombre: 'Arcoíris', grupo: 'especial', emoji: '🌈', claro: true, como: 'Juega con los 4 colores de camiseta', progreso: (d) => hasta(4, d.colores) },
  { id: 'navidad', nombre: 'Navidad', grupo: 'especial', emoji: '🎄', como: 'Marca un gol en un partido de diciembre', progreso: (d) => si(d.golEnDiciembre) },
  { id: 'espiritu', nombre: 'Espíritu navideño', grupo: 'especial', emoji: '🎅', claro: true, como: 'Juega 3 partidos en un mismo diciembre', progreso: (d) => hasta(3, d.partidosDiciembre) },
  { id: 'anonuevo', nombre: 'Año nuevo', grupo: 'especial', emoji: '🥂', como: 'Juega un partido del 1 al 7 de enero', progreso: (d) => si(d.jugoAnoNuevo) },
  { id: 'halloween', nombre: 'Halloween', grupo: 'especial', emoji: '🎃', como: 'Juega un partido entre el 25 de octubre y el 5 de noviembre', progreso: (d) => si(d.jugoHalloween) },
  { id: 'invierno', nombre: 'Invierno', grupo: 'especial', emoji: '❄️', como: 'Juega un partido en enero o febrero', progreso: (d) => si(d.jugoInvierno) },
  { id: 'verano', nombre: 'Verano', grupo: 'especial', emoji: '☀️', como: 'Juega un partido en julio o agosto', progreso: (d) => si(d.jugoVerano) },
  { id: 'coleccionista', nombre: 'Judio', grupo: 'especial', emoji: '🕎', como: 'Consigue 20 cartas de la colección, solo para absolutos judios sionistas', progreso: (d) => hasta(20, d.cartas ?? 0) },
]

export const carta = (id?: string | null) => CARTAS.find((c) => c.id === id)
export const conseguida = (c: DefCarta, d: DatosCartas) => { const [a, b] = c.progreso(d); return a >= b }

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
export const elegirCarta = (id: string, c: string) => { try { localStorage.setItem(CLAVE + id, c) } catch { /* sin almacenamiento */ } }

// Todo lo necesario para saber qué cartas tiene un jugador
export async function datosCartas(jugador: string, stats: any, media: number | null): Promise<DatosCartas> {
  const [pa, ev] = await Promise.all([
    supabase.from('participaciones').select('partido_id,equipo').eq('jugador_id', jugador),
    supabase.from('eventos').select('partido_id,tipo').eq('jugador_id', jugador).eq('tipo', 'gol'),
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
  let racha = 0, maxRacha = 0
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
  }
  // Partidos por cada diciembre (año) para "Espíritu navideño"
  const porDic = new Map<number, number>()
  for (const f of fechas) if (mes(f) === 12) porDic.set(f.getFullYear(), (porDic.get(f.getFullYear()) || 0) + 1)

  const d: DatosCartas = {
    media,
    partidos: stats?.partidos || 0,
    goles: stats?.goles || 0,
    asistencias: stats?.asistencias || 0,
    mvps: stats?.mvps || 0,
    victorias: stats?.victorias || 0,
    maxGolesPartido: Math.max(0, ...golesPorPartido.values()),
    maxRacha,
    colores: colores.size,
    golEnDiciembre: [...golesPorPartido.keys()].some((id) => { const p = partidos.get(id); return !!p && mes(p.f) === 12 }),
    partidosDiciembre: Math.max(0, ...porDic.values()),
    jugoAnoNuevo: fechas.some((f) => mes(f) === 1 && f.getDate() <= 7),
    jugoHalloween: fechas.some((f) => (mes(f) === 10 && f.getDate() >= 25) || (mes(f) === 11 && f.getDate() <= 5)),
    jugoInvierno: fechas.some((f) => mes(f) === 1 || mes(f) === 2),
    jugoVerano: fechas.some((f) => mes(f) === 7 || mes(f) === 8),
  }
  d.cartas = CARTAS.filter((c) => c.id !== 'coleccionista' && conseguida(c, d)).length
  return d
}
