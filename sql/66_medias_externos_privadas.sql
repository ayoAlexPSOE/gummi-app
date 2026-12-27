-- =====================================================================
-- GUMMI APP · Script 66: la media de los externos es privada
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 35 y el 44.
-- Qué hace:
--   1) medias_publicas(): deja de dar la media de los externos. Solo la recibe el admin (notas_jugadores).
--      Al vincular un externo a una cuenta deja de ser externo y su media pasa a ser pública, como la de todos.
--   2) cuotas_partido(): igual que en el 35, pero lee las medias por dentro, para que las cuotas
--      sigan contando con la de los externos. Las cuotas no cambian.
--   3) draft_turno(): nueva. Dice a qué capitán le toca. Antes lo calculaba cada móvil con las medias
--      de todos, y ahora los móviles ya no tienen la de los externos.
-- No crea, borra ni renombra tablas, columnas ni políticas. No toca votos, medias ni Gummis.
-- Para deshacerlo: 66_medias_externos_privadas_down.sql
-- =====================================================================

begin;

create or replace function public.medias_publicas()
returns table (jugador_id uuid, nota integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.jugador_id, round(m.nota)::integer from public.medias_internas() m
  join public.perfiles p on p.id = m.jugador_id and not p.es_externo where m.nota is not null;
$$;

create or replace function public.cuotas_partido(p_partido bigint)
returns table (mercado text, opcion text, etiqueta text, cuota numeric)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_p public.partidos;
  ma numeric; mb numeric; pa numeric; px numeric; pb numeric;
  n_hist integer; n_emp integer; lambda numeric; linea numeric; p_mas numeric; k integer;
  tasa_peña numeric;
  r record;
begin
  select * into v_p from public.partidos where id = p_partido;
  if v_p.id is null then return; end if;

  -- media de cada equipo (con las medias de todos, también las privadas de los externos)
  select avg(coalesce(m.nota, 60)) filter (where x.equipo = 'A'), avg(coalesce(m.nota, 60)) filter (where x.equipo = 'B')
    into ma, mb
    from public.participaciones x left join public.medias_internas() m on m.jugador_id = x.jugador_id
   where x.partido_id = p_partido;
  if ma is null or mb is null then return; end if;

  -- historial de la peña: partidos con resultado
  select count(*), count(*) filter (where goles_a = goles_b), avg(goles_a + goles_b)
    into n_hist, n_emp, lambda
    from public.partidos where goles_a is not null and goles_b is not null and id <> p_partido;

  -- 1) Quién gana: diferencia de media de los equipos; empates según lo que pasa en la peña
  px := (coalesce(n_emp, 0) + 2)::numeric / (coalesce(n_hist, 0) + 20);
  pa := 1 / (1 + power(10, -(ma - mb) / 12.0));
  pb := (1 - px) * (1 - pa);
  pa := (1 - px) * pa;
  mercado := 'ganador';
  opcion := 'A'; etiqueta := 'A'; cuota := greatest(1.05, round(1 / (pa * 1.06), 2)); return next;
  opcion := 'X'; etiqueta := 'Empate'; cuota := greatest(1.05, round(1 / (px * 1.06), 2)); return next;
  opcion := 'B'; etiqueta := 'B'; cuota := greatest(1.05, round(1 / (pb * 1.06), 2)); return next;

  -- 2) Goles totales: línea = media de goles de la peña (en .5); probabilidad con Poisson
  lambda := coalesce(lambda, 10);
  linea := floor(lambda) + 0.5;
  p_mas := 0; k := 0;
  -- P(goles <= floor(linea))
  for k in 0..floor(linea)::int loop
    p_mas := p_mas + exp(-lambda) * power(lambda, k) / factorial(k);
  end loop;
  p_mas := 1 - p_mas;
  mercado := 'mas';   opcion := linea::text; etiqueta := 'Más de ' || replace(linea::text, '.', ','); cuota := least(10, greatest(1.05, round(1 / (p_mas * 1.06), 2))); return next;
  mercado := 'menos'; opcion := linea::text; etiqueta := 'Menos de ' || replace(linea::text, '.', ','); cuota := least(10, greatest(1.05, round(1 / ((1 - p_mas) * 1.06), 2))); return next;

  -- 3) Quién marca: goles por partido de cada uno (los últimos pesan más) y,
  --    con pocos partidos, se tira hacia la media de la peña.
  select coalesce(sum(g)::numeric / nullif(count(*), 0), 1) into tasa_peña from (
    select x.partido_id, x.jugador_id, (select count(*) from public.eventos e where e.partido_id = x.partido_id and e.jugador_id = x.jugador_id and e.tipo = 'gol') g
    from public.participaciones x join public.partidos pp on pp.id = x.partido_id
    where pp.goles_a is not null and pp.id <> p_partido) t;

  for r in
    with jug as (select x.jugador_id from public.participaciones x where x.partido_id = p_partido),
    hist as (
      select x.jugador_id,
             power(0.85, row_number() over (partition by x.jugador_id order by pp.fecha desc) - 1) as w,
             (select count(*) from public.eventos e where e.partido_id = x.partido_id and e.jugador_id = x.jugador_id and e.tipo = 'gol') as g
      from public.participaciones x join public.partidos pp on pp.id = x.partido_id
      where pp.goles_a is not null and pp.id <> p_partido and x.jugador_id in (select jugador_id from jug))
    select j.jugador_id,
           (coalesce(sum(h.w * h.g), 0) + 3 * tasa_peña) / (coalesce(sum(h.w), 0) + 3) as tasa
    from jug j left join hist h on h.jugador_id = j.jugador_id
    group by j.jugador_id
  loop
    mercado := 'marca'; opcion := r.jugador_id::text; etiqueta := null;
    cuota := least(15, greatest(1.10, round(1 / ((1 - exp(-r.tasa)) * 1.08), 2)));
    return next;
  end loop;

  -- 4) MVP: media del jugador y las veces que ha sido MVP
  for r in
    with jug as (select x.jugador_id from public.participaciones x where x.partido_id = p_partido),
    ganadores as (
      select v.partido_id, v.votado_id,
             rank() over (partition by v.partido_id order by count(*) desc) rk
      from public.votos_mvp v join public.partidos pp on pp.id = v.partido_id
      where pp.votacion_hasta < now() and pp.id <> p_partido
      group by v.partido_id, v.votado_id),
    mvps as (select votado_id, count(*) n from ganadores where rk = 1 group by votado_id),
    jugados as (select x.jugador_id, count(*) n from public.participaciones x join public.partidos pp on pp.id = x.partido_id
                where pp.votacion_hasta < now() and pp.id <> p_partido group by x.jugador_id),
    pesos as (
      select j.jugador_id,
             exp((coalesce(m.nota, 60) - 70) / 8.0) * (1 + 3 * (coalesce(mv.n, 0) + 0.3) / (coalesce(ju.n, 0) + 2)) as peso
      from jug j left join public.medias_internas() m on m.jugador_id = j.jugador_id
                 left join mvps mv on mv.votado_id = j.jugador_id
                 left join jugados ju on ju.jugador_id = j.jugador_id)
    select jugador_id, peso / sum(peso) over () as p from pesos
  loop
    mercado := 'mvp'; opcion := r.jugador_id::text; etiqueta := null;
    cuota := least(30, greatest(1.50, round(1 / (r.p * 1.10), 2)));
    return next;
  end loop;
end $$;

create or replace function public.draft_turno(p_partido bigint)
returns text language sql stable security definer set search_path = '' as $$
  select public._draft_turno(p_partido)::text;
$$;
revoke all on function public.draft_turno(bigint) from public, anon;
grant execute on function public.draft_turno(bigint) to authenticated;

commit;
