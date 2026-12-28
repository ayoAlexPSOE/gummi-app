-- =====================================================================
-- GUMMI APP · Script 67: juego de penaltis entre jugadores
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 35 y el 57.
-- Qué hace (solo añade cosas nuevas; no toca nada de lo que ya hay):
--   * Tabla penaltis: cada duelo. Nadie la puede leer directamente, ni siquiera desde la app:
--     lo que ha elegido el otro solo se sabe cuando la tanda ya se ha jugado.
--   * penalti_retar(): retas a alguien con tus 5 tiros y tus 5 paradas (I, C o D) y, si queréis,
--     con Gummis (de 0 a 1.000). Lo que te juegas se aparta en ese momento.
--   * penalti_responder(): el otro elige lo suyo, pone lo mismo y se juega la tanda.
--     Es gol si el portero no va a ese lado. Si empatáis, muerte súbita al azar. El ganador se lo lleva todo.
--   * penalti_rechazar(): el rival rechaza o el que reta lo cancela. Se devuelven los Gummis.
--   * penaltis_caducar(): a las 48 h sin respuesta el reto caduca y se devuelven. Se ejecuta sola cada 10 min.
--   * penaltis_mios(), penalti_visto() y penaltis_ranking(): lo que enseña la pantalla.
--   * Avisa cuando te retan, cuando responden, y cuando lo rechazan o caduca.
-- No crea Gummis: lo que gana uno es lo que pierde el otro.
-- Para deshacerlo: 67_penaltis_down.sql (devuelve lo que esté apartado)
-- =====================================================================

begin;

create table if not exists public.penaltis (
  id          bigserial primary key,
  retador     uuid not null references public.perfiles(id) on delete cascade,
  rival       uuid not null references public.perfiles(id) on delete cascade,
  importe     integer not null default 0 check (importe between 0 and 1000),
  estado      text not null default 'pendiente' check (estado in ('pendiente','jugado','rechazado','cancelado','caducado')),
  tiros_a     text not null check (tiros_a ~ '^[ICD]{5}$'),    -- los del que reta
  paradas_a   text not null check (paradas_a ~ '^[ICD]{5}$'),
  tiros_b     text check (tiros_b ~ '^[ICD]{5}$'),             -- los del rival
  paradas_b   text check (paradas_b ~ '^[ICD]{5}$'),
  ms_tiros_a  text not null default '',                        -- muerte súbita (al azar)
  ms_paradas_a text not null default '',
  ms_tiros_b  text not null default '',
  ms_paradas_b text not null default '',
  goles_a     integer,
  goles_b     integer,
  ganador     uuid references public.perfiles(id) on delete set null,
  visto_a     boolean not null default false,
  created_at  timestamptz not null default now(),
  jugado_at   timestamptz,
  check (retador <> rival)
);
create index if not exists penaltis_retador_idx on public.penaltis (retador, estado);
create index if not exists penaltis_rival_idx on public.penaltis (rival, estado);
alter table public.penaltis enable row level security;   -- sin políticas: solo se llega por las funciones
revoke all on public.penaltis from public, anon, authenticated;
grant all on public.penaltis to service_role;
grant usage, select on sequence public.penaltis_id_seq to service_role;

create or replace function public._penalti_nombre(p uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(apodo, ''), nombre) from public.perfiles where id = p;
$$;

-- Goles de una tanda: cada tiro que no coincide con la parada
create or replace function public._penalti_goles(p_tiros text, p_paradas text)
returns integer language sql immutable set search_path = '' as $$
  select count(*)::integer from generate_series(1, length(p_tiros)) i where substr(p_tiros, i, 1) <> substr(p_paradas, i, 1);
$$;

