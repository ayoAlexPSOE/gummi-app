-- =====================================================================
-- GUMMI APP · Script 45 (deshacer): quita la tienda de efectos
-- Borra las funciones y tablas que creó 45_tienda.sql (y lo comprado en la tienda).
-- Las monedas gastadas quedan apuntadas en monedas_mov con motivo 'tienda';
-- si quieres devolverlas, descomenta la última línea antes de ejecutarlo.
-- =====================================================================
drop function if exists public.tienda_poner(text, text);
drop function if exists public.tienda_abrir_sobre(text);
drop function if exists public.tienda_comprar(text);
drop function if exists public.tienda_sobres_disponibles();
drop function if exists public.tienda_diaria();
drop function if exists public._tienda_hoy();
drop function if exists public._tienda_devolucion(text);
drop function if exists public._tienda_temporada(date);
drop table if exists public.tienda_sobres;
drop table if exists public.efecto_puesto;
drop table if exists public.inventario;
drop table if exists public.tienda_catalogo;
-- delete from public.monedas_mov where motivo = 'tienda';
