-- =====================================================================
-- GUMMI APP · Script 35: monedas y apuestas a los partidos de la peña
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade cosas nuevas; no toca tablas ni funciones que ya existen):
--   * Tabla monedas_mov: cada movimiento de monedas (el saldo es la suma).
--     Todos empiezan con 1.000. Jugar un partido da +50 y ser MVP +100.
--     Si alguien baja de 100, una vez por semana recibe un rescate de +200.
--   * Tablas apuestas y apuestas_sel: las apuestas (sencillas o combinadas).
--   * cuotas_partido(): cuotas automáticas, solo con estadísticas de la peña
--     (medias de los equipos, goles por partido de cada uno, MVPs).
--   * apostar(): valida y guarda una apuesta (el servidor recalcula las cuotas).
--     Si juegas el partido, en "quién gana" solo puedes ir con tu equipo.
--   * resolver_apuestas(): paga las apuestas cuando hay resultado (y el MVP
--     cuando se cierra su votación). Se lanza sola cada 10 min.
--   * mi_saldo(), mis_apuestas(), ranking_monedas().
-- Todo con monedas de la app: nada de dinero real.
-- Para deshacerlo: 35_apuestas_down.sql
-- =====================================================================

-- ---------- Tablas ----------
create table if not exists public.monedas_mov (
  id          bigserial primary key,
  jugador_id  uuid not null references public.perfiles(id) on delete cascade,
  cantidad    integer not null,
  motivo      text not null,               -- inicio | apuesta | premio | partido | mvp | rescate
  ref         text not null,               -- evita pagar dos veces lo mismo
  created_at  timestamptz not null default now(),
  unique (jugador_id, ref)
);

create table if not exists public.apuestas (
  id          bigserial primary key,
  jugador_id  uuid not null references public.perfiles(id) on delete cascade,
  partido_id  bigint references public.partidos(id) on delete set null,
  importe     integer not null check (importe > 0),
  cuota       numeric(8,2) not null,
  estado      text not null default 'pendiente' check (estado in ('pendiente','ganada','perdida','anulada')),
  pago        integer,
  created_at  timestamptz not null default now(),
  resuelta_at timestamptz
);
create index if not exists apuestas_partido_idx on public.apuestas (partido_id);
create index if not exists apuestas_jugador_idx on public.apuestas (jugador_id);

create table if not exists public.apuestas_sel (
  id          bigserial primary key,
  apuesta_id  bigint not null references public.apuestas(id) on delete cascade,
  mercado     text not null check (mercado in ('ganador','mas','menos','marca','mvp')),
  opcion      text not null,               -- A | X | B | id del jugador | línea de goles
  cuota       numeric(8,2) not null,
  resultado   text check (resultado in ('ganada','perdida','anulada'))
);

alter table public.monedas_mov  enable row level security;
alter table public.apuestas     enable row level security;
alter table public.apuestas_sel enable row level security;

-- Cada uno ve lo suyo; el admin, todo. Escribir solo se puede con las funciones de abajo.
drop policy if exists "monedas: ver las mias" on public.monedas_mov;
create policy "monedas: ver las mias" on public.monedas_mov for select to authenticated
  using (jugador_id = public.mi_perfil_id() or public.es_admin());
drop policy if exists "apuestas: ver las mias" on public.apuestas;
create policy "apuestas: ver las mias" on public.apuestas for select to authenticated
  using (jugador_id = public.mi_perfil_id() or public.es_admin());
drop policy if exists "apuestas_sel: ver las mias" on public.apuestas_sel;
create policy "apuestas_sel: ver las mias" on public.apuestas_sel for select to authenticated
  using (exists (select 1 from public.apuestas a where a.id = apuesta_id
                 and (a.jugador_id = public.mi_perfil_id() or public.es_admin())));

-- ---------- Saldo ----------
create or replace function public._dar_monedas(p_jugador uuid, p_cant integer, p_motivo text, p_ref text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref) values (p_jugador, p_cant, p_motivo, p_ref)
  on conflict (jugador_id, ref) do nothing;
  return found;
end $$;

