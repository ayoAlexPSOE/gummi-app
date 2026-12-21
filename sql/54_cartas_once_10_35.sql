-- =====================================================================
-- GUMMI APP · Script 54: dos cartas nuevas por salir en el once ideal
--   * «Habitual del once» (diseño azul cristal): sal 10 veces en el once ideal
--   * «Leyenda del once» (diseño rojo y oro): sal 35 veces en el once ideal
--   (la «Once ideal» de 20 veces sigue igual)
-- Qué hace: vuelve a crear recalcular_cartas() igual que en el 49 añadiendo estas dos,
-- y nombre_carta() con sus nombres. Al final reparte las que ya se hayan ganado.
-- No borra ni renombra nada. Necesita el 49. Para deshacerlo: 54_cartas_once_10_35_down.sql
-- =====================================================================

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

  -- Habitual del once (10 veces) y Leyenda del once (35 veces) — script 54
  insert into _nuevas
  select o.jugador_id, v.carta from public._veces_once_ideal() o
  join (values ('onceideal10', 10), ('onceideal35', 35)) v(carta, minimo) on o.veces >= v.minimo
  where not exists (select 1 from public.cartas_jugador cj where cj.jugador_id = o.jugador_id and cj.carta_id = v.carta)
    and not exists (select 1 from _nuevas n where n.jugador_id = o.jugador_id and n.carta_id = v.carta);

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
      'fiel','Fiel','onceideal','Once ideal','onceideal10','Habitual del once','onceideal35','Leyenda del once'
    ) ->> p_id), p_id);
$$;

select public.recalcular_cartas();
