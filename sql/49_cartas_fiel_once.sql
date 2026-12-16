-- =====================================================================
-- GUMMI APP · Script 49: dos cartas nuevas de logros
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (añade funciones nuevas y actualiza las dos que reparten y nombran las cartas):
--   * Carta «Fiel» (diseño Heritage): juega 25 partidos.
--   * Carta «Once ideal» (diseño Positional verde): sal 20 veces en el once ideal
--     (los 6 de campo mejor votados de cada partido, la misma regla que se ve en la app).
--   * _once_ideal_ids / _veces_once_ideal / veces_once_ideal: cuentan las veces que sale cada uno.
--   * recalcular_cartas(): igual que en el 48 (sin sobre, Coleccionista 45) + estas dos cartas.
--   * nombre_carta(): añade los dos nombres para el aviso.
-- No borra nada. Necesita el 48. Para deshacerlo: 49_cartas_fiel_once_down.sql
-- =====================================================================

-- Los 6 del once ideal de un partido (misma regla que once_ideal() del script 12, pero sin pedir
-- sesión, para poder usarla desde el reparto automático de cartas). Solo ids.
create or replace function public._once_ideal_ids(p_partido bigint)
returns setof uuid
language sql stable security definer set search_path = '' as $$
  with notas as (
    select x.votado_id as jid,
           round(avg(x.nota) filter (where x.n < 5 or (x.ra > 1 and x.rd > 1)), 2) as nota,
           max(x.n)::integer as n
    from (
      select v.votado_id, v.nota,
             row_number() over (partition by v.votado_id order by v.nota, v.id)      as ra,
             row_number() over (partition by v.votado_id order by v.nota desc, v.id) as rd,
             count(*)     over (partition by v.votado_id)                            as n
      from public.votos v
      where v.partido_id = p_partido
    ) x
    group by x.votado_id
  ),
  mvp as (
    select y.votado_id as jid
    from (
      select m.votado_id,
             rank() over (order by count(*) desc) as pos
      from public.votos_mvp m
      where m.partido_id = p_partido
      group by m.votado_id
    ) y
    where y.pos = 1
  ),
  ev as (
    select e.jugador_id as jid,
           count(*) filter (where e.tipo = 'gol')        as g,
           count(*) filter (where e.tipo = 'asistencia') as a
    from public.eventos e
    where e.partido_id = p_partido
    group by e.jugador_id
  ),
  cand as (
    select pa.jugador_id as jid,
           n.nota, n.n,
           coalesce(ev.g, 0) as g, coalesce(ev.a, 0) as a,
           (mvp.jid is not null) as es_mvp,
           coalesce(pa.posicion::text, pr.posicion::text) as pos,
           pa.equipo::text as equipo
    from public.participaciones pa
    join public.perfiles pr on pr.id = pa.jugador_id
    join notas n on n.jid = pa.jugador_id
    left join ev  on ev.jid  = pa.jugador_id
    left join mvp on mvp.jid = pa.jugador_id
    where pa.partido_id = p_partido
      and coalesce(pa.posicion::text, pr.posicion::text, '') <> 'portero'
  ),
  elegidos as (
    select c.*
    from cand c
    order by (case when c.es_mvp then 100 else 0 end) + c.nota desc,
             (c.g + c.a) desc
    limit 6
  )
  select e.jid from elegidos e
$$;
revoke execute on function public._once_ideal_ids(bigint) from public, anon, authenticated;

-- Veces que cada jugador ha salido en el once ideal (partidos con la votación ya cerrada)
create or replace function public._veces_once_ideal()
returns table (jugador_id uuid, veces integer)
language sql stable security definer set search_path = '' as $$
  select o.jid, count(*)::integer
  from public.partidos p
  cross join lateral public._once_ideal_ids(p.id) o(jid)
  where p.estado in ('jugado', 'cerrado') and p.votacion_hasta is not null and p.votacion_hasta < now()
  group by o.jid
$$;
revoke execute on function public._veces_once_ideal() from public, anon, authenticated;

-- Para la app: cuántas veces has salido tú (o quien sea) en el once ideal
create or replace function public.veces_once_ideal(p_jugador uuid)
returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select veces from public._veces_once_ideal() where jugador_id = p_jugador), 0)
$$;
grant execute on function public.veces_once_ideal(uuid) to authenticated;

create or replace function public.recalcular_cartas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer := 0;
  r record;