-- ---------- Retar ----------
create or replace function public.penalti_retar(p_rival uuid, p_importe integer, p_tiros text, p_paradas text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); v_imp integer := coalesce(p_importe, 0); v_saldo integer; v_id bigint;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  if p_rival is null or p_rival = v_yo then raise exception 'Elige a otro jugador'; end if;
  if not exists (select 1 from public.perfiles where id = p_rival and activo and user_id is not null and not es_externo) then
    raise exception 'Ese jugador no puede jugar: no tiene cuenta';
  end if;
  if v_imp < 0 or v_imp > 1000 then raise exception 'Se pueden jugar de 0 a 1.000 Gummis'; end if;
  if coalesce(p_tiros, '') !~ '^[ICD]{5}$' or coalesce(p_paradas, '') !~ '^[ICD]{5}$' then raise exception 'Elige los 5 tiros y las 5 paradas'; end if;

  perform pg_advisory_xact_lock(hashtext('saldo:' || v_yo::text));
  if exists (select 1 from public.penaltis where retador = v_yo and rival = p_rival and estado = 'pendiente') then
    raise exception 'Ya le has retado. Espera a que responda';
  end if;
  if (select count(*) from public.penaltis where retador = v_yo and estado = 'pendiente') >= 5 then
    raise exception 'Tienes 5 retos sin responder. Cancela alguno o espera';
  end if;
  v_saldo := public._saldo(v_yo);
  if v_saldo < v_imp then raise exception 'No tienes Gummis suficientes (tienes %)', v_saldo; end if;

  insert into public.penaltis (retador, rival, importe, tiros_a, paradas_a) values (v_yo, p_rival, v_imp, p_tiros, p_paradas) returning id into v_id;
  if v_imp > 0 then perform public._dar_monedas(v_yo, -v_imp, 'penaltis', 'penalti:' || v_id); end if;
  perform public.avisar(p_rival, 'penaltis', '🥅 ' || public._penalti_nombre(v_yo) || ' te reta a penaltis',
    case when v_imp > 0 then 'Os jugáis ' || public._gummis(v_imp) || ' cada uno. ' else 'Es un amistoso. ' end || 'Tienes 48 horas para responder.',
    'penaltis', v_id, 'penalti:' || v_id);
  return v_id;
end $$;

-- ---------- Cómo ve un duelo cada uno ----------
create or replace function public._penalti_json(d public.penaltis, p_yo uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', d.id, 'retador', d.retador, 'rival', d.rival, 'importe', d.importe, 'estado', d.estado,
      'created_at', d.created_at, 'caduca', d.created_at + interval '48 hours')
    || case when d.estado = 'jugado' then jsonb_build_object(
      'tiros_a', d.tiros_a, 'paradas_a', d.paradas_a, 'tiros_b', d.tiros_b, 'paradas_b', d.paradas_b,
      'ms_tiros_a', d.ms_tiros_a, 'ms_paradas_a', d.ms_paradas_a, 'ms_tiros_b', d.ms_tiros_b, 'ms_paradas_b', d.ms_paradas_b,
      'goles_a', d.goles_a, 'goles_b', d.goles_b, 'ganador', d.ganador, 'jugado_at', d.jugado_at,
      'visto', d.visto_a or d.retador <> p_yo) else '{}'::jsonb end;
$$;

