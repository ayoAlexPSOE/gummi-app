-- =====================================================================
-- GUMMI APP · Script 46 (deshacer): la tienda del día vuelve al sorteo diario del script 45
-- =====================================================================
create or replace function public.tienda_diaria()
returns table (item text, nombre text, rareza text, precio integer, cambia_en timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare d date := public._tienda_hoy();
begin
  return query
  with c as (
    select t.*, row_number() over (partition by t.rareza order by md5(d::text || t.item)) as n
      from public.tienda_catalogo t
     where t.tipo = 'efecto' and t.activo and t.precio is not null and t.temporada is null and t.rareza in ('comun','rara')
  )
  select c.item, c.nombre, c.rareza, c.precio, ((d + 1)::timestamp at time zone 'Europe/Madrid')
    from c where (c.rareza = 'comun' and c.n <= 2) or (c.rareza = 'rara' and c.n <= 1)
   order by c.orden;
end $$;
grant execute on function public.tienda_diaria() to authenticated;
