-- =====================================================================
-- GUMMI APP · Script 51: el pleno al 15 es siempre el partido del Granada
-- Pegar entero en Supabase > SQL Editor > New query > Run
-- Qué hace:
--   * Nueva tabla liga_granada: los partidos del Granada en 2ª División.
--     Los rellena sola la función liga-sync (desde ESPN, gratis y sin clave).
--   * resolver_quiniela(): cuando una jornada de 1ª tiene ya sus horarios, si el Granada
--     juega ese fin de semana, su partido entra en la quiniela como pleno al 15.
--     Si el Granada no juega (parón, jornada entre semana, aplazado…), se elige uno al azar como antes.
--   * Los partidos del Granada se guardan en liga_partidos con el id en negativo para no chocar
--     con los de football-data.
--   * Si ya hay un pleno al 15 elegido al azar en una jornada que no ha empezado y nadie ha puesto
--     aún sus goles, se quita para que entre el del Granada.
-- No borra ni renombra nada. Para deshacerlo: 51_pleno15_granada_down.sql
-- =====================================================================

create table if not exists public.liga_granada (
  id               bigint primary key,          -- id del partido en ESPN
  fecha            timestamptz not null,
  local            text not null,
  visitante        text not null,
  local_corto      text,
  visitante_corto  text,
  escudo_local     text,
  escudo_visitante text,
  estado           text not null,               -- mismos estados que liga_partidos
  goles_local      integer,
  goles_visitante  integer,
  actualizado      timestamptz not null default now()
);
alter table public.liga_granada enable row level security;
drop policy if exists "liga_granada: ver" on public.liga_granada;
create policy "liga_granada: ver" on public.liga_granada for select to authenticated using (true);

