-- GUMMI APP · Script 58 (DESHACER): el regalo vuelve a ser de 2.000 (3.000 en total)

create or replace function public._saldo(p_jugador uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform public._dar_monedas(p_jugador, 1000, 'inicio', 'inicio');
  -- regalo de bienvenida a la 2.0
  perform public._dar_monedas(p_jugador, 2000, 'regalo', 'bienvenida20');
  return coalesce((select sum(cantidad) from public.monedas_mov where jugador_id = p_jugador), 0);
end $$;
