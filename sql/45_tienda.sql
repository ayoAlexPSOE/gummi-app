-- =====================================================================
-- GUMMI APP · Script 45: tienda de efectos de carta (con monedas de la app)
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade cosas nuevas; no toca tablas ni funciones que ya existen):
--   * tienda_catalogo: lo que hay a la venta (efectos y colores del aura), con
--     su rareza y precio. Precio vacío = solo sale en sobres. Los de temporada
--     (Navidad, Halloween) solo salen en su sobre y en sus fechas.
--   * inventario: lo que tiene cada jugador (para siempre).
--   * efecto_puesto: el efecto y el color de aura que lleva cada uno (lo ven todos).
--   * tienda_sobres: historial de sobres abiertos (qué tocó, si era repetido).
--   * tienda_comprar(item): compra directa. Cobra con un movimiento en monedas_mov.
--   * tienda_abrir_sobre(sobre): cobra el sobre y da un efecto al azar según rareza.
--     Si sale repetido, devuelve parte de las monedas.
--   * tienda_poner(efecto, color): ponerse un efecto que tengas (o quitarlo).
--   * tienda_sobres_disponibles(): qué sobres se pueden comprar hoy y su precio.
-- Todo con monedas de la app: nada de dinero real.
-- Necesita el script 35 (monedas). Para deshacerlo: 45_tienda_down.sql
-- =====================================================================

-- ---------- Tablas ----------
create table if not exists public.tienda_catalogo (
  item       text primary key,                 -- 'efecto:fuego', 'color:#b45cff'
  tipo       text not null check (tipo in ('efecto','color')),
  nombre     text not null,
  rareza     text not null check (rareza in ('comun','rara','epica','legendaria','fe','temporada','color')),
  precio     integer,                          -- null = solo en sobres
  temporada  text,                             -- 'navidad' | 'halloween' | null
  orden      integer not null default 0,
  activo     boolean not null default true
);

create table if not exists public.inventario (
  jugador_id uuid not null references public.perfiles(id) on delete cascade,
  item       text not null references public.tienda_catalogo(item) on delete cascade,
  origen     text not null check (origen in ('compra','sobre','regalo')),
  created_at timestamptz not null default now(),
  primary key (jugador_id, item)
);

create table if not exists public.efecto_puesto (
  jugador_id uuid primary key references public.perfiles(id) on delete cascade,
  efecto     text,                              -- 'fuego', 'aura'… (sin el prefijo) o null
  color      text,                              -- color del aura, '#3d8bff' por defecto
  updated_at timestamptz not null default now()
);

