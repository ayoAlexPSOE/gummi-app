-- =====================================================================
-- GUMMI APP · Script 35 (DESHACER): quita monedas y apuestas
-- OJO: borra las tablas de monedas y apuestas con todo lo que tengan.
-- =====================================================================
do $$ begin
  if exists (select 1 from cron.job where jobname = 'gummi-apuestas') then perform cron.unschedule('gummi-apuestas'); end if;
end $$;
drop function if exists public.ranking_monedas();
drop function if exists public.mis_apuestas();
drop function if exists public.resolver_apuestas();
drop function if exists public.apostar(bigint, integer, jsonb);
drop function if exists public.cuotas_partido(bigint);
drop function if exists public.mi_saldo();
drop function if exists public._saldo(uuid);
drop function if exists public._dar_monedas(uuid, integer, text, text);
drop table if exists public.apuestas_sel;
drop table if exists public.apuestas;
drop table if exists public.monedas_mov;
