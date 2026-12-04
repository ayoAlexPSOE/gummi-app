-- =====================================================================
-- GUMMI APP · Script 29 (DOWN): quita las cartas calculadas en Supabase
-- Borra la tarea automática, las funciones, la tabla de cartas y la
-- columna perfiles.carta (se pierden las cartas conseguidas y equipadas).
-- =====================================================================

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'gummi-cartas';
  end if;
end;
$$;

drop function if exists public.equipar_carta(text);
drop function if exists public.abrir_sobre(text);
drop function if exists public.recalcular_cartas();
drop function if exists public.medias_internas();
drop function if exists public.nombre_carta(text);
drop table if exists public.cartas_jugador;
alter table public.perfiles drop column if exists carta;
