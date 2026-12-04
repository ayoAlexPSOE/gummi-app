-- =====================================================================
-- GUMMI APP · Script 29: cartas (colección) calculadas en Supabase
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (aditivo):
--   * Tabla cartas_jugador: qué cartas tiene cada jugador y si ya abrió
--     el sobre. Una carta conseguida no se pierde nunca (aunque baje la media).
--   * perfiles.carta: la carta que cada uno lleva equipada (la ven todos).
--   * recalcular_cartas(): comprueba los retos de todos y apunta las cartas
--     nuevas. Por cada una manda el aviso "🎁 ¡Carta nueva!" (llega al móvil).
--     De momento (beta) ese aviso solo le llega al admin.
--     Se ejecuta sola cada 10 minutos (tarea "gummi-cartas").
--   * abrir_sobre(carta) y equipar_carta(carta): las usa la app.
--   * La primera vez apunta las cartas que ya tiene cada uno como abiertas
--     y sin avisos (para que no salten 20 sobres de golpe).
-- Para deshacerlo: 29_cartas_down.sql
-- Se puede ejecutar más de una vez.
-- =====================================================================

create table if not exists public.cartas_jugador (
  jugador_id    uuid        not null references public.perfiles(id) on delete cascade,
  carta_id      text        not null,
  conseguida_at timestamptz not null default now(),
  abierta       boolean     not null default false,
  primary key (jugador_id, carta_id)
);
alter table public.cartas_jugador enable row level security;
grant select on public.cartas_jugador to authenticated;
grant select, insert, update, delete on public.cartas_jugador to service_role;
drop policy if exists "cartas_jugador: ver" on public.cartas_jugador;
create policy "cartas_jugador: ver" on public.cartas_jugador for select to authenticated using (true);

alter table public.perfiles add column if not exists carta text;

-- Nombre bonito de cada carta para el aviso
create or replace function public.nombre_carta(p_id text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(
    (jsonb_build_object(
      'bronce','Bronce','plata','Plata','rayo','Rayo','oro','Oro','sangre','Sangre','cadenas','Desatado',
      'neon','Neón','conference','Conference','elite','Oro élite','europa','Europa','futuro','Futuro',
      'nextgen','Next gen','galactica','Galáctica','champions','Champions','tormenta','Tormenta',
      'trofeo','Orejona','toty','TOTY','icono','Balón de Oro',
      'doblete','Doblete','hattrick','Hat-trick','poker','Póker','racha','Imparable','invicto','Invicto',
      'mvp','MVP','goleador','Goleador','asistente','Asistente','veterano','Veterano','colores','Arcoíris',
      'navidad','Navidad','espiritu','Espíritu navideño','anonuevo','Año nuevo','halloween','Halloween',
      'lunasangre','Luna de sangre','casaencantada','Casa encantada','jugadormes','Jugador del mes',
      'invierno','Invierno','verano','Verano','coleccionista','Coleccionista'
    ) ->> p_id), p_id);
$$;

-- Medias actuales sin pedir ser admin (solo para uso interno: no se da a los usuarios).
-- Reutiliza notas_jugadores() haciéndose pasar un momento por un admin.
create or replace function public.medias_internas()
returns table (jugador_id uuid, nota numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid;
  v_sub   text := current_setting('request.jwt.claim.sub', true);
  v_clm   text := current_setting('request.jwt.claims', true);
begin
  select user_id into v_admin from public.perfiles where rol = 'admin' and user_id is not null limit 1;
  if v_admin is null then return; end if;
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  return query select n.jugador_id, n.nota from public.notas_jugadores() n;
  perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_clm, ''), true);
