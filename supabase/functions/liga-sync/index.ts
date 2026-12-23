// GUMMI · Función "liga-sync"
// Trae de football-data.org todos los partidos de 1ª División de la temporada,
// los guarda en liga_partidos y reparte las monedas de la quiniela.
// También trae de ESPN (gratis, sin clave) los partidos de 2ª División: se usan para
// completar la quiniela de 15 y el del Granada es el pleno al 15 (script 51).
// La base de datos la llama sola cada hora (tarea "gummi-liga").
//
// Secretos que necesita (Supabase > Edge Functions > Secrets):
//   FOOTBALL_DATA_KEY -> tu token de football-data.org
//   (SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya los pone Supabase solos)
// Importante: en los ajustes de la función, desactiva "Verify JWT".
// La seguridad la pone el mismo secreto que usa enviar-push.

import { createClient } from 'npm:@supabase/supabase-js@2'

const clave = Deno.env.get('GUMMI_SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const sb = createClient(Deno.env.get('SUPABASE_URL')!, clave, { auth: { persistSession: false } })
const API = 'https://api.football-data.org/v4/competitions/PD'

async function pedir(ruta: string) {
  const r = await fetch(API + ruta, { headers: { 'X-Auth-Token': Deno.env.get('FOOTBALL_DATA_KEY') ?? '' } })
  if (!r.ok) throw new Error(`football-data ${r.status}: ${await r.text()}`)
  return r.json()
}

// ---- 2ª División desde ESPN ----
const ESPNS = [
  'https://site.api.espn.com/apis/site/v2/sports/soccer/esp.2/scoreboard',
  'https://site.web.api.espn.com/apis/site/v2/sports/soccer/esp.2/scoreboard',
]
const dia = (d: Date) => d.toISOString().slice(0, 10).replaceAll('-', '')

function estadoEspn(st: any, fecha: string): string {
  const n = String(st?.type?.name ?? '').toUpperCase()
  if (n.includes('POSTPONED')) return 'POSTPONED'
  if (n.includes('CANCEL')) return 'CANCELLED'
  if (n.includes('SUSPENDED') || n.includes('ABANDONED')) return 'SUSPENDED'
  if (st?.type?.state === 'post' && st?.type?.completed) return 'FINISHED'
  if (st?.type?.state === 'in') return n.includes('HALFTIME') ? 'PAUSED' : 'IN_PLAY'
  // hora sin fijar: ESPN la pone a las 00:00 UTC
  return new Date(fecha).getUTCHours() === 0 && new Date(fecha).getUTCMinutes() === 0 ? 'SCHEDULED' : 'TIMED'
}

async function segunda() {
  const hoy = new Date()
  const desde = new Date(hoy.getTime() - 10 * 86400000), hasta = new Date(hoy.getTime() + 30 * 86400000)
  // ESPN rechaza (403) las llamadas que no parecen de un navegador, y a veces (400) los rangos de fechas largos:
  // se prueba el rango entero y, si falla, se pide día a día.
  const cab = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    'Accept': 'application/json',
  }
  const fallos: string[] = []
  const pedir = async (q: string): Promise<any | null> => {
    for (const base of ESPNS) {
      try {
        const r = await fetch(base + q, { headers: cab })
        if (r.ok) return await r.json()
        fallos.push(`${new URL(base).host}${q} ${r.status} ${(await r.text()).slice(0, 80)}`)
      } catch (e) { fallos.push(`${new URL(base).host} ${String((e as Error).message ?? e)}`) }
    }
    return null
  }
  let d: any = await pedir(`?dates=${dia(desde)}-${dia(hasta)}`)
  if (!d) {
    const eventos: any[] = []
    let ok = 0
    const dias: string[] = []
    for (let t = desde.getTime(); t <= hasta.getTime(); t += 86400000) dias.push(dia(new Date(t)))
    for (let i = 0; i < dias.length; i += 8) {
      const res = await Promise.all(dias.slice(i, i + 8).map((x) => pedir(`?dates=${x}`)))
      for (const r of res) if (r) { ok++; eventos.push(...(r.events ?? [])) }
    }
    if (!ok) throw new Error('ESPN ' + fallos.slice(0, 3).join(' / '))
    d = { events: eventos }
  }
  const filas: any[] = []
  for (const ev of d.events ?? []) {
    const c = ev.competitions?.[0]
    const eq = c?.competitors ?? []
    const loc = eq.find((x: any) => x.homeAway === 'home'), vis = eq.find((x: any) => x.homeAway === 'away')
    if (!loc || !vis) continue
    let estado = estadoEspn(c.status ?? ev.status, ev.date)
    // ESPN marca así los partidos sin hora fijada (y les pone una hora de relleno)
    if (estado === 'TIMED' && (c.timeValid === false || /TBD|por confirmar/i.test(String((c.status ?? ev.status)?.type?.detail ?? '')))) estado = 'SCHEDULED'
    const goles = (x: any) => (estado === 'SCHEDULED' || estado === 'TIMED' || x.score == null || x.score === '') ? null : Number(x.score)
    filas.push({
      id: Number(ev.id),
      fecha: ev.date,
      local: loc.team?.displayName ?? '¿?',
      visitante: vis.team?.displayName ?? '¿?',
      local_corto: loc.team?.shortDisplayName ?? null,
      visitante_corto: vis.team?.shortDisplayName ?? null,
      escudo_local: loc.team?.logo ?? null,
      escudo_visitante: vis.team?.logo ?? null,
      estado,
      goles_local: goles(loc),
      goles_visitante: goles(vis),
      actualizado: new Date().toISOString(),
    })
  }
  // Si 5 o más partidos sin jugar del mismo fin de semana tienen exactamente la misma hora,
  // es la hora de relleno de una jornada sin horarios: se marcan sin hora.
  const porHora = new Map<string, number>()
  for (const f of filas) if (f.estado === 'TIMED') porHora.set(f.fecha, (porHora.get(f.fecha) ?? 0) + 1)
  for (const f of filas) if (f.estado === 'TIMED' && (porHora.get(f.fecha) ?? 0) >= 5) f.estado = 'SCHEDULED'
  if (filas.length) {
    // sin repetidos (un partido puede salir en dos días si se pide día a día)
    const unicas = [...new Map(filas.map((f) => [f.id, f])).values()]
    const { error } = await sb.from('liga_segunda').upsert(unicas)
    if (error) throw error
  }
  return new Set(filas.map((f) => f.id)).size
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok')

  const { data: cfg } = await sb.from('push_config').select('secreto').eq('id', true).single()
  if (!cfg || req.headers.get('x-gummi-secreto') !== cfg.secreto) return new Response('No autorizado', { status: 401 })

  try {
    // Toda la temporada de una vez (380 partidos, una sola llamada).
    // Así entran bien los partidos adelantados/aplazados y la jornada de esta semana.
    const d = await pedir('/matches')
    const hoy = new Date()
    const temporadaPorDefecto = hoy.getUTCMonth() >= 6 ? hoy.getUTCFullYear() : hoy.getUTCFullYear() - 1
    const filas: any[] = (d.matches ?? []).map((m: any) => ({
      id: m.id,
      temporada: Number(String(m.season?.startDate ?? d.filters?.season ?? '').slice(0, 4)) || temporadaPorDefecto,
      jornada: m.matchday,
      fecha: m.utcDate,
      local: m.homeTeam?.name ?? '¿?',
      visitante: m.awayTeam?.name ?? '¿?',
      local_corto: m.homeTeam?.shortName ?? null,
      visitante_corto: m.awayTeam?.shortName ?? null,
      escudo_local: m.homeTeam?.crest ?? null,
      escudo_visitante: m.awayTeam?.crest ?? null,
      estado: m.status,
      goles_local: m.score?.fullTime?.home ?? null,
      goles_visitante: m.score?.fullTime?.away ?? null,
      actualizado: new Date().toISOString(),
    }))
    if (filas.length) {
      const { error } = await sb.from('liga_partidos').upsert(filas)
      if (error) throw error
    }
    // si ESPN falla, la quiniela sigue solo con los de 1ª (y el pleno al 15 al azar), como antes
    let segundaN: number | string = 0
    try { segundaN = await segunda() } catch (e) { segundaN = 'error: ' + String((e as Error).message ?? e) }
    const { data: resueltos } = await sb.rpc('resolver_quiniela')
    return Response.json({ partidos: filas.length, segunda: segundaN, resueltos })
  } catch (e) {
    return new Response(String((e as Error).message ?? e), { status: 500 })
  }
})
