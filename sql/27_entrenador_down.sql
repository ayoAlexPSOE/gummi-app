-- =====================================================================
-- GUMMI APP · Script 27 (DOWN): quita el rol de entrenador
-- Vuelve a la regla de votos del script 22, borra la tabla
-- entrenadores_partido y la columna perfiles.es_entrenador.
-- Los votos que hayan hecho los entrenadores se quedan.
-- =====================================================================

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
                where id = p_votado)                       -- también externos
    and public.votacion_abierta(p_partido)
    and (
      p_partido is null
      or (
        exists (select 1 from public.participaciones
                where partido_id = p_partido and jugador_id = p_votante)
        and exists (select 1 from public.participaciones
                    where partido_id = p_partido and jugador_id = p_votado)
      )
    );
$$;

drop function if exists public.marcar_entrenador(uuid, boolean);
drop table if exists public.entrenadores_partido;
alter table public.perfiles drop column if exists es_entrenador;
