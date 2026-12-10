-- =====================================================================
-- GUMMI APP · Script 36 (DESHACER): quita la quiniela de La Liga
-- OJO: borra los partidos de La Liga guardados y los pronósticos.
-- Las monedas ya ganadas con la quiniela se quedan.
-- =====================================================================
do $$ begin
  if exists (select 1 from cron.job where jobname = 'gummi-liga') then perform cron.unschedule('gummi-liga'); end if;
  if exists (select 1 from cron.job where jobname = 'gummi-quiniela') then perform cron.unschedule('gummi-quiniela'); end if;
end $$;
drop function if exists public.lanzar_liga_sync();
drop function if exists public.ranking_quiniela(integer);
drop function if exists public.resolver_quiniela();
drop function if exists public.pronosticar(bigint, text);
drop table if exists public.quiniela;
drop table if exists public.liga_partidos;