create or replace function public._saldo(p_jugador uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform public._dar_monedas(p_jugador, 1000, 'inicio', 'inicio');
  return coalesce((select sum(cantidad) from public.monedas_mov where jugador_id = p_jugador), 0);
end $$;

create or replace function public.mi_saldo()
returns integer language plpgsql security definer set search_path = '' as $$
declare v uuid := public.mi_perfil_id();
begin
  if v is null then return 0; end if;
  return public._saldo(v);
end $$;

-- ---------- Cuotas ----------
-- Devuelve todas las cuotas de un partido. Margen de la "casa" pequeño (6-10 %).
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

  -- media de cada equipo (con las medias públicas, redondeadas)
  select avg(coalesce(m.nota, 60)) filter (where x.equipo = 'A'), avg(coalesce(m.nota, 60)) filter (where x.equipo = 'B')
    into ma, mb
    from public.participaciones x left join public.medias_publicas() m on m.jugador_id = x.jugador_id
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
      from jug j left join public.medias_publicas() m on m.jugador_id = j.jugador_id
                 left join mvps mv on mv.votado_id = j.jugador_id
                 left join jugados ju on ju.jugador_id = j.jugador_id)
    select jugador_id, peso / sum(peso) over () as p from pesos
  loop
    mercado := 'mvp'; opcion := r.jugador_id::text; etiqueta := null;
    cuota := least(30, greatest(1.50, round(1 / (r.p * 1.10), 2)));
    return next;
  end loop;
end $$;

-- ---------- Apostar ----------
-- p_sels: [{"mercado":"ganador","opcion":"A"}, {"mercado":"marca","opcion":"<uuid>"}, ...]
create or replace function public.apostar(p_partido bigint, p_importe integer, p_sels jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id();
  v_p public.partidos;
  v_mi_eq text;
  v_saldo integer;
  v_total numeric := 1;
  v_id bigint;
  s jsonb;
  c record;
  v_n integer;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select * into v_p from public.partidos where id = p_partido;
  if v_p.id is null then raise exception 'Ese partido no existe'; end if;
  if v_p.estado <> 'equipos' or v_p.fecha <= now() then raise exception 'Las apuestas de este partido están cerradas'; end if;
  if p_importe is null or p_importe < 10 then raise exception 'La apuesta mínima es de 10 monedas'; end if;
  if jsonb_typeof(p_sels) <> 'array' or jsonb_array_length(p_sels) = 0 then raise exception 'Elige al menos una opción'; end if;
  if jsonb_array_length(p_sels) > 6 then raise exception 'Como mucho 6 selecciones por apuesta'; end if;

  -- nada repetido ni contradictorio
  select count(*) into v_n from (select distinct e->>'mercado' m, e->>'opcion' o from jsonb_array_elements(p_sels) e) t;
  if v_n <> jsonb_array_length(p_sels) then raise exception 'Hay una selección repetida'; end if;
  if (select count(*) from jsonb_array_elements(p_sels) e where e->>'mercado' in ('ganador')) > 1 then raise exception 'Solo un resultado por apuesta'; end if;
  if (select count(*) from jsonb_array_elements(p_sels) e where e->>'mercado' in ('mas','menos')) > 1 then raise exception 'Solo una apuesta de goles por apuesta'; end if;
  if (select count(*) from jsonb_array_elements(p_sels) e where e->>'mercado' = 'mvp') > 1 then raise exception 'Solo un MVP por apuesta'; end if;

  -- si juegas, en "quién gana" solo con tu equipo
  select equipo::text into v_mi_eq from public.participaciones where partido_id = p_partido and jugador_id = v_yo;
  if v_mi_eq is not null and exists (select 1 from jsonb_array_elements(p_sels) e where e->>'mercado' = 'ganador' and e->>'opcion' <> v_mi_eq) then
    raise exception 'Juegas este partido: en "quién gana" solo puedes ir con tu equipo';
  end if;

  -- saldo (con bloqueo para que no se gaste dos veces a la vez)
  perform pg_advisory_xact_lock(hashtext('saldo:' || v_yo::text));
  v_saldo := public._saldo(v_yo);
  if v_saldo < p_importe then raise exception 'No tienes monedas suficientes (tienes %)', v_saldo; end if;

  insert into public.apuestas (jugador_id, partido_id, importe, cuota) values (v_yo, p_partido, p_importe, 1) returning id into v_id;
  for s in select * from jsonb_array_elements(p_sels) loop
    select * into c from public.cuotas_partido(p_partido) q where q.mercado = s->>'mercado' and q.opcion = s->>'opcion';
    if c.cuota is null then raise exception 'Esa opción ya no está disponible'; end if;
    insert into public.apuestas_sel (apuesta_id, mercado, opcion, cuota) values (v_id, c.mercado, c.opcion, c.cuota);
    v_total := v_total * c.cuota;
  end loop;
  update public.apuestas set cuota = round(v_total, 2) where id = v_id;
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref) values (v_yo, -p_importe, 'apuesta', 'apuesta:' || v_id);
  return v_id;
