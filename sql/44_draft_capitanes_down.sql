-- =====================================================================
-- GUMMI APP · Deshace el script 44 (draft de capitanes)
-- Quita la tarea programada, las funciones y las dos tablas del draft.
-- Los equipos que ya se guardaron con un draft NO se tocan (están en participaciones).
-- =====================================================================
do $$
begin
  if exists (select 1 from cron.job where jobname = 'gummi-draft') then
    perform cron.unschedule('gummi-draft');
  end if;
end $$;

drop function if exists public.draft_completar_pendientes();
drop function if exists public.draft_cancelar(bigint);
drop function if exists public.draft_deshacer(bigint);
drop function if exists public.draft_elegir(bigint, uuid);
drop function if exists public.draft_empezar(bigint, uuid, uuid, uuid[], text, text, text);
drop function if exists public._draft_terminar(bigint);
drop function if exists public._draft_avisar_turno(bigint);
drop function if exists public._draft_turno(bigint);
drop table if exists public.draft_elecciones;
drop table if exists public.drafts;