create or replace function public.resolver_quiniela()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0;
begin
  -- Pleno al 15 del Granada (script 51). Sus partidos de 2ª los trae liga-sync de ESPN a liga_granada.
  -- 1) los que ya están en la quiniela se ponen al día (hora, estado y goles) antes de corregir
  update public.liga_partidos l
     set fecha = g.fecha, estado = g.estado, goles_local = g.goles_local, goles_visitante = g.goles_visitante,
         escudo_local = coalesce(g.escudo_local, l.escudo_local), escudo_visitante = coalesce(g.escudo_visitante, l.escudo_visitante),
         actualizado = now()
    from public.liga_granada g
   where l.id = -g.id;

  -- aciertos y fallos de los partidos terminados
  update public.quiniela q
     set resultado = case
           when (case when l.goles_local > l.goles_visitante then '1' when l.goles_local < l.goles_visitante then '2' else 'X' end) = q.pron
           then 'acierto' else 'fallo' end
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado = 'FINISHED'
     and l.goles_local is not null and l.goles_visitante is not null;
  get diagnostics v_n = row_count;

  -- aplazados / cancelados: no cuentan
  update public.quiniela q set resultado = 'nulo'
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado in ('POSTPONED', 'CANCELLED', 'SUSPENDED')
     and l.fecha < now() - interval '3 days';

  -- +20 por acierto
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 20, 'quiniela', 'quiniela:' || q.partido_id
  from public.quiniela q where q.resultado = 'acierto'
  on conflict (jugador_id, ref) do nothing;

  -- Pleno al 15: goles de cada equipo (0, 1, 2 o M = 3 o más)
  update public.quiniela15 q
     set resultado = case when q.goles_local = (case when l.goles_local >= 3 then 'M' else l.goles_local::text end)
                           and q.goles_visitante = (case when l.goles_visitante >= 3 then 'M' else l.goles_visitante::text end)
                          then 'acierto' else 'fallo' end
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado = 'FINISHED'
     and l.goles_local is not null and l.goles_visitante is not null;
  update public.quiniela15 q set resultado = 'nulo'
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado in ('POSTPONED', 'CANCELLED', 'SUSPENDED')
     and l.fecha < now() - interval '3 days';
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 60, 'quiniela', 'q15:' || q.partido_id
  from public.quiniela15 q where q.resultado = 'acierto'
  on conflict (jugador_id, ref) do nothing;

  -- +300 por pleno: jornada terminada entera y todos los 1/X/2 acertados (el pleno al 15 va aparte)
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 300, 'pleno', 'pleno:' || l.temporada || ':' || l.jornada
  from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
  group by q.jugador_id, l.temporada, l.jornada
  having count(*) filter (where q.resultado = 'acierto') =
         (select count(*) from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado <> 'CANCELLED' and not x.pleno15)
     and not exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado not in ('FINISHED', 'CANCELLED'))
  on conflict (jugador_id, ref) do nothing;

  -- Pleno al 15 del Granada (script 51): elegir su partido.
  -- 2) jornadas de 1ª aún sin pleno al 15, con todos sus horarios ya fijados:
  --    si el Granada juega ese fin de semana (hasta 36 h antes o después) y su hora ya está fijada, es su pleno al 15
  with j as (
    select y.temporada, y.jornada, min(y.fecha) as ini, max(y.fecha) as fin
    from public.liga_partidos y
    join lateral (
      select percentile_disc(0.5) within group (order by z.fecha) as centro
      from public.liga_partidos z
      where z.temporada = y.temporada and z.jornada = y.jornada and z.id > 0 and z.estado not in ('POSTPONED', 'CANCELLED')
    ) c on true
    where y.id > 0 and y.estado not in ('POSTPONED', 'CANCELLED') and y.fecha >= c.centro - interval '4 days'
    group by y.temporada, y.jornada
  ), elegido as (
    select distinct on (j.temporada, j.jornada) j.temporada, j.jornada, g.*
    from j join public.liga_granada g
      on g.fecha between j.ini - interval '36 hours' and j.fin + interval '36 hours'
    where g.estado = 'TIMED' and g.fecha > now() + interval '1 hour'
      and not exists (select 1 from public.liga_partidos y where y.temporada = j.temporada and y.jornada = j.jornada and y.pleno15)
      and not exists (select 1 from public.liga_partidos y where y.temporada = j.temporada and y.jornada = j.jornada
                        and y.estado = 'SCHEDULED' and (y.fecha at time zone 'UTC')::time = '00:00')
      and not exists (select 1 from public.liga_partidos y where y.id = -g.id)
    order by j.temporada, j.jornada, abs(extract(epoch from g.fecha - j.ini))
  )
  insert into public.liga_partidos (id, temporada, jornada, fecha, local, visitante, local_corto, visitante_corto,
                                    escudo_local, escudo_visitante, estado, goles_local, goles_visitante, pleno15, actualizado)
  select -e.id, e.temporada, e.jornada, e.fecha, e.local, e.visitante, e.local_corto, e.visitante_corto,
         e.escudo_local, e.escudo_visitante, e.estado, e.goles_local, e.goles_visitante, true, now()
  from elegido e;

  -- Si el Granada no juega esa jornada: un partido al azar, como antes (en la app sale el último de la lista).
  -- Si el Granada juega pero su hora aún no está fijada, se espera, salvo que la jornada empiece en menos de 2 días.
  -- Se elige cuando LaLiga ya ha fijado todos los horarios de la jornada. Nunca uno en el
  -- que alguien ya haya puesto 1 / X / 2, ni un partido adelantado semanas antes.
  update public.liga_partidos l set pleno15 = true
  from (
    select distinct on (x.temporada, x.jornada) x.id
    from public.liga_partidos x
    join lateral (
      select percentile_disc(0.5) within group (order by y.fecha) as centro
      from public.liga_partidos y
      where y.temporada = x.temporada and y.jornada = x.jornada and y.estado not in ('POSTPONED', 'CANCELLED')
    ) c on true
    join lateral (
      select min(z.fecha) as ini, max(z.fecha) as fin
      from public.liga_partidos z
      where z.temporada = x.temporada and z.jornada = x.jornada and z.id > 0
        and z.estado not in ('POSTPONED', 'CANCELLED') and z.fecha >= c.centro - interval '4 days'
    ) w on true
    where x.estado in ('SCHEDULED', 'TIMED') and x.fecha > now() + interval '1 hour'
      and x.fecha >= c.centro - interval '4 days'
      and not exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada and y.pleno15)
      and not exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada
                        and y.estado = 'SCHEDULED' and (y.fecha at time zone 'UTC')::time = '00:00')
      and not exists (select 1 from public.quiniela q where q.partido_id = x.id)
      and x.id > 0
      and (x.fecha < now() + interval '2 days'
           or not exists (select 1 from public.liga_granada g
                           where g.estado in ('SCHEDULED', 'TIMED')
                             and g.fecha between w.ini - interval '36 hours' and w.fin + interval '36 hours'))
    order by x.temporada, x.jornada, md5(x.id::text || 'gummi-pleno15')
  ) e
  where l.id = e.id;

  return v_n;
end $$;

-- quitar los plenos al azar de jornadas que no han empezado y donde nadie ha puesto goles
-- (al llegar los partidos del Granada se elige el suyo; si no juega, vuelve a salir uno al azar)
update public.liga_partidos l set pleno15 = false
 where l.pleno15 and l.id > 0 and l.fecha > now()
   and not exists (select 1 from public.quiniela15 q where q.partido_id = l.id)
   and not exists (select 1 from public.liga_partidos y where y.temporada = l.temporada and y.jornada = l.jornada
                     and y.fecha <= now() and y.estado <> 'POSTPONED');
