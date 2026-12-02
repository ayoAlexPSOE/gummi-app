-- =====================================================================
-- GUMMI APP · Script 28 (DOWN): quita las fotos de partido
-- Borra las políticas y la columna partidos.foto_url.
-- El almacén "partidos" NO se borra desde aquí (Supabase no deja borrar
-- un almacén con fotos por SQL): si quieres quitarlo, vacíalo y bórralo
-- en Storage desde el panel.
-- =====================================================================

drop policy if exists "partidos: ver fotos" on storage.objects;
drop policy if exists "partidos: admin sube fotos" on storage.objects;
drop policy if exists "partidos: admin cambia fotos" on storage.objects;
drop policy if exists "partidos: admin borra fotos" on storage.objects;

alter table public.partidos drop column if exists foto_url;
