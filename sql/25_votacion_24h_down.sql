-- =====================================================================
-- GUMMI APP · 25 (DOWN) · Ventana de votación de 48 horas
-- Solo cambia cuánto dura la votación de los partidos que se cierren a
-- partir de ahora. Los que ya tienen la votación abierta no cambian.
-- No toca tablas, columnas ni políticas.
-- =====================================================================
create or replace function public.fijar_votacion_hasta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado = 'jugado' and new.votacion_hasta is null then
    new.votacion_hasta := now() + interval '48 hours';
  end if;
  return new;
end;
$$;
