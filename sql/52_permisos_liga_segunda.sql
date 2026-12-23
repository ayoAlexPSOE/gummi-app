-- GUMMI APP · Script 52: permiso para que liga-sync guarde los partidos de 2ª
-- Qué hace: deja a la función liga-sync (rol service_role) leer y escribir en liga_segunda,
-- y a la app (usuarios con sesión) solo leerla. No borra ni cambia nada más.
-- Para deshacerlo: 52_permisos_liga_segunda_down.sql
grant select, insert, update, delete on table public.liga_segunda to service_role;
grant select on table public.liga_segunda to authenticated;
