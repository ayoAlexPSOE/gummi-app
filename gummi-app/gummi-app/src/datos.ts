// Datos compartidos entre pantallas, guardados en memoria un par de minutos para no
// pedir lo mismo a Supabase en cada pantalla. Se vacía al tirar hacia abajo, al volver
// a la app y cada vez que cambias algo que les afecta.
import { supabase } from './supabase'
import { traerRachas, type RachaJugador } from './rachas'

const DURACION = 2 * 60 * 1000
const memoria = new Map<string, { t: number; p: Promise<any> }>()

function guardado<T>(clave: string, pedir: () => Promise<{ data: T; error: any }>): Promise<{ data: T; error: any }> {
  const e = memoria.get(clave)
  if (e && Date.now() - e.t < DURACION) return e.p
  const p = pedir().then((r) => {
    if (r.error) memoria.delete(clave) // los fallos no se guardan
    return r
  }, (err) => { memoria.delete(clave); throw err })
  memoria.set(clave, { t: Date.now(), p })
  return p
}

// Vacía la memoria (toda, o solo lo que empiece por "prefijo")
export function invalidar(prefijo?: string) {
  for (const k of [...memoria.keys()]) if (!prefijo || k.startsWith(prefijo)) memoria.delete(k)
}

export const perfilesActivos = () =>
  guardado<any[]>('perfiles', async () => {
    const r = await supabase.from('perfiles').select('*').eq('activo', true).order('nombre')
    return { data: r.data || [], error: r.error }
  })

export const configuracion = () =>
  guardado<any>('config', async () => {
    const r = await supabase.from('configuracion').select('*').single()
    return { data: r.data, error: r.error }
  })

export const ranking = (temporada?: number | null) =>
  guardado<any[]>('ranking:' + (temporada ?? 'todas'), async () => {
    const r = temporada ? await supabase.rpc('ranking_jugadores', { p_temporada: temporada }) : await supabase.rpc('ranking_jugadores')
    return { data: r.data || [], error: r.error }
  })

// Calidad del 1 al 10 que el admin le pone a un externo. Se guarda sobre 99 en notas_manuales,
// que solo puede leer el admin. Sirve para igualar los equipos. Vacía = quitarla. Devuelve el error, si lo hay.
export const guardarCalidad = async (jugador: string, calidad: string): Promise<string | null> => {
  if (!calidad) {
    const r = await supabase.from('notas_manuales').delete().eq('jugador_id', jugador)
    return r.error ? r.error.message : null
  }
  const { error } = await supabase.from('notas_manuales').upsert(
    { jugador_id: jugador, nota: Math.min(99, Number(calidad) * 10), updated_at: new Date().toISOString() },
    { onConflict: 'jugador_id' },
  )
  return error ? error.message : null
}

// Medias de todos (id del jugador -> media 0-99), para las cartas. Las de los externos no vienen (script 66).
export const medias = () =>
  guardado<Record<string, number>>('medias', async () => {
    // Medias públicas (script 30); si no está, las del admin
    let r: any = await supabase.rpc('medias_publicas')
    if (r.error) r = await supabase.rpc('notas_jugadores')
    const m: Record<string, number> = {}
    for (const x of r.data || []) if (x.nota != null) m[x.jugador_id] = Number(x.nota)
    return { data: m, error: null }
  })

// Efectos de carta que lleva cada jugador (script 45): id del jugador -> { efecto, color }.
// Solo en el entorno de pruebas de apuestas, hasta que la tienda pase a producción.
export const efectosPuestos = () =>
  guardado<Record<string, { efecto: string; color: string }>>('efectos', async () => {
    const r = await supabase.from('efecto_puesto').select('jugador_id,efecto,color').not('efecto', 'is', null)
    const m: Record<string, { efecto: string; color: string }> = {}
    for (const x of r.data || []) m[x.jugador_id] = { efecto: x.efecto, color: x.color }
    return { data: m, error: null }   // si falta el script 45, simplemente nadie lleva efecto
  })

// Rachas de todos (id del jugador -> las de ahora y sus récords)
export const rachas = () =>
  guardado<Record<string, RachaJugador>>('ranking:rachas', async () => ({ data: await traerRachas(), error: null }))
