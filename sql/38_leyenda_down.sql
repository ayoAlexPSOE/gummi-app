-- =====================================================================
-- GUMMI APP · Script 38 (DESHACER): quita "Adivina la leyenda"
-- Borra la lista de leyendas y los intentos. Las monedas ganadas se quedan.
-- =====================================================================
drop function if exists public.leyenda_intentar(integer);
drop function if exists public.leyenda_hoy();
drop function if exists public._leyenda_pistas(integer, integer);
drop function if exists public._leyenda_del_dia(date);
drop table if exists public.leyenda_intentos;
drop table if exists public.leyendas;