-- ---------- Responder: se juega la tanda ----------
create or replace function public.penalti_responder(p_id bigint, p_tiros text, p_paradas text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id(); d public.penaltis; v_saldo integer;
  ga integer; gb integer; ta text; pa text; tb text; pb text;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select * into d from public.penaltis where id = p_id for update;
  if d.id is null or d.rival <> v_yo then raise exception 'Ese reto no es para ti'; end if;
  if d.estado <> 'pendiente' then raise exception 'Ese reto ya no está disponible'; end if;
  if d.created_at < now() - interval '48 hours' then raise exception 'Ese reto ha caducado'; end if;
  if coalesce(p_tiros, '') !~ '^[ICD]{5}$' or coalesce(p_paradas, '') !~ '^[ICD]{5}$' then raise exception 'Elige los 5 tiros y las 5 paradas'; end if;
  if d.importe > 0 then
    perform pg_advisory_xact_lock(hashtext('saldo:' || v_yo::text));
    v_saldo := public._saldo(v_yo);
    if v_saldo < d.importe then raise exception 'No tienes Gummis suficientes (tienes %)', v_saldo; end if;
    perform public._dar_monedas(v_yo, -d.importe, 'penaltis', 'penalti:' || d.id);
  end if;

  d.tiros_b := p_tiros; d.paradas_b := p_paradas;
  ga := public._penalti_goles(d.tiros_a, d.paradas_b);
  gb := public._penalti_goles(d.tiros_b, d.paradas_a);
  -- empate: muerte súbita, un tiro cada uno al azar hasta que uno marque y el otro no
  while ga = gb loop
    ta := substr('ICD', 1 + floor(random() * 3)::int, 1); pa := substr('ICD', 1 + floor(random() * 3)::int, 1);
    tb := substr('ICD', 1 + floor(random() * 3)::int, 1); pb := substr('ICD', 1 + floor(random() * 3)::int, 1);
    if length(d.ms_tiros_a) >= 7 then  -- que no se haga eterna: a la octava se decide sí o sí
      if random() < 0.5 then ta := 'I'; pb := 'D'; tb := 'C'; pa := 'C'; else ta := 'C'; pb := 'C'; tb := 'I'; pa := 'D'; end if;
    end if;
    d.ms_tiros_a := d.ms_tiros_a || ta; d.ms_paradas_a := d.ms_paradas_a || pa;
    d.ms_tiros_b := d.ms_tiros_b || tb; d.ms_paradas_b := d.ms_paradas_b || pb;
    if ta <> pb then ga := ga + 1; end if;
    if tb <> pa then gb := gb + 1; end if;
  end loop;

  update public.penaltis set tiros_b = d.tiros_b, paradas_b = d.paradas_b, ms_tiros_a = d.ms_tiros_a, ms_paradas_a = d.ms_paradas_a,
    ms_tiros_b = d.ms_tiros_b, ms_paradas_b = d.ms_paradas_b, goles_a = ga, goles_b = gb,
    ganador = case when ga > gb then retador else rival end, estado = 'jugado', jugado_at = now()
  where id = d.id returning * into d;
  if d.importe > 0 then perform public._dar_monedas(d.ganador, d.importe * 2, 'penaltis', 'penalti-premio:' || d.id); end if;
  -- sin decir quién ha ganado: que vea la tanda
  perform public.avisar(d.retador, 'penaltis', '🥅 ' || public._penalti_nombre(v_yo) || ' ha aceptado tu reto',
    'Ya se ha jugado la tanda. Entra a ver quién gana.', 'penaltis', d.id, 'penalti-jugado:' || d.id);
  return public._penalti_json(d, v_yo);
end $$;

-- ---------- Rechazar (el rival) o cancelar (el que reta) ----------
create or replace function public.penalti_rechazar(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); d public.penaltis;
begin
  select * into d from public.penaltis where id = p_id for update;
  if v_yo is null or d.id is null or v_yo not in (d.retador, d.rival) then raise exception 'Ese reto no es tuyo'; end if;
  if d.estado <> 'pendiente' then raise exception 'Ese reto ya no está disponible'; end if;
  update public.penaltis set estado = case when v_yo = d.rival then 'rechazado' else 'cancelado' end where id = d.id;
  if d.importe > 0 then perform public._dar_monedas(d.retador, d.importe, 'penaltis', 'penalti-dev:' || d.id); end if;
  if v_yo = d.rival then
    perform public.avisar(d.retador, 'penaltis', '🙅 ' || public._penalti_nombre(v_yo) || ' ha rechazado tu reto',
      case when d.importe > 0 then 'Te hemos devuelto ' || public._gummis(d.importe) || '.' else 'Reta a otro.' end,
      'penaltis', d.id, 'penalti-no:' || d.id);
  else  -- cancelado: el aviso al rival ya no vale
    delete from public.notificaciones where usuario_id = d.rival and clave = 'penalti:' || d.id;
  end if;
end $$;

create or replace function public.penaltis_caducar()
returns integer language plpgsql security definer set search_path = '' as $$
declare d public.penaltis; n integer := 0;
begin
  for d in select * from public.penaltis where estado = 'pendiente' and created_at < now() - interval '48 hours' for update skip locked loop
    update public.penaltis set estado = 'caducado' where id = d.id;
    if d.importe > 0 then perform public._dar_monedas(d.retador, d.importe, 'penaltis', 'penalti-dev:' || d.id); end if;
    perform public.avisar(d.retador, 'penaltis', '⌛ ' || public._penalti_nombre(d.rival) || ' no ha respondido a tu reto',
      case when d.importe > 0 then 'Te hemos devuelto ' || public._gummis(d.importe) || '.' else 'El reto ha caducado.' end,
      'penaltis', d.id, 'penalti-cad:' || d.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- Lo que enseña la pantalla ----------
create or replace function public.penaltis_mios()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._penalti_json(x.d, public.mi_perfil_id()) order by (x.d).id desc), '[]'::jsonb)
  from (
    (select p as d from public.penaltis p where public.mi_perfil_id() in (p.retador, p.rival)
      and p.estado = 'pendiente' and p.created_at > now() - interval '48 hours')
    union all
    (select p from public.penaltis p where public.mi_perfil_id() in (p.retador, p.rival) and p.estado = 'jugado' order by p.id desc limit 30)
  ) x;
