-- =====================================================================
-- GUMMI APP · Script 46: la tienda del día rota de verdad cada día
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo cambia la función tienda_diaria, que creó el script 45;
-- no toca tablas, ni lo que tiene cada uno, ni las monedas):
--   * Antes los 3 efectos salían por sorteo de cada día y a veces se repetían
--     varios días seguidos.
--   * Ahora van por turnos: la rara cambia SIEMPRE de un día a otro y las dos
--     comunes nunca son las mismas dos que el día anterior. Todos los efectos
--     salen el mismo número de veces.
--   * Sigue cambiando a las 00:00 (hora de España) y todos ven la misma tienda.
-- Necesita el script 45. Para deshacerlo: 46_tienda_rotacion_down.sql
-- =====================================================================
create or replace function public.tienda_diaria()
returns table (item text, nombre text, rareza text, precio integer, cambia_en timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  d date := public._tienda_hoy();
  i integer := d - date '2026-01-01';          -- número de día
  nc integer; nr integer; a integer; b integer; s integer;
begin
  select count(*) into nc from public.tienda_catalogo t
   where t.tipo = 'efecto' and t.activo and t.precio is not null and t.temporada is null and t.rareza = 'comun';
  select count(*) into nr from public.tienda_catalogo t
   where t.tipo = 'efecto' and t.activo and t.precio is not null and t.temporada is null and t.rareza = 'rara';
  -- comunes: la primera avanza una cada día; la segunda va a una distancia que cambia cada vuelta
  if nc > 0 then
    a := i % nc;
    s := case when nc > 1 then 1 + ((i / nc) % (nc - 1)) else 0 end;
    b := (i + s) % nc;
  end if;
  return query
  with c as (
    select t.*, (row_number() over (partition by t.rareza order by md5(t.item))) - 1 as n
      from public.tienda_catalogo t
     where t.tipo = 'efecto' and t.activo and t.precio is not null and t.temporada is null and t.rareza in ('comun','rara')
  )
  select c.item, c.nombre, c.rareza, c.precio, ((d + 1)::timestamp at time zone 'Europe/Madrid')
    from c
   where (c.rareza = 'comun' and c.n in (a, b))
      or (c.rareza = 'rara' and nr > 0 and c.n = i % nr)
   order by c.orden;
end $$;
grant execute on function public.tienda_diaria() to authenticated;
