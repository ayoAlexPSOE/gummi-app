-- Deshace el script 64: vuelve la función del 53 y, en las jornadas que cambió y no han empezado,
-- vuelve el pleno de antes con los goles que había puestos. Quita de esas jornadas los partidos de 2ª y lo marcado en ellos.
begin;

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

  -- Premios gordos (quiniela de 15), cuando la jornada ha terminado entera:
  --   los 14 y el pleno al 15: 25.000 · los 14: 2.500 · 13 aciertos: 1.500 · 12 aciertos: 1.000
  -- Con premio gordo no se cobran además los aciertos sueltos (+15 y +300): como esos ya se pagaron
  -- según acababan los partidos, aquí se paga solo la diferencia hasta el total del premio.
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select r.jugador_id, r.premio - r.ya, 'pleno', 'gordo:' || r.temporada || ':' || r.jornada
  from (
    select t.*,
           case when t.total - t.aciertos = 0 and t.p15 then 25000
                when t.total - t.aciertos = 0 then 2500
                when t.total - t.aciertos = 1 then 1500
                when t.total - t.aciertos = 2 then 1000 end as premio,
           coalesce((select sum(m.cantidad) from public.monedas_mov m
                      join public.liga_partidos x on x.temporada = t.temporada and x.jornada = t.jornada
                     where m.jugador_id = t.jugador_id
                       and m.ref in ('quiniela:' || x.id, 'q15:' || x.id)), 0) as ya
    from (
      select q.jugador_id, l.temporada, l.jornada,
             count(*) filter (where q.resultado = 'acierto' and not l.pleno15) as aciertos,
             (select count(*) from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada
                and x.estado <> 'CANCELLED' and not x.pleno15) as total,
             exists (select 1 from public.quiniela15 q15 join public.liga_partidos p on p.id = q15.partido_id
                      where q15.jugador_id = q.jugador_id and p.temporada = l.temporada and p.jornada = l.jornada
                        and q15.resultado = 'acierto') as p15
      from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
      where exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.id < 0)
        and not exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada
                          and x.estado not in ('FINISHED', 'CANCELLED'))
      group by q.jugador_id, l.temporada, l.jornada
    ) t
  ) r
  where r.premio is not null and r.premio > r.ya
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

create temporary table _vuelta on commit drop as
select c.partido_id, l.temporada, l.jornada from copia_v1.cambio64_plenos c join public.liga_partidos l on l.id = c.partido_id
where not exists (select 1 from public.liga_partidos y where y.temporada = l.temporada and y.jornada = l.jornada and y.estado not in ('POSTPONED', 'CANCELLED') and y.fecha <= now());

delete from public.quiniela15 q using public.liga_partidos l, _vuelta v where l.id = q.partido_id and l.id < 0 and l.temporada = v.temporada and l.jornada = v.jornada;
delete from public.quiniela q using public.liga_partidos l, _vuelta v where l.id = q.partido_id and l.id < 0 and l.temporada = v.temporada and l.jornada = v.jornada;
delete from public.liga_partidos l using _vuelta v where l.id < 0 and l.temporada = v.temporada and l.jornada = v.jornada;
delete from public.quiniela q using _vuelta v where q.partido_id = v.partido_id;
update public.liga_partidos l set pleno15 = true from _vuelta v where l.id = v.partido_id;
insert into public.quiniela15 select q.* from copia_v1.cambio64_q15 q join _vuelta v on v.partido_id = q.partido_id on conflict do nothing;
drop table copia_v1.cambio64_plenos, copia_v1.cambio64_q15;
commit;