$$;

create or replace function public.penalti_visto(p_id bigint)
returns void language sql security definer set search_path = '' as $$
  update public.penaltis set visto_a = true where id = p_id and retador = public.mi_perfil_id() and estado = 'jugado';
$$;

-- Clasificación, por dónde suele tirar y parar cada uno (sin la muerte súbita, que es al azar)
-- y cómo vas contra él. Solo con tandas jugadas; las que aún no has visto no cuentan para ti.
create or replace function public.penaltis_ranking()
returns table (jugador_id uuid, jugados integer, ganados integer, goles integer, paradas integer,
               tira_i integer, tira_c integer, tira_d integer, para_i integer, para_c integer, para_d integer,
               le_ganas integer, te_gana integer)
language sql stable security definer set search_path = '' as $$
  with yo as (select public.mi_perfil_id() as id),
  d as (select p.* from public.penaltis p, yo where p.estado = 'jugado' and (p.visto_a or p.retador <> yo.id)),
  l as (
    select retador as j, rival as r, ganador, goles_a as g, public._penalti_goles(tiros_b, paradas_a) as enc,
           5 as rec, tiros_a as t, paradas_a as s from d
    union all
    select rival, retador, ganador, goles_b, public._penalti_goles(tiros_a, paradas_b), 5, tiros_b, paradas_b from d
  )
  select l.j, count(*)::int, count(*) filter (where l.ganador = l.j)::int, sum(l.g)::int, sum(l.rec - l.enc)::int,
    sum(length(l.t) - length(replace(l.t, 'I', '')))::int, sum(length(l.t) - length(replace(l.t, 'C', '')))::int, sum(length(l.t) - length(replace(l.t, 'D', '')))::int,
    sum(length(l.s) - length(replace(l.s, 'I', '')))::int, sum(length(l.s) - length(replace(l.s, 'C', '')))::int, sum(length(l.s) - length(replace(l.s, 'D', '')))::int,
    count(*) filter (where l.r = (select id from yo) and l.ganador = l.r)::int,
    count(*) filter (where l.r = (select id from yo) and l.ganador = l.j)::int
  from l group by l.j;
$$;

revoke all on function public._penalti_nombre(uuid), public._penalti_goles(text, text), public._penalti_json(public.penaltis, uuid),
  public.penaltis_caducar() from public, anon, authenticated;
revoke all on function public.penalti_retar(uuid, integer, text, text), public.penalti_responder(bigint, text, text), public.penalti_rechazar(bigint),
  public.penaltis_mios(), public.penalti_visto(bigint), public.penaltis_ranking() from public, anon;
grant execute on function public.penalti_retar(uuid, integer, text, text), public.penalti_responder(bigint, text, text), public.penalti_rechazar(bigint),
  public.penaltis_mios(), public.penalti_visto(bigint), public.penaltis_ranking() to authenticated;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'gummi-penaltis') then perform cron.unschedule('gummi-penaltis'); end if;
  perform cron.schedule('gummi-penaltis', '3,13,23,33,43,53 * * * *', 'select public.penaltis_caducar()');
end $$;

commit;
