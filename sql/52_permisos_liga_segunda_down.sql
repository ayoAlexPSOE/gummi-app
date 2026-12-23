-- GUMMI APP · Script 52 (DESHACER): quita los permisos que dio el 52
revoke select, insert, update, delete on table public.liga_segunda from service_role;
revoke select on table public.liga_segunda from authenticated;
