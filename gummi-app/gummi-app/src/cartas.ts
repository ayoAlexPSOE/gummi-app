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
  golEnDiciembre: boolean
  jugoHalloween: boolean
  jugoInvierno: boolean
  jugoVerano: boolean
}

export type DefCarta = {
  id: string
  nombre: string
  grupo: 'base' | 'especial'
  emoji?: string
  como: string
  progreso: (d: DatosCartas) => [number, number] // [llevas, necesitas]
}

const media = (min: number) => (d: DatosCartas): [number, number] => [Math.min(min, Math.round(d.media ?? 0)), min]
const si = (b: boolean): [number, number] => [b ? 1 : 0, 1]

export const CARTAS: DefCarta[] = [
  { id: 'bronce', nombre: 'Bronce', grupo: 'base', como: 'La tiene todo el mundo', progreso: () => [1, 1] },
  { id: 'plata', nombre: 'Plata', grupo: 'base', como: 'Llega a media 65', progreso: media(65) },
  { id: 'oro', nombre: 'Oro', grupo: 'base', como: 'Llega a media 75', progreso: media(75) },
  { id: 'elite', nombre: 'Oro élite', grupo: 'base', emoji: '✨', como: 'Llega a media 80', progreso: media(80) },
  { id: 'toty', nombre: 'TOTY', grupo: 'base', emoji: '⭐', como: 'Llega a media 85', progreso: media(85) },
  { id: 'icono', nombre: 'Icono', grupo: 'base', emoji: '👑', como: 'Llega a media 90', progreso: media(90) },

  { id: 'hattrick', nombre: 'Hat-trick', grupo: 'especial', emoji: '⚽', como: 'Marca 3 goles en un mismo partido', progreso: (d) => [Math.min(3, d.maxGolesPartido), 3] },
  { id: 'mvp', nombre: 'MVP', grupo: 'especial', emoji: '🏆', como: 'Sé MVP de un partido', progreso: (d) => [Math.min(1, d.mvps), 1] },
  { id: 'goleador', nombre: 'Goleador', grupo: 'especial', emoji: '🔥', como: 'Marca 50 goles en la peña', progreso: (d) => [Math.min(50, d.goles), 50] },
  { id: 'asistente', nombre: 'Asistente', grupo: 'especial', emoji: '🎯', como: 'Da 30 asistencias', progreso: (d) => [Math.min(30, d.asistencias), 30] },
  { id: 'veterano', nombre: 'Veterano', grupo: 'especial', emoji: '🎖️', como: 'Juega 50 partidos', progreso: (d) => [Math.min(50, d.partidos), 50] },
  { id: 'navidad', nombre: 'Navidad', grupo: 'especial', emoji: '🎄', como: 'Marca un gol en un partido de diciembre', progreso: (d) => si(d.golEnDiciembre) },
  { id: 'halloween', nombre: 'Halloween', grupo: 'especial', emoji: '🎃', como: 'Juega un partido entre el 25 de octubre y el 5 de noviembre', progreso: (d) => si(d.jugoHalloween) },
  { id: 'invierno', nombre: 'Invierno', grupo: 'especial', emoji: '❄️', como: 'Juega un partido en enero o febrero', progreso: (d) => si(d.jugoInvierno) },
  { id: 'verano', nombre: 'Verano', grupo: 'especial', emoji: '☀️', como: 'Juega un partido en julio o agosto', progreso: (d) => si(d.jugoVerano) },
]

export const carta = (id?: string | null) => CARTAS.find((c) => c.id === id)
export const conseguida = (c: DefCarta, d: DatosCartas) => { const [a, b] = c.progreso(d); return a >= b }

// Carta base que te toca por media (la que se lleva si no has elegido otra)
export const basePorMedia = (m: number | null | undefined) =>
  m == null ? 'sin' : m >= 90 ? 'icono' : m >= 85 ? 'toty' : m >= 80 ? 'elite' : m >= 75 ? 'oro' : m >= 65 ? 'plata' : 'bronce'

// Carta elegida (de momento se guarda en este móvil; en la versión final irá a Supabase)
const CLAVE = 'gummi-carta-'
export const cartaElegida = (id: string): string | null => { try { return localStorage.getItem(CLAVE + id) } catch { return null } }
export const elegirCarta = (id: string, c: string) => { try { localStorage.setItem(CLAVE + id, c) } catch { /* sin almacenamiento */ } }

// Todo lo necesario para saber qué cartas tiene un jugador
export async function datosCartas(jugador: string, stats: any, media: number | null): Promise<DatosCartas> {
  const [pa, ev] = await Promise.all([
    supabase.from('participaciones').select('partido_id').eq('jugador_id', jugador),
    supabase.from('eventos').select('partido_id,tipo').eq('jugador_id', jugador).eq('tipo', 'gol'),
  ])
  const ids = [...new Set((pa.data || []).map((x: any) => x.partido_id))]
  const pr = ids.length ? await supabase.from('partidos').select('id,fecha').in('id', ids) : { data: [] as any[] }
  const fecha = new Map<number, Date>((pr.data || []).map((x: any) => [x.id, new Date(x.fecha)]))
  const fechas = [...fecha.values()]
  const golesPorPartido = new Map<number, number>()
  for (const e of ev.data || []) golesPorPartido.set(e.partido_id, (golesPorPartido.get(e.partido_id) || 0) + 1)
  const mes = (d: Date) => d.getMonth() + 1
  return {
    media,
    partidos: stats?.partidos || 0,
    goles: stats?.goles || 0,
    asistencias: stats?.asistencias || 0,
    mvps: stats?.mvps || 0,
    victorias: stats?.victorias || 0,
    maxGolesPartido: Math.max(0, ...golesPorPartido.values()),
    golEnDiciembre: [...golesPorPartido.keys()].some((id) => { const f = fecha.get(id); return !!f && mes(f) === 12 }),
    jugoHalloween: fechas.some((f) => (mes(f) === 10 && f.getDate() >= 25) || (mes(f) === 11 && f.getDate() <= 5)),
    jugoInvierno: fechas.some((f) => mes(f) === 1 || mes(f) === 2),
    jugoVerano: fechas.some((f) => mes(f) === 7 || mes(f) === 8),
  }
}