create table if not exists public.tienda_sobres (
  id         bigserial primary key,
  jugador_id uuid not null references public.perfiles(id) on delete cascade,
  sobre      text not null,
  item       text not null,
  repetido   boolean not null default false,
  devuelto   integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists tienda_sobres_jugador_idx on public.tienda_sobres (jugador_id);

alter table public.tienda_catalogo enable row level security;
alter table public.inventario      enable row level security;
alter table public.efecto_puesto   enable row level security;
alter table public.tienda_sobres   enable row level security;

grant select on public.tienda_catalogo, public.inventario, public.efecto_puesto, public.tienda_sobres to authenticated;

-- El catálogo y los efectos puestos los ve todo el mundo; el inventario y los sobres, cada uno lo suyo (y el admin todo).
drop policy if exists "tienda_catalogo: ver" on public.tienda_catalogo;
create policy "tienda_catalogo: ver" on public.tienda_catalogo for select to authenticated using (true);
drop policy if exists "efecto_puesto: ver" on public.efecto_puesto;
create policy "efecto_puesto: ver" on public.efecto_puesto for select to authenticated using (true);
drop policy if exists "inventario: ver el mio" on public.inventario;
create policy "inventario: ver el mio" on public.inventario for select to authenticated
  using (jugador_id = public.mi_perfil_id() or public.es_admin());
drop policy if exists "tienda_sobres: ver los mios" on public.tienda_sobres;
create policy "tienda_sobres: ver los mios" on public.tienda_sobres for select to authenticated
  using (jugador_id = public.mi_perfil_id() or public.es_admin());

-- ---------- Catálogo inicial (si ya existe, no se toca: así se pueden cambiar precios a mano) ----------
insert into public.tienda_catalogo (item, tipo, nombre, rareza, precio, temporada, orden) values
  ('efecto:focos',        'efecto', '🔦 Focos',        'comun',      400, null,  10),
  ('efecto:arcoiris',     'efecto', '🌈 Arcoíris',     'comun',      400, null,  11),
  ('efecto:electricidad', 'efecto', '⚡ Chispas',      'comun',      400, null,  12),
  ('efecto:glitch',       'efecto', '📺 Glitch',       'comun',      400, null,  13),
  ('efecto:matrix',       'efecto', '💻 Matrix',       'comun',      null, null, 14),
  ('efecto:hielo',        'efecto', '❄️ Hielo',        'rara',       900, null,  20),
  ('efecto:estrellas',    'efecto', '⭐ Estrellas',    'rara',       900, null,  21),
  ('efecto:galaxia',      'efecto', '🌌 Galaxia',      'rara',       900, null,  22),
  ('efecto:holo',         'efecto', '💿 Holo',         'rara',       900, null,  23),
  ('efecto:rico',         'efecto', '💰 Rico',         'rara',       900, null,  24),
  ('efecto:diamante',     'efecto', '💎 Diamante',     'rara',       null, null, 25),
  ('efecto:aura',         'efecto', '🌀 Aura',         'epica',     1800, null,  30),
  ('efecto:rayos',        'efecto', '🌩️ Rayos',        'epica',     1800, null,  31),
  ('efecto:campeon',      'efecto', '🏆 Campeón',      'epica',     1800, null,  32),
  ('efecto:sombra',       'efecto', '👁️ Sombra',       'epica',      null, null, 33),
  ('efecto:fuego',        'efecto', '🔥 Fuego',        'legendaria', 3500, null, 40),
  ('efecto:rey',          'efecto', '👑 Rey',          'legendaria', null, null, 41),
  ('efecto:judia',        'efecto', '✡️ Gudio',        'fe',         300, null,  50),
  ('efecto:cristiana',    'efecto', '✝️ Gesuscristo',  'fe',         300, null,  51),
  ('efecto:navidad',      'efecto', '🎄 Navidad',      'temporada',  null, 'navidad',   60),
  ('efecto:halloween',    'efecto', '🎃 Halloween',    'temporada',  null, 'halloween', 61),
  ('color:#b45cff',       'color',  'Morado',          'color',      250, null,  70),
  ('color:#3ddcff',       'color',  'Celeste',         'color',      250, null,  71),
  ('color:#ff4fd8',       'color',  'Rosa',            'color',      250, null,  72),
  ('color:#ffc83d',       'color',  'Dorado',          'color',      250, null,  73),
  ('color:#4fd18b',       'color',  'Verde',           'color',      250, null,  74),
  ('color:#ff4d4d',       'color',  'Rojo',            'color',      250, null,  75)
on conflict (item) do nothing;

-- ---------- Sobres: precio, fechas y probabilidades ----------
-- Sobre normal: común 60 %, rara 28 %, épica 10 %, legendaria 2 %.
-- Sobre de temporada: 40 % el efecto de la temporada; si no, como un sobre normal.
-- Repetido: devuelve común 100, rara 250, épica 500, legendaria 1.000, temporada 300.
create or replace function public._tienda_temporada(p_dia date)
returns text language sql immutable set search_path = '' as $$
  select case
    when (extract(month from p_dia) = 12) or (extract(month from p_dia) = 1 and extract(day from p_dia) <= 6) then 'navidad'
    when (extract(month from p_dia) = 10 and extract(day from p_dia) >= 15) or (extract(month from p_dia) = 11 and extract(day from p_dia) <= 5) then 'halloween'
    else null end
$$;

create or replace function public.tienda_sobres_disponibles()
returns table (sobre text, nombre text, precio integer, temporada text)
language plpgsql stable security definer set search_path = '' as $$
declare t text := public._tienda_temporada((now() at time zone 'Europe/Madrid')::date);
begin
  return query select 'normal'::text, '🎁 Sobre de efectos'::text, 500, null::text;
  if t = 'navidad' then return query select 'navidad'::text, '🎄 Sobre de Navidad'::text, 700, 'navidad'::text; end if;
  if t = 'halloween' then return query select 'halloween'::text, '🎃 Sobre de Halloween'::text, 700, 'halloween'::text; end if;
end $$;

create or replace function public._tienda_devolucion(p_rareza text)
returns integer language sql immutable set search_path = '' as $$
  select case p_rareza when 'comun' then 100 when 'rara' then 250 when 'epica' then 500
                       when 'legendaria' then 1000 when 'temporada' then 300 else 100 end
$$;

-- ---------- Comprar ----------
create or replace function public.tienda_comprar(p_item text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v uuid := public.mi_perfil_id(); c public.tienda_catalogo; s integer;
begin
  if v is null then raise exception 'Tienes que entrar con tu cuenta'; end if;
  select * into c from public.tienda_catalogo where item = p_item and activo;
  if c.item is null then raise exception 'Eso no está a la venta'; end if;
  if c.precio is null then raise exception 'Esto solo sale en sobres'; end if;
  perform pg_advisory_xact_lock(hashtext('tienda:' || v::text));
  if exists (select 1 from public.inventario where jugador_id = v and item = p_item) then raise exception 'Ya lo tienes'; end if;
  s := public._saldo(v);
  if s < c.precio then raise exception 'No tienes monedas suficientes'; end if;
  perform public._dar_monedas(v, -c.precio, 'tienda', 'tienda:' || p_item);
  insert into public.inventario (jugador_id, item, origen) values (v, p_item, 'compra');
  return s - c.precio;
end $$;

-- ---------- Abrir sobre ----------
create or replace function public.tienda_abrir_sobre(p_sobre text)
returns table (item text, nombre text, rareza text, repetido boolean, devuelto integer, saldo integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v uuid := public.mi_perfil_id();
  d record; s integer; r numeric; rar text; c public.tienda_catalogo; rep boolean; dev integer := 0; sid bigint;
begin
  if v is null then raise exception 'Tienes que entrar con tu cuenta'; end if;
  select * into d from public.tienda_sobres_disponibles() x where x.sobre = p_sobre;
  if d.sobre is null then raise exception 'Ese sobre no está disponible ahora'; end if;
  perform pg_advisory_xact_lock(hashtext('tienda:' || v::text));
  s := public._saldo(v);
  if s < d.precio then raise exception 'No tienes monedas suficientes'; end if;

  -- sorteo
  if d.temporada is not null and random() < 0.40 then
    select * into c from public.tienda_catalogo t where t.temporada = d.temporada and t.activo order by random() limit 1;
  end if;
  if c.item is null then
    r := random();
    rar := case when r < 0.60 then 'comun' when r < 0.88 then 'rara' when r < 0.98 then 'epica' else 'legendaria' end;
    select * into c from public.tienda_catalogo t
     where t.tipo = 'efecto' and t.rareza = rar and t.temporada is null and t.activo order by random() limit 1;
  end if;
  if c.item is null then raise exception 'El sobre está vacío (no hay efectos en la tienda)'; end if;

  rep := exists (select 1 from public.inventario i where i.jugador_id = v and i.item = c.item);
  insert into public.tienda_sobres (jugador_id, sobre, item, repetido) values (v, p_sobre, c.item, rep) returning id into sid;
  perform public._dar_monedas(v, -d.precio, 'tienda', 'sobre:' || sid);
  if rep then
    dev := public._tienda_devolucion(c.rareza);
    perform public._dar_monedas(v, dev, 'tienda', 'sobre-rep:' || sid);
    update public.tienda_sobres set devuelto = dev where id = sid;
  else
    insert into public.inventario (jugador_id, item, origen) values (v, c.item, 'sobre');
  end if;
  return query select c.item, c.nombre, c.rareza, rep, dev, s - d.precio + dev;
end $$;

-- ---------- Ponerse un efecto ----------
create or replace function public.tienda_poner(p_efecto text, p_color text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := public.mi_perfil_id(); col text := coalesce(p_color, '#3d8bff');
begin
  if v is null then raise exception 'Tienes que entrar con tu cuenta'; end if;
  if p_efecto is not null and not exists (select 1 from public.inventario where jugador_id = v and item = 'efecto:' || p_efecto) then
    raise exception 'No tienes ese efecto';
  end if;
  if col <> '#3d8bff' and not exists (select 1 from public.inventario where jugador_id = v and item = 'color:' || col) then
    raise exception 'No tienes ese color';
  end if;
  insert into public.efecto_puesto (jugador_id, efecto, color, updated_at) values (v, p_efecto, col, now())
  on conflict (jugador_id) do update set efecto = excluded.efecto, color = excluded.color, updated_at = now();
end $$;

grant execute on function public.tienda_sobres_disponibles() to authenticated;
grant execute on function public.tienda_comprar(text) to authenticated;
grant execute on function public.tienda_abrir_sobre(text) to authenticated;
grant execute on function public.tienda_poner(text, text) to authenticated;
revoke execute on function public._tienda_temporada(date) from public, anon;
revoke execute on function public._tienda_devolucion(text) from public, anon;