begin
  create temp table if not exists _nuevas (jugador_id uuid, carta_id text) on commit drop;
  truncate _nuevas;

  insert into _nuevas
  with
  jug as (   -- jugadores con cuenta (sin externos ni entrenadores)
    select id from public.perfiles
    where user_id is not null and not es_externo and activo and not coalesce(es_entrenador, false)
  ),
  jugados as (
    select p.id, p.goles_a, p.goles_b, p.color_a, p.color_b, p.votacion_hasta,
           (p.fecha at time zone 'Europe/Madrid') as f
    from public.partidos p
    where p.estado in ('jugado', 'cerrado') and p.goles_a is not null and p.goles_b is not null
  ),
  cerrados as (select * from jugados where votacion_hasta is not null and votacion_hasta < now()),
  pp as (
    select pa.jugador_id, j.id as partido_id, j.f,
           case when pa.equipo = 'A' then j.color_a else j.color_b end as color,
           sign(case when pa.equipo = 'A' then j.goles_a - j.goles_b else j.goles_b - j.goles_a end) as res
    from public.participaciones pa
    join jugados j on j.id = pa.partido_id
    join jug on jug.id = pa.jugador_id
  ),
  goles as (
    select e.jugador_id, e.partido_id, count(*) filter (where e.tipo = 'gol') as g, count(*) filter (where e.tipo = 'asistencia') as a
    from public.eventos e join jugados j on j.id = e.partido_id
    group by e.jugador_id, e.partido_id
  ),
  mvp as (   -- ganadores del MVP de cada partido cerrado (empates: todos)
    select x.partido_id, x.votado_id as jugador_id
    from (
      select m.partido_id, m.votado_id, rank() over (partition by m.partido_id order by count(*) desc) as pos
      from public.votos_mvp m join cerrados c on c.id = m.partido_id
      group by m.partido_id, m.votado_id
    ) x where x.pos = 1
  ),
  rachas as (   -- rachas de victorias y de partidos sin perder (en orden de fecha)
    select jugador_id,
           max(cnt) filter (where tipo = 'v') as max_v,
           max(cnt) filter (where tipo = 'i') as max_i
    from (
      select jugador_id, 'v' as tipo, grp, count(*) as cnt from (
        select jugador_id, res,
               row_number() over (partition by jugador_id order by f, partido_id)
             - row_number() over (partition by jugador_id, (res > 0) order by f, partido_id) as grp
        from pp) s where res > 0 group by jugador_id, grp
      union all
      select jugador_id, 'i', grp, count(*) from (
        select jugador_id, res,
               row_number() over (partition by jugador_id order by f, partido_id)
             - row_number() over (partition by jugador_id, (res >= 0) order by f, partido_id) as grp
        from pp) s where res >= 0 group by jugador_id, grp
    ) t group by jugador_id
  ),
  tot as (
    select jug.id as jugador_id,
           (select count(*) from pp where pp.jugador_id = jug.id) as partidos,
           (select coalesce(sum(g), 0) from goles where goles.jugador_id = jug.id) as goles,
           (select coalesce(sum(a), 0) from goles where goles.jugador_id = jug.id) as asist,
           (select coalesce(max(g), 0) from goles where goles.jugador_id = jug.id) as max_g,
           (select count(*) from mvp where mvp.jugador_id = jug.id) as mvps,
           (select count(distinct color) from pp where pp.jugador_id = jug.id and color is not null) as colores,
           coalesce((select max(c) from (select count(*) c from pp where pp.jugador_id = jug.id and extract(month from f) = 12 group by extract(year from f)) z), 0) as dic,
           exists (select 1 from pp join goles g on g.jugador_id = pp.jugador_id and g.partido_id = pp.partido_id and g.g > 0
                   where pp.jugador_id = jug.id and extract(month from pp.f) = 12) as gol_dic,
           exists (select 1 from pp where pp.jugador_id = jug.id and extract(month from f) = 1 and extract(day from f) <= 7) as ano_nuevo,
           exists (select 1 from pp where pp.jugador_id = jug.id and ((extract(month from f) = 10 and extract(day from f) >= 25) or (extract(month from f) = 11 and extract(day from f) <= 5))) as halloween,
           exists (select 1 from pp join goles g on g.jugador_id = pp.jugador_id and g.partido_id = pp.partido_id and g.g > 0
                   where pp.jugador_id = jug.id and ((extract(month from pp.f) = 10 and extract(day from pp.f) >= 25) or (extract(month from pp.f) = 11 and extract(day from pp.f) <= 5))) as gol_halloween,
           exists (select 1 from mvp join cerrados c on c.id = mvp.partido_id
                   where mvp.jugador_id = jug.id and ((extract(month from c.f) = 10 and extract(day from c.f) >= 25) or (extract(month from c.f) = 11 and extract(day from c.f) <= 5))) as mvp_halloween,
           exists (select 1 from pp where pp.jugador_id = jug.id and extract(month from f) in (1, 2)) as invierno,
           exists (select 1 from pp where pp.jugador_id = jug.id and extract(month from f) in (7, 8)) as verano,
           exists (   -- un mes con 2 o más partidos cerrados y él MVP de todos
             select 1 from (
               select date_trunc('month', c.f) as mes, count(*) as total,
                      count(*) filter (where exists (select 1 from mvp where mvp.partido_id = c.id and mvp.jugador_id = jug.id)) as suyos
               from cerrados c group by 1
             ) m where m.total >= 2 and m.suyos = m.total
           ) as jugador_mes,
           coalesce(rc.max_v, 0) as max_v, coalesce(rc.max_i, 0) as max_i,
           md.nota as media
    from jug
    left join rachas rc on rc.jugador_id = jug.id
    left join public.medias_internas() md on md.jugador_id = jug.id
  ),
  conds as (
    select t.jugador_id, c.carta_id
    from tot t
    cross join lateral (values
      ('bronce', true),
      ('cuero', t.media >= 35), ('fiesta', t.media >= 42), ('cristal', t.media >= 48), ('carmesi', t.media >= 52),
      ('plata', t.media >= 55), ('rayo', t.media >= 60), ('oro', t.media >= 65), ('sangre', t.media >= 68),
      ('cadenas', t.media >= 71), ('neon', t.media >= 73), ('conference', t.media >= 75), ('elite', t.media >= 77),
      ('europa', t.media >= 79), ('futuro', t.media >= 81), ('nextgen', t.media >= 83), ('galactica', t.media >= 85),
      ('champions', t.media >= 87), ('tormenta', t.media >= 89), ('trofeo', t.media >= 91), ('toty', t.media >= 93),
      ('icono', t.media >= 95),
      ('doblete', t.max_g >= 2), ('hattrick', t.max_g >= 3), ('poker', t.max_g >= 4),
      ('racha', t.max_v >= 5), ('invicto', t.max_i >= 10),
      ('mvp', t.mvps >= 1), ('goleador', t.goles >= 50), ('asistente', t.asist >= 30), ('veterano', t.partidos >= 50), ('fiel', t.partidos >= 25),
      ('colores', t.colores >= 4),
      ('navidad', t.gol_dic), ('espiritu', t.dic >= 3), ('anonuevo', t.ano_nuevo),
      ('halloween', t.halloween), ('lunasangre', t.gol_halloween), ('casaencantada', t.mvp_halloween),
      ('jugadormes', t.jugador_mes), ('invierno', t.invierno), ('verano', t.verano)
    ) as c(carta_id, ok)
    where coalesce(c.ok, false)
  )
  select c.jugador_id, c.carta_id from conds c
  where not exists (select 1 from public.cartas_jugador cj where cj.jugador_id = c.jugador_id and cj.carta_id = c.carta_id);

  -- Once ideal: haber salido 20 veces en el once ideal
  insert into _nuevas
  select o.jugador_id, 'onceideal' from public._veces_once_ideal() o
  where o.veces >= 20
    and not exists (select 1 from public.cartas_jugador cj where cj.jugador_id = o.jugador_id and cj.carta_id = 'onceideal')
    and not exists (select 1 from _nuevas n where n.jugador_id = o.jugador_id and n.carta_id = 'onceideal');

  -- Coleccionista: 45 cartas (sin contarse a sí misma; cuentan también las de la tienda)
  insert into _nuevas
  select x.jugador_id, 'coleccionista'
  from (
    select jugador_id, count(distinct carta_id) as n from (
      select jugador_id, carta_id from public.cartas_jugador where carta_id <> 'coleccionista'
      union select jugador_id, carta_id from _nuevas
    ) u group by jugador_id
  ) x
  where x.n >= 45
    and not exists (select 1 from public.cartas_jugador cj where cj.jugador_id = x.jugador_id and cj.carta_id = 'coleccionista');

  for r in select * from _nuevas loop
    -- ya no hay sobre: la carta entra directamente en la colección
    insert into public.cartas_jugador (jugador_id, carta_id, abierta) values (r.jugador_id, r.carta_id, true)
    on conflict do nothing;
    if found then
      n := n + 1;
      perform public.avisar(r.jugador_id, 'carta', '🃏 ¡Carta nueva!',
        'Has conseguido la carta «' || public.nombre_carta(r.carta_id) || '». Ya está en tu colección: póntela desde tu perfil.',
        'cartas', null, 'carta:' || r.carta_id);
    end if;
  end loop;
  return n;
