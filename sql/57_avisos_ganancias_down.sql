-- GUMMI APP · Script 57 (DESHACER): deja de avisar de lo ganado. Los avisos ya enviados se quedan.
do $$ begin
  if exists (select 1 from cron.job where jobname = 'gummi-ganancias') then perform cron.unschedule('gummi-ganancias'); end if;
end $$;
drop function if exists public.avisar_ganancias();
drop function if exists public._gummis(integer);
