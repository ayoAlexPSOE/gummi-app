-- =====================================================================
-- GUMMI APP · Script 51: quiniela de 15 (10 de 1ª + 4 de 2ª + el Granada como pleno al 15)
-- Pegar entero en Supabase > SQL Editor > New query > Run
-- Qué hace:
--   * Nueva tabla liga_segunda: los partidos de 2ª División. Los rellena sola la función
--     liga-sync (desde ESPN, gratis y sin clave).
--   * resolver_quiniela(): cuando una jornada de 1ª tiene ya todos sus horarios:
--       - si el Granada juega ese fin de semana, su partido es el pleno al 15 y se añaden
--         4 partidos de 2ª al azar (14 de 1/X/2 + pleno al 15);
--       - si el Granada no juega, se añaden 5 de 2ª y el pleno al 15 sale al azar entre los de 1ª.
--   * Premios nuevos: cada acierto +15 (antes 20), pleno al 15 +300 (antes 60) y
--     PLENO de jornada (los 14 y el pleno al 15) +10.000. Las jornadas antiguas siguen con su +300.
--   * Los partidos de 2ª se guardan en liga_partidos con el id en negativo para no chocar con los de 1ª.
--   * Quita el pleno al 15 ya elegido en jornadas que no han empezado y donde nadie ha puesto goles,
--     para que entren los de 2ª y el Granada.
-- No borra ni renombra nada. Para deshacerlo: 51_quiniela15_down.sql
-- =====================================================================

