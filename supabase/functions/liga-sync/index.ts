// GUMMI · Función "liga-sync"
// Trae de football-data.org todos los partidos de 1ª División de la temporada,
// los guarda en liga_partidos y reparte las monedas de la quiniela.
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
    const { data: resueltos } = await sb.rpc('resolver_quiniela')
    return Response.json({ partidos: filas.length, resueltos })
  } catch (e) {
    return new Response(String((e as Error).message ?? e), { status: 500 })
  }
})