end $$;

-- ---------- Resolver ----------
create or replace function public.resolver_apuestas()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record; ap record; v_n integer := 0; v_mvp uuid[]; v_goles integer; v_res text;
  v_pend integer; v_perd integer; v_cuota numeric;
begin
  -- selecciones pendientes de partidos con resultado
  for r in
    select s.id, s.mercado, s.opcion, p.id partido, p.goles_a, p.goles_b, p.votacion_hasta
    from public.apuestas_sel s join public.apuestas a on a.id = s.apuesta_id
    join public.partidos p on p.id = a.partido_id
    where s.resultado is null and a.estado = 'pendiente' and p.goles_a is not null and p.goles_b is not null
      and p.estado in ('jugado', 'cerrado')
  loop
    v_res := null;
    if r.mercado = 'ganador' then
      v_res := case when (r.opcion = 'A' and r.goles_a > r.goles_b) or (r.opcion = 'B' and r.goles_b > r.goles_a)
                      or (r.opcion = 'X' and r.goles_a = r.goles_b) then 'ganada' else 'perdida' end;
    elsif r.mercado in ('mas', 'menos') then
      v_res := case when (r.mercado = 'mas') = ((r.goles_a + r.goles_b) > r.opcion::numeric) then 'ganada' else 'perdida' end;
    elsif r.mercado = 'marca' then
      if not exists (select 1 from public.participaciones where partido_id = r.partido and jugador_id = r.opcion::uuid) then
        v_res := 'anulada';
      else
        select count(*) into v_goles from public.eventos where partido_id = r.partido and jugador_id = r.opcion::uuid and tipo = 'gol';
        v_res := case when v_goles > 0 then 'ganada' else 'perdida' end;
      end if;
    elsif r.mercado = 'mvp' and r.votacion_hasta is not null and r.votacion_hasta < now() then
      select array_agg(votado_id) into v_mvp from (
        select votado_id, rank() over (order by count(*) desc) rk from public.votos_mvp where partido_id = r.partido group by votado_id) t
      where rk = 1;
      v_res := case when v_mvp is null then 'anulada' when r.opcion::uuid = any(v_mvp) then 'ganada' else 'perdida' end;
    end if;
    if v_res is not null then update public.apuestas_sel set resultado = v_res where id = r.id; end if;
  end loop;

  -- cerrar apuestas: pierde si falla una; gana si están todas decididas
  for ap in select * from public.apuestas where estado = 'pendiente' loop
    if ap.partido_id is null then
      update public.apuestas set estado = 'anulada', pago = importe, resuelta_at = now() where id = ap.id;
      perform public._dar_monedas(ap.jugador_id, ap.importe, 'premio', 'pago:' || ap.id);
      v_n := v_n + 1; continue;
    end if;
    select count(*) filter (where resultado is null), count(*) filter (where resultado = 'perdida'),
           coalesce(exp(sum(ln(case when resultado = 'ganada' then cuota else 1 end))), 1)
      into v_pend, v_perd, v_cuota from public.apuestas_sel where apuesta_id = ap.id;
    if v_perd > 0 then
      update public.apuestas set estado = 'perdida', pago = 0, resuelta_at = now() where id = ap.id;
      v_n := v_n + 1;
    elsif v_pend = 0 then
      update public.apuestas
         set estado = case when v_cuota = 1 and not exists (select 1 from public.apuestas_sel where apuesta_id = ap.id and resultado = 'ganada') then 'anulada' else 'ganada' end,
             pago = floor(ap.importe * v_cuota), resuelta_at = now()
       where id = ap.id;
      perform public._dar_monedas(ap.jugador_id, floor(ap.importe * v_cuota)::int, 'premio', 'pago:' || ap.id);
      v_n := v_n + 1;
    end if;
  end loop;

  -- monedas por jugar (+50) y por ser MVP (+100), solo a quien ya tiene cuenta de monedas
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select x.jugador_id, 50, 'partido', 'jugar:' || x.partido_id
  from public.participaciones x join public.partidos p on p.id = x.partido_id
  where p.goles_a is not null and p.estado in ('jugado', 'cerrado')
    and exists (select 1 from public.monedas_mov m where m.jugador_id = x.jugador_id and m.ref = 'inicio')
    and p.fecha > (select min(created_at) from public.monedas_mov m where m.jugador_id = x.jugador_id)
  on conflict (jugador_id, ref) do nothing;

  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select t.votado_id, 100, 'mvp', 'mvp:' || t.partido_id
  from (select v.partido_id, v.votado_id, rank() over (partition by v.partido_id order by count(*) desc) rk
        from public.votos_mvp v join public.partidos p on p.id = v.partido_id
        where p.votacion_hasta < now() group by v.partido_id, v.votado_id) t
  join public.partidos p on p.id = t.partido_id
  where t.rk = 1
    and exists (select 1 from public.monedas_mov m where m.jugador_id = t.votado_id and m.ref = 'inicio')
    and p.fecha > (select min(created_at) from public.monedas_mov m where m.jugador_id = t.votado_id)
  on conflict (jugador_id, ref) do nothing;

  -- rescate semanal: quien tenga menos de 100 recibe 200 (una vez por semana)
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select jugador_id, 200, 'rescate', 'rescate:' || to_char(now(), 'IYYY-IW')
  from public.monedas_mov group by jugador_id having sum(cantidad) < 100
  on conflict (jugador_id, ref) do nothing;

  return v_n;
