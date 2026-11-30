-- =====================================================================
-- GUMMI APP · Script 27: rol de entrenador
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (aditivo):
--   * perfiles.es_entrenador (sí/no). Solo lo cambia el admin, con la
--     función marcar_entrenador (los usuarios no pueden ponérselo).
--   * Tabla entrenadores_partido: el admin mete a un entrenador en un
--     partido concreto. No ocupa plaza de jugador.
--   * Votos: un entrenador
--       - no puede ser votado (ni en la inicial ni en partidos),
--       - no vota en la votación inicial,
--       - solo vota (notas y MVP) en los partidos en los que el admin le
--         haya metido, y puntúa a los que jugaron.
--     Sus votos cuentan para las medias como los de cualquiera.
-- Para deshacerlo: 27_entrenador_down.sql
-- Se puede ejecutar más de una vez.
-- =====================================================================

alter table public.perfiles add column if not exists es_entrenador boolean not null default false;

create table if not exists public.entrenadores_partido (
  partido_id    bigint not null references public.partidos(id) on delete cascade,
  entrenador_id uuid   not null references public.perfiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (partido_id, entrenador_id)
);
alter table public.entrenadores_partido enable row level security;
grant select, insert, delete on public.entrenadores_partido to authenticated;
grant select, insert, update, delete on public.entrenadores_partido to service_role;

drop policy if exists "entrenadores_partido: ver" on public.entrenadores_partido;
create policy "entrenadores_partido: ver"
  on public.entrenadores_partido for select to authenticated using (true);
drop policy if exists "entrenadores_partido: admin" on public.entrenadores_partido;
create policy "entrenadores_partido: admin"
  on public.entrenadores_partido for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- El admin marca o desmarca a alguien como entrenador
create or replace function public.marcar_entrenador(p_perfil uuid, p_si boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el admin puede hacer esto';
  end if;
  update public.perfiles set es_entrenador = p_si where id = p_perfil;
  -- Un entrenador no se apunta como jugador a partidos que no se han jugado
  if p_si then
    delete from public.convocatorias c
     using public.partidos p
     where c.partido_id = p.id and c.jugador_id = p_perfil
       and p.estado in ('convocatoria', 'equipos');
  end if;
end;
$$;
revoke execute on function public.marcar_entrenador(uuid, boolean) from public, anon;
grant  execute on function public.marcar_entrenador(uuid, boolean) to authenticated;

-- Quién puede votar a quién (sigue incluyendo a los externos)
create or replace function public.voto_valido(p_votante uuid, p_votado uuid, p_partido bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_votante <> p_votado
    and exists (select 1 from public.perfiles
                where id = p_votante and not es_externo and user_id is not null)
    and exists (select 1 from public.perfiles
                where id = p_votado and not es_entrenador)  -- también externos; entrenadores no
    and public.votacion_abierta(p_partido)
    and (
      (
        p_partido is null
        and not exists (select 1 from public.perfiles where id = p_votante and es_entrenador)
      )
      or (
        p_partido is not null
        and (
          exists (select 1 from public.participaciones
                  where partido_id = p_partido and jugador_id = p_votante)
          or exists (select 1 from public.entrenadores_partido   -- entrenador invitado
                     where partido_id = p_partido and entrenador_id = p_votante)
        )
        and exists (select 1 from public.participaciones
                    where partido_id = p_partido and jugador_id = p_votado)
      )
    );
$$;
