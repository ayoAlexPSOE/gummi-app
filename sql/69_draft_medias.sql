-- =====================================================================
-- GUMMI APP · Script 69: los capitanes ven las medias durante su draft
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 44 y el 66.
-- Qué hace: añade una función, draft_medias(partido), que da la media de los que juegan ese partido,
-- también la de los externos. Solo contesta:
--   * a los dos capitanes de ese draft, y solo mientras esté en marcha (al acabar o cancelarse, ya no);
--   * al admin.
-- A cualquier otro no le devuelve nada. Da solo la media (0-99): ni votos, ni quién ha votado, ni si la puso el admin.
-- No crea, borra ni cambia tablas, columnas, políticas ni funciones que ya existan.
-- Para deshacerlo: 69_draft_medias_down.sql
-- =====================================================================

create or replace function public.draft_medias(p_partido bigint)
returns table (jugador_id uuid, media integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); d public.drafts;
begin
  select * into d from public.drafts where partido_id = p_partido and estado = 'en_curso';
  if d.partido_id is null or v_yo is null then return; end if;
  if v_yo <> d.capitan_a and v_yo <> d.capitan_b and not coalesce(public.es_admin(), false) then return; end if;
  return query
    select m.jugador_id, round(m.nota)::integer from public.medias_internas() m
    where m.nota is not null and m.jugador_id = any (d.jugadores);
end $$;
revoke all on function public.draft_medias(bigint) from public, anon;
grant execute on function public.draft_medias(bigint) to authenticated;
