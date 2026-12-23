-- 60 · COPIA DE SEGURIDAD de todos los datos antes de lanzar la 2.0
-- Crea un cajón aparte ("copia_v1") con una copia de cada tabla, tal como está en este momento.
-- NO toca, cambia ni borra ninguna tabla de la app. La app no puede ver esta copia.
-- Si ya se ejecutó antes, da error y no machaca la copia que hubiera.
-- No incluye las fotos (están en Storage) ni las cuentas y contraseñas (las lleva Supabase).
-- Para quitarla: 60_copia_v1_down.sql

begin;

create schema copia_v1;
revoke all on schema copia_v1 from public, anon, authenticated;

do $$
declare t text;
begin
  for t in select c.relname from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') order by 1
  loop
    execute format('create table copia_v1.%I as table public.%I', t, t);
    execute format('alter table copia_v1.%I enable row level security', t);
  end loop;
end $$;

-- también cómo eran las funciones y los permisos
create table copia_v1._funciones as
  select p.oid::regprocedure::text as nombre, pg_get_functiondef(p.oid) as codigo
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p');
create table copia_v1._politicas as select * from pg_policies where schemaname in ('public','storage');
alter table copia_v1._funciones enable row level security;
alter table copia_v1._politicas enable row level security;

revoke all on all tables in schema copia_v1 from public, anon, authenticated;

commit;

-- Comprobación: cada tabla con sus filas en la app y en la copia. Todas tienen que salir ✅
select c.relname as tabla, n.app, n.copia, case when n.app = n.copia then '✅' else '❌' end as ok
from pg_class c
cross join lateral (select
  (xpath('/row/n/text()', query_to_xml(format('select count(*) n from public.%I', c.relname), false, true, '')))[1]::text::bigint as app,
  (xpath('/row/n/text()', query_to_xml(format('select count(*) n from copia_v1.%I', c.relname), false, true, '')))[1]::text::bigint as copia) n
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p')
order by 1;
