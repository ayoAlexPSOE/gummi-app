-- =====================================================================
-- GUMMI APP · Script 68: la ruleta
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 35.
-- Qué hace (solo añade cosas nuevas; no toca nada de lo que ya hay):
--   * Tabla ruleta_tiradas: cada tirada, con lo apostado, el número y el premio. Solo se llega por las funciones.
--   * ruleta_girar(): cobra lo apostado, saca el número (del 0 al 36, al azar y en el servidor) y paga.
--     Paga como una ruleta europea: pleno 35 a 1, caballo 17, calle 11, cuadro 8, seisena 5,
--     docena y columna 2, y rojo/negro, par/impar, falta/pasa 1 a 1. Con el 0 pierden las sencillas.
--   * Límites: 200 Gummis por tirada, 50 a un número solo (100 a un caballo, 150 a una calle) y 10 tiradas al día.
--   * ruleta_estado() y ruleta_ranking(): lo que enseña la pantalla.
-- A la larga la ruleta se queda con un 2,7 % de lo que se juega, como las de verdad.
-- Para deshacerlo: 68_ruleta_down.sql
-- =====================================================================

begin;

create table if not exists public.ruleta_tiradas (
  id         bigserial primary key,
  jugador_id uuid not null references public.perfiles(id) on delete cascade,
  numero     integer not null check (numero between 0 and 36),
  apuestas   jsonb not null,              -- {"rojo": 50, "p17": 10, ...}
  apostado   integer not null check (apostado > 0),
  premio     integer not null default 0,  -- lo que se cobra, con lo apostado dentro
  created_at timestamptz not null default now()
);
create index if not exists ruleta_tiradas_jugador_idx on public.ruleta_tiradas (jugador_id, created_at desc);
alter table public.ruleta_tiradas enable row level security;   -- sin políticas: solo se llega por las funciones
revoke all on public.ruleta_tiradas from public, anon, authenticated;
grant all on public.ruleta_tiradas to service_role;
grant usage, select on sequence public.ruleta_tiradas_id_seq to service_role;

-- Los números que cubre una apuesta, o vacío si no existe en la mesa.
-- p17 pleno · c8-11 caballo · k7 calle (7-8-9) · q1 cuadro (1-2-4-5) · s1 seisena (1 a 6)
-- d1..d3 docenas · l1..l3 columnas · rojo negro par impar falta (1-18) pasa (19-36)
create or replace function public._ruleta_numeros(k text)
returns integer[] language plpgsql immutable set search_path = '' as $$
declare a integer; b integer;
begin
  case k
    when 'rojo'  then return array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
    when 'negro' then return array[2,4,6,8,10,11,13,15,17,20,22,24,26,28,29,31,33,35];
    when 'par'   then return array(select generate_series(2, 36, 2));
    when 'impar' then return array(select generate_series(1, 35, 2));
    when 'falta' then return array(select generate_series(1, 18));
    when 'pasa'  then return array(select generate_series(19, 36));
    when 'd1' then return array(select generate_series(1, 12));
    when 'd2' then return array(select generate_series(13, 24));
    when 'd3' then return array(select generate_series(25, 36));
    when 'l1' then return array(select generate_series(1, 34, 3));
    when 'l2' then return array(select generate_series(2, 35, 3));
    when 'l3' then return array(select generate_series(3, 36, 3));
    else null;
  end case;
  if k ~ '^c(0|[1-9][0-9]?)-[1-9][0-9]?$' then
    a := split_part(substr(k, 2), '-', 1)::int; b := split_part(k, '-', 2)::int;
    if b <= 36 and ((a = 0 and b <= 3) or (a > 0 and b = a + 1 and a % 3 <> 0) or (a > 0 and b = a + 3)) then return array[a, b]; end if;
    return null;
  end if;
  if k !~ '^[pkqs](0|[1-9][0-9]?)$' then return null; end if;
  a := substr(k, 2)::int;
  case left(k, 1)
    when 'p' then if a <= 36 then return array[a]; end if;
    when 'k' then if a % 3 = 1 and a <= 34 then return array[a, a+1, a+2]; end if;
    when 'q' then if a > 0 and a % 3 <> 0 and a <= 32 then return array[a, a+1, a+3, a+4]; end if;
    when 's' then if a % 3 = 1 and a <= 31 then return array[a, a+1, a+2, a+3, a+4, a+5]; end if;
  end case;
  return null;
