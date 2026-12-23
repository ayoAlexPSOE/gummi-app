-- =====================================================================
-- GUMMI APP · Script 41: la quiniela se actualiza más a menudo en horario de partidos
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade una función y cambia cada cuánto se lanza la tarea "gummi-liga"):
--   * En horario de LaLiga (hora de España) trae resultados cada 15 minutos:
--       viernes y lunes de 20:00 a 01:00 · sábado y domingo de 13:00 a 01:00
--   * El resto del tiempo, una vez por hora, como hasta ahora.
-- Necesita el 36. Para deshacerlo: 41_liga_horarios_down.sql
-- =====================================================================

create or replace function public.liga_sync_programada()
returns void language plpgsql security definer set search_path = '' as $$
declare
  t   timestamp := now() at time zone 'Europe/Madrid';
  dia int := extract(isodow from t);   -- 1 lunes … 7 domingo
  h   int := extract(hour from t);
  en_horario boolean;
begin
  en_horario :=
       (dia in (5, 1) and h >= 20)         -- viernes y lunes por la noche
    or (dia in (6, 7) and h >= 13)         -- sábado y domingo desde las 13:00
    or (h = 0 and dia in (6, 7, 1, 2));    -- hasta la 01:00 de la noche siguiente
  -- fuera de horario, solo en el primer cuarto de cada hora (una vez por hora)
  if en_horario or extract(minute from t) < 15 then
    perform public.lanzar_liga_sync();
  end if;
end $$;
revoke all on function public.liga_sync_programada() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'gummi-liga') then perform cron.unschedule('gummi-liga'); end if;
  perform cron.schedule('gummi-liga', '2,17,32,47 * * * *', 'select public.liga_sync_programada()');
end $$;
