// Sobres sin abrir (beta): cartas conseguidas que este jugador todavía no ha visto en sobre.
// Se apunta en el móvil qué cartas ya se enseñaron; la primera vez se apuntan todas sin sobres.
import { CARTAS, conseguida, datosCartas, cartasServidor } from './cartas'
import { supabase } from './supabase'
import { medias, ranking } from './datos'

const clave = (id: string) => 'gummi-cartas-vistas-' + id
const leer = (id: string): string[] | null => { try { return JSON.parse(localStorage.getItem(clave(id)) || 'null') } catch { return null } }
const escribir = (id: string, v: string[]) => { try { localStorage.setItem(clave(id), JSON.stringify(v)) } catch { /* nada */ } }

export async function sobresPendientes(yo: any): Promise<string[]> {
  // Con el script 29, Supabase sabe qué sobres están sin abrir (rápido y sin cálculos)
  const srv = await cartasServidor(yo.id)
  if (srv) return srv.filter((x) => !x.abierta).map((x) => x.id)
  const [m, rk] = await Promise.all([medias(), ranking()])
  const stats = (rk.data || []).find((r: any) => r.jugador_id === yo.id) || {}
  const d = await datosCartas(yo.id, stats, m.data?.[yo.id] ?? null)
  const tengo = CARTAS.filter((c) => conseguida(c, d)).map((c) => c.id)
  const vistas = leer(yo.id)
  if (!vistas) { escribir(yo.id, tengo); return [] }
  return tengo.filter((x) => !vistas.includes(x))
}

export function marcarAbierto(yoId: string, carta: string) {
  supabase.rpc('abrir_sobre', { p_carta: carta }).then(() => {}, () => {})
  const v = leer(yoId) || []
  if (!v.includes(carta)) escribir(yoId, [...v, carta])
}
