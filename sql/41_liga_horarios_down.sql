-- GUMMI APP · Script 41 (DESHACER): la quiniela vuelve a actualizarse una vez por hora
do $$
begin
  if exists (select 1 from cron.job where jobname = 'gummi-liga') then perform cron.unschedule('gummi-liga'); end if;
  perform cron.schedule('gummi-liga', '7 * * * *', 'select public.lanzar_liga_sync()');
end $$;
drop function if exists public.liga_sync_programada();
