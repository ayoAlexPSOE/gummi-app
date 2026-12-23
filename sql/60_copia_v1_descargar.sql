-- Para guardar la copia también en tu ordenador. Ejecuta antes 60_copia_v1.sql.
-- Solo lee. Al terminar: Export > Download CSV. Una fila por tabla, con todos sus datos.
-- No saca push_config ni suscripciones_push, que llevan claves de los avisos (siguen en la copia de Supabase).
-- El archivo lleva datos de tus amigos: guárdalo tú y no lo compartas.
create function pg_temp.volcar(t text) returns text language plpgsql as $$
declare r text;
begin
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'')::text from copia_v1.%I x', t) into r;
  return r;
end $$;

select c.relname as tabla, pg_temp.volcar(c.relname) as datos
from pg_class c
where c.relnamespace = 'copia_v1'::regnamespace and c.relkind = 'r'
  and c.relname not in ('push_config','suscripciones_push')
order by 1;
