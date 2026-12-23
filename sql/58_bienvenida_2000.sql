-- GUMMI APP · Script 58: cada jugador empieza con 2.000 Gummis (1.000 de inicio + 1.000 de regalo), antes 3.000
-- Qué hace: vuelve a crear _saldo() cambiando solo el regalo, de 2.000 a 1.000.
-- A quien ya lo haya cobrado no se le quita nada. No borra ni renombra nada. Necesita el 55.
-- Para deshacerlo: 58_bienvenida_2000_down.sql

create or replace function public._saldo(p_jugador uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform public._dar_monedas(p_jugador, 1000, 'inicio', 'inicio');
  -- regalo de bienvenida a la 2.0
  perform public._dar_monedas(p_jugador, 1000, 'regalo', 'bienvenida20');
  return coalesce((select sum(cantidad) from public.monedas_mov where jugador_id = p_jugador), 0);
end $$;
