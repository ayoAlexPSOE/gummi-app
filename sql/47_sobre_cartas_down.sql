-- =====================================================================
-- GUMMI APP · Script 47 (deshacer): quita el sobre de cartas de la tienda
-- Quita las cartas de tienda que tenga cada uno (y si alguien llevaba una puesta,
-- vuelve a la que le toca por media), las funciones y la tabla tienda_cartas.
-- Las monedas gastadas siguen apuntadas en monedas_mov (motivo 'tienda').
-- =====================================================================
update public.perfiles set carta = null where carta in (select carta_id from public.tienda_cartas);
delete from public.cartas_jugador where carta_id in (select carta_id from public.tienda_cartas);
drop function if exists public.tienda_abrir_sobre_cartas();
drop function if exists public.tienda_sobre_cartas();
drop table if exists public.tienda_cartas;
