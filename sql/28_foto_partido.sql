-- =====================================================================
-- GUMMI APP · Script 28: foto del equipo ganador en cada partido
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (aditivo):
--   * partidos.foto_url: dirección de la foto del partido (vacía si no hay).
--   * Almacén de fotos "partidos" (público para verlas, hasta 5 MB por foto).
--     Solo el admin puede subir, cambiar o borrar fotos. Se guardan como
--     partidos/<id del partido>/foto.jpg
-- Para deshacerlo: 28_foto_partido_down.sql
-- Se puede ejecutar más de una vez.
-- =====================================================================

alter table public.partidos add column if not exists foto_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('partidos', 'partidos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "partidos: ver fotos" on storage.objects;
create policy "partidos: ver fotos" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'partidos');

drop policy if exists "partidos: admin sube fotos" on storage.objects;
create policy "partidos: admin sube fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'partidos' and public.es_admin());

drop policy if exists "partidos: admin cambia fotos" on storage.objects;
create policy "partidos: admin cambia fotos" on storage.objects
  for update to authenticated
  using (bucket_id = 'partidos' and public.es_admin())
  with check (bucket_id = 'partidos' and public.es_admin());

drop policy if exists "partidos: admin borra fotos" on storage.objects;
create policy "partidos: admin borra fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'partidos' and public.es_admin());