end $$;

create or replace function public._ruleta_quedan(p uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(0, 10 - count(*)::integer) from public.ruleta_tiradas
  where jugador_id = p and created_at >= date_trunc('day', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid';
$$;

-- ---------- Girar ----------
create or replace function public.ruleta_girar(p_apuestas jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id(); v_total integer := 0; v_premio integer := 0; v_saldo integer; v_num integer; v_id bigint;
  r record; v_imp integer; v_nums integer[]; v_gan text[] := '{}';
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  if p_apuestas is null or jsonb_typeof(p_apuestas) <> 'object' or p_apuestas = '{}'::jsonb then raise exception 'Pon alguna ficha en la mesa'; end if;
  perform pg_advisory_xact_lock(hashtext('saldo:' || v_yo::text));
  if public._ruleta_quedan(v_yo) < 1 then raise exception 'Ya has gastado tus 10 tiradas de hoy. Vuelve mañana'; end if;

  for r in select key, value from jsonb_each_text(p_apuestas) loop
    v_nums := public._ruleta_numeros(r.key);
    if v_nums is null then raise exception 'Esa apuesta no existe'; end if;
    if r.value !~ '^[1-9][0-9]{0,3}$' then raise exception 'Cantidad no válida'; end if;
    v_imp := r.value::int;
    if v_imp % 5 <> 0 then raise exception 'Las fichas van de 5 en 5'; end if;
    if v_imp > least(200, 50 * cardinality(v_nums)) then
      raise exception 'A esa casilla se le pueden poner % Gummis como mucho', least(200, 50 * cardinality(v_nums));
    end if;
    v_total := v_total + v_imp;
  end loop;
  if v_total > 200 then raise exception 'Se pueden jugar 200 Gummis por tirada como mucho'; end if;
  v_saldo := public._saldo(v_yo);
  if v_saldo < v_total then raise exception 'No tienes Gummis suficientes (tienes %)', v_saldo; end if;

  -- 32 bits de azar criptográfico repartidos entre los 37 números
  v_num := (('x' || lpad(left(gen_random_uuid()::text, 8), 16, '0'))::bit(64)::bigint % 37)::int;
  for r in select key, value::int as imp from jsonb_each_text(p_apuestas) loop
    v_nums := public._ruleta_numeros(r.key);
    if v_num = any (v_nums) then v_premio := v_premio + r.imp * 36 / cardinality(v_nums); v_gan := v_gan || r.key; end if;
  end loop;

  insert into public.ruleta_tiradas (jugador_id, numero, apuestas, apostado, premio) values (v_yo, v_num, p_apuestas, v_total, v_premio) returning id into v_id;
  perform public._dar_monedas(v_yo, -v_total, 'ruleta', 'ruleta:' || v_id);
  if v_premio > 0 then perform public._dar_monedas(v_yo, v_premio, 'ruleta', 'ruleta-premio:' || v_id); end if;
  return jsonb_build_object('id', v_id, 'numero', v_num, 'apostado', v_total, 'premio', v_premio, 'ganadoras', to_jsonb(v_gan),
    'saldo', public._saldo(v_yo), 'quedan', public._ruleta_quedan(v_yo));
end $$;

-- ---------- Lo que enseña la pantalla ----------
-- Tiradas que te quedan hoy y los últimos números que han salido (de toda la peña)
create or replace function public.ruleta_estado()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('quedan', public._ruleta_quedan(public.mi_perfil_id()),
    'ultimos', coalesce((select jsonb_agg(numero order by id desc) from (select id, numero from public.ruleta_tiradas order by id desc limit 20) u), '[]'::jsonb));
$$;

create or replace function public.ruleta_ranking()
returns table (jugador_id uuid, tiradas integer, balance integer, mejor integer)
language sql stable security definer set search_path = '' as $$
  select jugador_id, count(*)::int, sum(premio - apostado)::int, max(premio - apostado)::int
  from public.ruleta_tiradas group by jugador_id;
$$;

revoke all on function public._ruleta_numeros(text), public._ruleta_quedan(uuid) from public, anon, authenticated;
revoke all on function public.ruleta_girar(jsonb), public.ruleta_estado(), public.ruleta_ranking() from public, anon;
grant execute on function public.ruleta_girar(jsonb), public.ruleta_estado(), public.ruleta_ranking() to authenticated;

commit;