end $$;

-- ---------- Consultas para la app ----------
create or replace function public.mis_apuestas()
returns table (id bigint, partido_id bigint, fecha timestamptz, importe integer, cuota numeric, estado text, pago integer,
               created_at timestamptz, selecciones jsonb)
language sql security definer set search_path = '' stable as $$
  select a.id, a.partido_id, p.fecha, a.importe, a.cuota, a.estado, a.pago, a.created_at,
         (select jsonb_agg(jsonb_build_object('mercado', s.mercado, 'opcion', s.opcion, 'cuota', s.cuota, 'resultado', s.resultado) order by s.id)
            from public.apuestas_sel s where s.apuesta_id = a.id)
  from public.apuestas a left join public.partidos p on p.id = a.partido_id
  where a.jugador_id = public.mi_perfil_id()
  order by a.created_at desc
  limit 50;
$$;

create or replace function public.ranking_monedas()
returns table (jugador_id uuid, saldo integer)
language sql security definer set search_path = '' stable as $$
  select jugador_id, sum(cantidad)::int from public.monedas_mov group by jugador_id order by 2 desc;
$$;

revoke all on function public._dar_monedas(uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public._saldo(uuid) from public, anon, authenticated;
revoke all on function public.resolver_apuestas() from public, anon, authenticated;
revoke all on function public.mi_saldo() from public, anon;
revoke all on function public.cuotas_partido(bigint) from public, anon;
revoke all on function public.apostar(bigint, integer, jsonb) from public, anon;
revoke all on function public.mis_apuestas() from public, anon;
revoke all on function public.ranking_monedas() from public, anon;
grant execute on function public.mi_saldo() to authenticated;
grant execute on function public.cuotas_partido(bigint) to authenticated;
grant execute on function public.apostar(bigint, integer, jsonb) to authenticated;
grant execute on function public.mis_apuestas() to authenticated;
grant execute on function public.ranking_monedas() to authenticated;

-- Cada 10 minutos se pagan las apuestas que ya tengan resultado
do $$
begin
  if exists (select 1 from cron.job where jobname = 'gummi-apuestas') then
    perform cron.unschedule('gummi-apuestas');
  end if;
  perform cron.schedule('gummi-apuestas', '*/10 * * * *', 'select public.resolver_apuestas()');
end $$;
