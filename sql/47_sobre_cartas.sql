-- =====================================================================
-- GUMMI APP · Script 47: sobre de CARTAS en la tienda (con monedas de la app)
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade cosas nuevas; no cambia tablas ni funciones que ya existen):
--   * tienda_cartas: las cartas que solo salen en el sobre de cartas, con su rareza.
--     Las de temporada solo salen en sus fechas (Navidad: 1 dic – 6 ene; Halloween: 15 oct – 5 nov).
--   * tienda_sobre_cartas(): precio del sobre (1.000) y temporada de hoy.
--   * tienda_abrir_sobre_cartas(): cobra el sobre y da una carta al azar según rareza:
--     común 55 %, rara 28 %, épica 12 %, legendaria 4 %, gummi 1 %.
--     Si en una rareza no hay cartas ahora (por ejemplo gummi fuera de temporada),
--     ese porcentaje se reparte entre las demás.
--     La carta se guarda en cartas_jugador (la misma tabla de las cartas de logros),
--     así que luego se pone como cualquier otra. Si sale repetida, devuelve monedas:
--     150 / 300 / 600 / 1.500 / 3.000 según rareza.
--   * Lo abierto queda apuntado en tienda_sobres (script 45) con sobre = 'cartas'.
-- Necesita los scripts 29 (cartas), 35 (monedas) y 45 (tienda).
-- Para deshacerlo: 47_sobre_cartas_down.sql
-- =====================================================================

create table if not exists public.tienda_cartas (
  carta_id   text primary key,               -- nombre del fichero de la carta (public/cartas/<id>.webp)
  nombre     text not null,
  rareza     text not null check (rareza in ('comun','rara','epica','legendaria','gummi')),
  temporada  text,                            -- 'navidad' | 'halloween' | null
  orden      integer not null default 0,
  activo     boolean not null default true
);
alter table public.tienda_cartas enable row level security;
grant select on public.tienda_cartas to authenticated;
drop policy if exists "tienda_cartas: ver" on public.tienda_cartas;
create policy "tienda_cartas: ver" on public.tienda_cartas for select to authenticated using (true);

-- Si ya existen, no se tocan (así se pueden cambiar rarezas a mano en la tabla)
insert into public.tienda_cartas (carta_id, nombre, rareza, temporada, orden) values
  ('gallery',         'Gallery Excellence',   'comun',      null,        10),
  ('festival',        'Festival of Football', 'comun',      null,        11),
  ('otwretro',        'Retro neón',           'rara',       null,        20),
  ('prolive',         'Pro Live',             'rara',       null,        21),
  ('uclestrella',     'Noche de Champions',   'rara',       null,        22),
  ('primehero',       'Prime Hero',           'epica',      null,        30),
  ('scream',          'Ultimate Scream',      'epica',      'halloween', 31),
  ('brasil',          'Jogo Bonito',          'legendaria', null,        40),
  ('screamhero',      'Scream Hero',          'legendaria', 'halloween', 41),
  ('navidadverde',    'Navidad dorada',       'gummi',      'navidad',   50),
  ('halloweengotica', 'Noche gótica',         'gummi',      'halloween', 51)
on conflict (carta_id) do nothing;

create or replace function public.tienda_sobre_cartas()
returns table (precio integer, temporada text)
language sql stable security definer set search_path = '' as $$
  select 1000, public._tienda_temporada(public._tienda_hoy())
$$;

create or replace function public.tienda_abrir_sobre_cartas()
returns table (carta_id text, nombre text, rareza text, repetido boolean, devuelto integer, saldo integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v uuid := public.mi_perfil_id();
  tmp text := public._tienda_temporada(public._tienda_hoy());
  pr integer := 1000; s integer; r numeric; total numeric; acum numeric := 0; rar text;
  c public.tienda_cartas; rep boolean; dev integer := 0; sid bigint; w record;
begin
  if v is null then raise exception 'Tienes que entrar con tu cuenta'; end if;
  perform pg_advisory_xact_lock(hashtext('tienda:' || v::text));
  s := public._saldo(v);
  if s < pr then raise exception 'No tienes monedas suficientes'; end if;

  -- rarezas que tienen alguna carta disponible hoy, con su peso
  select sum(p) into total from (
    select distinct t.rareza, case t.rareza when 'comun' then 55 when 'rara' then 28 when 'epica' then 12 when 'legendaria' then 4 else 1 end as p
      from public.tienda_cartas t where t.activo and (t.temporada is null or t.temporada = tmp)) x;
  if total is null then raise exception 'El sobre está vacío (no hay cartas en la tienda)'; end if;
  r := random() * total;
  for w in
    select distinct t.rareza, case t.rareza when 'comun' then 55 when 'rara' then 28 when 'epica' then 12 when 'legendaria' then 4 else 1 end as p,
           case t.rareza when 'comun' then 1 when 'rara' then 2 when 'epica' then 3 when 'legendaria' then 4 else 5 end as o
      from public.tienda_cartas t where t.activo and (t.temporada is null or t.temporada = tmp)
     order by o
  loop
    acum := acum + w.p; rar := w.rareza;
    exit when r < acum;
  end loop;
  select * into c from public.tienda_cartas t
   where t.rareza = rar and t.activo and (t.temporada is null or t.temporada = tmp) order by random() limit 1;

  rep := exists (select 1 from public.cartas_jugador j where j.jugador_id = v and j.carta_id = c.carta_id);
  insert into public.tienda_sobres (jugador_id, sobre, item, repetido) values (v, 'cartas', 'carta:' || c.carta_id, rep) returning id into sid;
  perform public._dar_monedas(v, -pr, 'tienda', 'sobre:' || sid);
  if rep then
    dev := public._tienda_devolucion(c.rareza);
    perform public._dar_monedas(v, dev, 'tienda', 'sobre-rep:' || sid);
    update public.tienda_sobres set devuelto = dev where id = sid;
  else
    insert into public.cartas_jugador (jugador_id, carta_id, abierta) values (v, c.carta_id, true);
  end if;
  return query select c.carta_id, c.nombre, c.rareza, rep, dev, s - pr + dev;
end $$;

grant execute on function public.tienda_sobre_cartas() to authenticated;
grant execute on function public.tienda_abrir_sobre_cartas() to authenticated;