end;
$$;
revoke execute on function public.medias_internas() from public, anon, authenticated;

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
      ('plata', t.media >= 55), ('rayo', t.media >= 60), ('oro', t.media >= 65), ('sangre', t.media >= 68),
      ('cadenas', t.media >= 71), ('neon', t.media >= 73), ('conference', t.media >= 75), ('elite', t.media >= 77),
      ('europa', t.media >= 79), ('futuro', t.media >= 81), ('nextgen', t.media >= 83), ('galactica', t.media >= 85),
      ('champions', t.media >= 87), ('tormenta', t.media >= 89), ('trofeo', t.media >= 91), ('toty', t.media >= 93),
      ('icono', t.media >= 95),
      ('doblete', t.max_g >= 2), ('hattrick', t.max_g >= 3), ('poker', t.max_g >= 4),
      ('racha', t.max_v >= 5), ('invicto', t.max_i >= 10),
      ('mvp', t.mvps >= 1), ('goleador', t.goles >= 50), ('asistente', t.asist >= 30), ('veterano', t.partidos >= 50),
      ('colores', t.colores >= 4),
      ('navidad', t.gol_dic), ('espiritu', t.dic >= 3), ('anonuevo', t.ano_nuevo),
      ('halloween', t.halloween), ('lunasangre', t.gol_halloween), ('casaencantada', t.mvp_halloween),
      ('jugadormes', t.jugador_mes), ('invierno', t.invierno), ('verano', t.verano)
    ) as c(carta_id, ok)
    where coalesce(c.ok, false)
  )
  select c.jugador_id, c.carta_id from conds c
  where not exists (select 1 from public.cartas_jugador cj where cj.jugador_id = c.jugador_id and cj.carta_id = c.carta_id);

  -- Coleccionista: 20 cartas (sin contarse a sí misma)
  insert into _nuevas
  select x.jugador_id, 'coleccionista'
  from (
    select jugador_id, count(distinct carta_id) as n from (
      select jugador_id, carta_id from public.cartas_jugador where carta_id <> 'coleccionista'
      union select jugador_id, carta_id from _nuevas
    ) u group by jugador_id
  ) x
  where x.n >= 20
    and not exists (select 1 from public.cartas_jugador cj where cj.jugador_id = x.jugador_id and cj.carta_id = 'coleccionista');

  for r in select * from _nuevas loop
    insert into public.cartas_jugador (jugador_id, carta_id) values (r.jugador_id, r.carta_id)
    on conflict do nothing;
    if found then
      n := n + 1;
      -- Mientras las cartas estén solo en la beta, el aviso solo le llega al admin
      -- (al pasarlas a la app de la peña se quita esta línea)
      continue when not exists (select 1 from public.perfiles where id = r.jugador_id and rol = 'admin');
      perform public.avisar(r.jugador_id, 'carta', '🎁 ¡Carta nueva!',
        'Has desbloqueado la carta «' || public.nombre_carta(r.carta_id) || '». Abre el sobre para verla.',
        'sobre', null, 'carta:' || r.carta_id);
    end if;
  end loop;
  return n;
end;
$$;
revoke execute on function public.recalcular_cartas() from public, anon, authenticated;
grant  execute on function public.recalcular_cartas() to service_role;

-- La app: marcar un sobre como abierto (solo los tuyos)
create or replace function public.abrir_sobre(p_carta text)
returns void language sql security definer set search_path = '' as $$
  update public.cartas_jugador set abierta = true
  where carta_id = p_carta and jugador_id = (select id from public.perfiles where user_id = auth.uid());
$$;
revoke execute on function public.abrir_sobre(text) from public, anon;
grant  execute on function public.abrir_sobre(text) to authenticated;

-- La app: equipar una carta que tengas (null = la que toque por media)
create or replace function public.equipar_carta(p_carta text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := (select id from public.perfiles where user_id = auth.uid());
begin
  if p_carta is not null and not exists (select 1 from public.cartas_jugador where jugador_id = v_yo and carta_id = p_carta) then
    raise exception 'Esa carta todavía no la tienes';
  end if;
  update public.perfiles set carta = p_carta where id = v_yo;
end;
$$;
revoke execute on function public.equipar_carta(text) from public, anon;
grant  execute on function public.equipar_carta(text) to authenticated;

-- Primera vez: lo que ya tiene cada uno, como abierto y sin avisos
do $$
declare primera boolean := not exists (select 1 from public.cartas_jugador);
begin
  if primera then
    perform set_config('app.sin_avisos', '1', true);
    perform public.recalcular_cartas();
    update public.cartas_jugador set abierta = true;
    perform set_config('app.sin_avisos', '', true);
  end if;
end;
$$;

-- Tarea automática cada 10 minutos (necesita pg_cron, igual que el script 19)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'gummi-cartas';
    perform cron.schedule('gummi-cartas', '*/10 * * * *', 'select public.recalcular_cartas()');
  else
    raise notice 'pg_cron no está activado: las cartas no se comprobarán solas. Actívalo en Integrations > Cron.';
  end if;
end;
$$;