end;
$$;
revoke execute on function public.recalcular_cartas() from public, anon, authenticated;
grant  execute on function public.recalcular_cartas() to service_role;


create or replace function public.nombre_carta(p_id text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(
    (jsonb_build_object(
      'bronce','Bronce','cuero','Cuero','fiesta','Fiesta','cristal','Cristal','carmesi','Carmesí','plata','Plata','rayo','Rayo','oro','Oro','sangre','Sangre','cadenas','Desatado',
      'neon','Neón','conference','Conference','elite','Oro élite','europa','Europa','futuro','Futuro',
      'nextgen','Next gen','galactica','Galáctica','champions','Champions','tormenta','Tormenta',
      'trofeo','Orejona','toty','TOTY','icono','Balón de Oro',
      'doblete','Doblete','hattrick','Hat-trick','poker','Póker','racha','Imparable','invicto','Invicto',
      'mvp','MVP','goleador','Goleador','asistente','Asistente','veterano','Veterano','colores','Arcoíris',
      'navidad','Navidad','espiritu','Espíritu navideño','anonuevo','Año nuevo','halloween','Halloween',
      'lunasangre','Luna de sangre','casaencantada','Casa encantada','jugadormes','Jugador del mes',
      'invierno','Invierno','verano','Verano','coleccionista','Coleccionista',
      'fiel','Fiel','onceideal','Once ideal'
    ) ->> p_id), p_id);
$$;
