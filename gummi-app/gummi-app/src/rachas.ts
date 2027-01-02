// Rachas: partidos seguidos viniendo, ganando, sin perder o marcando. Se calculan en el móvil con
// los partidos que tienen resultado; no hay nada guardado en la base de datos.
import { traerTodo } from './util'

export type TipoRacha = 'gana' | 'marca' | 'invicto' | 'viene'
export type Cuenta = Record<TipoRacha, number>
export type RachaJugador = { ahora: Cuenta; mejor: Cuenta; activo: boolean } // activo = jugó alguno de los 4 últimos partidos
export type Racha = { tipo: TipoRacha; n: number }

// Desde cuántos partidos seguidos cuenta como racha. El orden es el de importancia.
export const RACHAS: { tipo: TipoRacha; emoji: string; desde: number; titulo: string; frase: (n: number) => string }[] = [
  { tipo: 'gana', emoji: '🔥', desde: 3, titulo: 'Victorias', frase: (n) => `${n} victorias seguidas` },
  { tipo: 'marca', emoji: '⚽', desde: 3, titulo: 'Marcando', frase: (n) => `${n} partidos seguidos marcando` },
  { tipo: 'invicto', emoji: '🛡️', desde: 5, titulo: 'Sin perder', frase: (n) => `${n} partidos sin perder` },
  { tipo: 'viene', emoji: '👟', desde: 5, titulo: 'Viniendo', frase: (n) => `${n} partidos seguidos viniendo` },
]
export const defRacha = (t: TipoRacha) => RACHAS.find((r) => r.tipo === t)!

const cero = (): Cuenta => ({ gana: 0, marca: 0, invicto: 0, viene: 0 })

// partidos: con resultado. hasta: id del último partido que cuenta (para el resumen de un partido antiguo).
export function calcularRachas(partidos: any[], part: any[], goles: any[], hasta?: number): Record<string, RachaJugador> {
  let orden = partidos.filter((p) => p.goles_a != null && p.goles_b != null)
    .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime() || a.id - b.id)
  if (hasta != null) { const i = orden.findIndex((p) => p.id === hasta); if (i >= 0) orden = orden.slice(0, i + 1) }
  const marcaron = new Set(goles.map((e) => e.partido_id + ':' + e.jugador_id))
  const porPartido = new Map<number, any[]>()
  for (const x of part) porPartido.set(x.partido_id, [...(porPartido.get(x.partido_id) || []), x])
  const r: Record<string, RachaJugador> = {}
  orden.forEach((p, i) => {
    const vino = new Set<string>()
    for (const x of porPartido.get(p.id) || []) {
      const j = (r[x.jugador_id] ||= { ahora: cero(), mejor: cero(), activo: false })
      vino.add(x.jugador_id)
      const gf = x.equipo === 'A' ? p.goles_a : p.goles_b, gc = x.equipo === 'A' ? p.goles_b : p.goles_a
      const a = j.ahora
      a.viene++
      a.gana = gf > gc ? a.gana + 1 : 0
      a.invicto = gf >= gc ? a.invicto + 1 : 0
      a.marca = marcaron.has(p.id + ':' + x.jugador_id) ? a.marca + 1 : 0
      for (const { tipo } of RACHAS) j.mejor[tipo] = Math.max(j.mejor[tipo], a[tipo])
      if (i >= orden.length - 4) j.activo = true
    }
    // Faltar solo corta la racha de venir
    for (const id in r) if (!vino.has(id)) r[id].ahora.viene = 0
  })
  return r
}

// Las rachas que tiene ahora mismo, de más a menos importante
export function rachasDe(j?: RachaJugador | null): Racha[] {
  if (!j?.activo) return []
  return RACHAS.filter((d) => j.ahora[d.tipo] >= d.desde && !(d.tipo === 'invicto' && j.ahora.gana >= j.ahora.invicto))
    .map((d) => ({ tipo: d.tipo, n: j.ahora[d.tipo] }))
}

// La que se enseña en la carta. Venir no cuenta aquí: lo tendría casi todo el mundo.
export const rachaCarta = (j?: RachaJugador | null): Racha | undefined => rachasDe(j).find((x) => x.tipo !== 'viene')

// Una fila por jugador con su mejor racha, las más llamativas primero
export function listaRachas(r: Record<string, RachaJugador>, vale: (id: string) => boolean) {
  const puesto = (x: Racha) => RACHAS.findIndex((d) => d.tipo === x.tipo)
  return Object.keys(r).filter(vale).map((id) => ({ id, rachas: rachasDe(r[id]) })).filter((x) => x.rachas.length)
    .sort((a, b) => puesto(a.rachas[0]) - puesto(b.rachas[0]) || b.rachas[0].n - a.rachas[0].n || b.rachas.length - a.rachas.length)
}

export async function traerRachas(hasta?: number) {
  const [pr, pa, ev] = await Promise.all([
    traerTodo('partidos', ['fecha', 'id'], (q) => q.in('estado', ['jugado', 'cerrado']).not('goles_a', 'is', null)),
    traerTodo('participaciones', ['partido_id', 'jugador_id']),
    traerTodo('eventos', ['id'], (q) => q.eq('tipo', 'gol')),
  ])
  return calcularRachas(pr, pa, ev, hasta)
}