create table if not exists public.liga_segunda (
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
alter table public.liga_segunda enable row level security;
drop policy if exists "liga_segunda: ver" on public.liga_segunda;
create policy "liga_segunda: ver" on public.liga_segunda for select to authenticated using (true);

create or replace function public.resolver_quiniela()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0;
begin
  -- Partidos de 2ª que ya están en la quiniela: se ponen al día (hora, estado y goles) antes de corregir
  update public.liga_partidos l
     set fecha = g.fecha, estado = g.estado, goles_local = g.goles_local, goles_visitante = g.goles_visitante,
         escudo_local = coalesce(g.escudo_local, l.escudo_local), escudo_visitante = coalesce(g.escudo_visitante, l.escudo_visitante),
         actualizado = now()
    from public.liga_segunda g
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

  -- +15 por acierto
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 15, 'quiniela', 'quiniela:' || q.partido_id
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
  select q.jugador_id, 300, 'quiniela', 'q15:' || q.partido_id
  from public.quiniela15 q where q.resultado = 'acierto'
  on conflict (jugador_id, ref) do nothing;

  -- +300 por pleno en las jornadas antiguas (solo 1ª, antes del script 51)
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 300, 'pleno', 'pleno:' || l.temporada || ':' || l.jornada
  from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
  group by q.jugador_id, l.temporada, l.jornada
  having count(*) filter (where q.resultado = 'acierto') =
         (select count(*) from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado <> 'CANCELLED' and not x.pleno15)
     and not exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado not in ('FINISHED', 'CANCELLED'))
     and not exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.id < 0)
  on conflict (jugador_id, ref) do nothing;

  -- +10.000 por PLENO de jornada (quiniela de 15): los 14 1/X/2 acertados y también el pleno al 15
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 10000, 'pleno', 'pleno15:' || l.temporada || ':' || l.jornada
  from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
  where exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.id < 0)
  group by q.jugador_id, l.temporada, l.jornada
  having count(*) filter (where q.resultado = 'acierto') =
         (select count(*) from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado <> 'CANCELLED' and not x.pleno15)
     and not exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado not in ('FINISHED', 'CANCELLED'))
     and exists (select 1 from public.quiniela15 q15 join public.liga_partidos p on p.id = q15.partido_id
                  where q15.jugador_id = q.jugador_id and p.temporada = l.temporada and p.jornada = l.jornada and q15.resultado = 'acierto')
  on conflict (jugador_id, ref) do nothing;

  -- Partidos de 2ª (script 51). Los trae liga-sync de ESPN a liga_segunda.
  -- Cuando una jornada de 1ª tiene ya todos sus horarios, se le añaden partidos de 2ª de ese fin de semana
  -- (hasta 36 h antes o después) hasta llegar a 14 de 1/X/2. El del Granada es el pleno al 15;
  -- si el Granada no juega, el pleno al 15 sale al azar entre los de 1ª (más abajo).
  -- Si el Granada juega pero su hora aún no está fijada, se espera (salvo que falten menos de 2 días).
  create temporary table if not exists pg_temp._jor (temporada int, jornada int, ini timestamptz, fin timestamptz, n int) on commit drop;
  truncate pg_temp._jor;
  insert into pg_temp._jor
  select y.temporada, y.jornada, min(y.fecha), max(y.fecha), count(*)
  from public.liga_partidos y
  join lateral (
    select percentile_disc(0.5) within group (order by z.fecha) as centro
    from public.liga_partidos z
    where z.temporada = y.temporada and z.jornada = y.jornada and z.id > 0 and z.estado not in ('POSTPONED', 'CANCELLED')
  ) c on true
  where y.id > 0 and y.estado not in ('POSTPONED', 'CANCELLED') and y.fecha >= c.centro - interval '4 days'
  group by y.temporada, y.jornada;
  delete from pg_temp._jor j
   where exists (select 1 from public.liga_partidos y where y.temporada = j.temporada and y.jornada = j.jornada and (y.pleno15 or y.id < 0))
      or exists (select 1 from public.liga_partidos y where y.temporada = j.temporada and y.jornada = j.jornada
                   and y.estado = 'SCHEDULED' and (y.fecha at time zone 'UTC')::time = '00:00')
      or j.ini < now() + interval '1 hour'
      or (j.ini > now() + interval '2 days' and exists (
            select 1 from public.liga_segunda g
             where g.estado = 'SCHEDULED' and (g.local ilike '%granada%' or g.visitante ilike '%granada%')
               and g.fecha between j.ini - interval '36 hours' and j.fin + interval '36 hours'));

  -- el Granada: pleno al 15
  insert into public.liga_partidos (id, temporada, jornada, fecha, local, visitante, local_corto, visitante_corto,
                                    escudo_local, escudo_visitante, estado, goles_local, goles_visitante, pleno15, actualizado)
  select distinct on (j.temporada, j.jornada)
         -g.id, j.temporada, j.jornada, g.fecha, g.local, g.visitante, g.local_corto, g.visitante_corto,
         g.escudo_local, g.escudo_visitante, g.estado, g.goles_local, g.goles_visitante, true, now()
  from pg_temp._jor j join public.liga_segunda g on g.fecha between j.ini - interval '36 hours' and j.fin + interval '36 hours'
  where g.estado = 'TIMED' and g.fecha > now() + interval '1 hour' and (g.local ilike '%granada%' or g.visitante ilike '%granada%')
    and not exists (select 1 from public.liga_partidos y where y.id = -g.id)
  order by j.temporada, j.jornada, abs(extract(epoch from g.fecha - j.ini));

  -- relleno al azar con otros de 2ª hasta 14 de 1/X/2
  -- (con Granada: 10 de 1ª + 4 de 2ª; sin Granada uno de 1ª será el pleno al 15, así que van 5 de 2ª)
  insert into public.liga_partidos (id, temporada, jornada, fecha, local, visitante, local_corto, visitante_corto,
                                    escudo_local, escudo_visitante, estado, goles_local, goles_visitante, pleno15, actualizado)
  select -s.id, s.temporada, s.jornada, s.fecha, s.local, s.visitante, s.local_corto, s.visitante_corto,
         s.escudo_local, s.escudo_visitante, s.estado, s.goles_local, s.goles_visitante, false, now()
  from (
    select g.*, j.temporada, j.jornada,
           row_number() over (partition by j.temporada, j.jornada order by md5(g.id::text || 'gummi-segunda')) as orden,
           14 - j.n + case when exists (select 1 from public.liga_partidos y where y.temporada = j.temporada and y.jornada = j.jornada and y.pleno15) then 0 else 1 end as faltan
    from pg_temp._jor j join public.liga_segunda g on g.fecha between j.ini - interval '36 hours' and j.fin + interval '36 hours'
    where g.estado = 'TIMED' and g.fecha > now() + interval '1 hour'
      and not (g.local ilike '%granada%' or g.visitante ilike '%granada%')
      and not exists (select 1 from public.liga_partidos y where y.id = -g.id)
  ) s
  where s.orden <= s.faltan;

  -- Pleno al 15: un partido al azar de la jornada (en la app sale el último de la lista).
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
    where x.estado in ('SCHEDULED', 'TIMED') and x.fecha > now() + interval '1 hour'
      and x.fecha >= c.centro - interval '4 days'
      and not exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada and y.pleno15)
      and not exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada
                        and y.estado = 'SCHEDULED' and (y.fecha at time zone 'UTC')::time = '00:00')
      and not exists (select 1 from public.quiniela q where q.partido_id = x.id)
      and x.id > 0
      -- si se está esperando la hora del Granada, todavía no
      and (exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada and y.id < 0)
           or x.fecha < now() + interval '2 days'
           or not exists (select 1 from public.liga_segunda g where g.fecha between c.centro - interval '4 days' and c.centro + interval '4 days'))
    order by x.temporada, x.jornada, md5(x.id::text || 'gummi-pleno15')
  ) e
  where l.id = e.id;

  return v_n;
end $$;

-- quitar el pleno al 15 de jornadas que no han empezado y donde nadie ha puesto goles
update public.liga_partidos l set pleno15 = false
 where l.pleno15 and l.id > 0 and l.fecha > now()
   and not exists (select 1 from public.quiniela15 q where q.partido_id = l.id)
   and not exists (select 1 from public.liga_partidos y where y.temporada = l.temporada and y.jornada = l.jornada
                     and y.fecha <= now() and y.estado <> 'POSTPONED');
