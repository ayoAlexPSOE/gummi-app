-- =====================================================================
-- GUMMI APP · Script 50: goles en propia puerta
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade una tabla nueva; no toca nada de lo que ya existe):
--   * goles_propia: cada gol en propia de un partido (quién lo metió).
--     Va en una tabla aparte de los goles normales a propósito: así NO cuenta
--     como gol suyo ni le sube la media, ni sale en el ranking de goleadores.
--     En la app suma al marcador del equipo contrario.
--   * Lo ven todos; solo el admin lo apunta o lo borra (igual que los goles).
-- Para deshacerlo: 50_goles_propia_down.sql
-- =====================================================================
create table if not exists public.goles_propia (
  id         bigserial primary key,
  partido_id bigint not null references public.partidos(id) on delete cascade,
  jugador_id uuid   not null references public.perfiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists goles_propia_partido_idx on public.goles_propia (partido_id);

alter table public.goles_propia enable row level security;
grant select, insert, update, delete on public.goles_propia to authenticated;
grant select, insert, update, delete on public.goles_propia to service_role;
grant usage, select on sequence public.goles_propia_id_seq to authenticated;

drop policy if exists "goles_propia: ver todos" on public.goles_propia;
create policy "goles_propia: ver todos" on public.goles_propia for select to authenticated using (true);
drop policy if exists "goles_propia: gestiona admin" on public.goles_propia;
create policy "goles_propia: gestiona admin" on public.goles_propia for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
