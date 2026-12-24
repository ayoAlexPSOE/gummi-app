-- =====================================================================
-- GUMMI APP · Script 64: el Granada vuelve a ser el pleno al 15
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 53.
-- Qué pasaba: si una jornada tenía todas sus horas antes de que llegaran los partidos de 2ª, el pleno
-- salía al azar entre los de 1ª y ya no se cambiaba: ni Granada ni los 4 de 2ª.
-- Qué hace:
--   1) resolver_quiniela(): igual que en el 53, pero ya no sortea el pleno mientras no estén los de 2ª
--      (salvo que falten menos de 2 días y no hayan llegado). Si el Granada no juega y todos los de 1ª
--      ya tienen pronósticos, el pleno sale de uno de 2ª, para no quedarse sin él.
--   2) En las jornadas sin empezar donde el Granada ya tiene hora y el pleno es otro de 1ª:
--      ese partido pasa a ser uno normal de 1/X/2. A quien ya le había puesto goles se le convierte
--      (2-1 pasa a ser un 1, 0-0 una X...). Un M-M no se puede convertir: tendrá que elegirlo.
--      Los demás pronósticos no se tocan. Se guarda copia de lo cambiado en copia_v1.
--   3) Mete el Granada de pleno y los 4 de 2ª.
-- No borra ni renombra tablas, columnas ni permisos. No toca Gummis.
-- Para deshacerlo: 64_granada_pleno_down.sql
-- =====================================================================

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
      -- solo si ya están puestos los de 2ª (y no jugaba el Granada), o si faltan menos de 2 días y no han llegado
      and (exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada and y.id < 0)
           or x.fecha < now() + interval '2 days')
    order by x.temporada, x.jornada, x.id < 0, md5(x.id::text || 'gummi-pleno15') -- de 1ª; si ya están todos marcados, uno de 2ª
  ) e
  where l.id = e.id;

  return v_n;
end $$;

-- Copia de lo que se va a cambiar
create schema if not exists copia_v1;
create table if not exists copia_v1.cambio64_plenos (partido_id bigint primary key);
create table if not exists copia_v1.cambio64_q15 as select * from public.quiniela15 where false;
alter table copia_v1.cambio64_plenos enable row level security;
alter table copia_v1.cambio64_q15 enable row level security;
revoke all on copia_v1.cambio64_plenos, copia_v1.cambio64_q15 from public, anon, authenticated;

-- Jornadas sin empezar, con el Granada con hora ese fin de semana, y con el pleno en un partido de 1ª
insert into copia_v1.cambio64_plenos
select l.id
from public.liga_partidos l
where l.pleno15 and l.id > 0 and l.estado = 'TIMED'
  and not exists (select 1 from public.liga_partidos y where y.temporada = l.temporada and y.jornada = l.jornada
                    and (y.id < 0 or (y.estado not in ('POSTPONED', 'CANCELLED') and y.fecha <= now() + interval '1 hour')))
  and exists (select 1 from public.liga_segunda g
               where g.estado = 'TIMED' and (g.local ilike '%granada%' or g.visitante ilike '%granada%')
                 and g.fecha > now() + interval '1 hour'
                 and g.fecha between (select min(y.fecha) from public.liga_partidos y where y.temporada = l.temporada and y.jornada = l.jornada and y.estado not in ('POSTPONED', 'CANCELLED')) - interval '36 hours'
                                 and (select max(y.fecha) from public.liga_partidos y where y.temporada = l.temporada and y.jornada = l.jornada and y.estado not in ('POSTPONED', 'CANCELLED')) + interval '36 hours')
on conflict do nothing;

insert into copia_v1.cambio64_q15
select q.* from public.quiniela15 q join copia_v1.cambio64_plenos c on c.partido_id = q.partido_id;

-- goles -> 1 / X / 2 (M cuenta como 3 o más)
insert into public.quiniela (jugador_id, partido_id, pron)
select q.jugador_id, q.partido_id, case when x.a > x.b then '1' when x.a < x.b then '2' else 'X' end
from public.quiniela15 q join copia_v1.cambio64_plenos c on c.partido_id = q.partido_id
cross join lateral (select replace(q.goles_local, 'M', '3')::int as a, replace(q.goles_visitante, 'M', '3')::int as b) x
where not (q.goles_local = 'M' and q.goles_visitante = 'M')
on conflict do nothing;
delete from public.quiniela15 q using copia_v1.cambio64_plenos c where c.partido_id = q.partido_id;
update public.liga_partidos l set pleno15 = false from copia_v1.cambio64_plenos c where c.partido_id = l.id;

select public.resolver_quiniela();

commit;

-- Comprobación: la próxima jornada. Tienen que salir 15 partidos, con el Granada como PLENO y 4 "2a".
select to_char(l.fecha at time zone 'Europe/Madrid', 'DD/MM HH24:MI') as hora,
       coalesce(l.local_corto, l.local) || ' - ' || coalesce(l.visitante_corto, l.visitante) as partido,
       case when l.pleno15 then 'PLENO' when l.id < 0 then '2a' else '' end as tipo,
       (select count(*) from public.quiniela q where q.partido_id = l.id) + (select count(*) from public.quiniela15 q where q.partido_id = l.id) as pronosticos
from public.liga_partidos l
join (select temporada, jornada from public.liga_partidos where id > 0 and fecha > now() and estado = 'TIMED' order by fecha limit 1) j using (temporada, jornada)
order by l.pleno15, l.id < 0, l.fecha;
