-- =====================================================================
-- GUMMI APP · Script 65: la pista del club en la leyenda, más fácil de entender
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 38.
-- Qué hace: cambia solo cuándo sale el club en naranja.
--   Antes: si los dos futbolistas tenían algún club en común (podía ser otro distinto del que se ve).
--   Ahora: si la leyenda jugó en ESE club, el que sale en la casilla, pero no es su club principal.
-- Verde sigue siendo su club principal. El resto de casillas, los premios y los intentos no cambian.
-- No crea, borra ni renombra tablas, columnas ni permisos.
-- Para deshacerlo: 65_leyenda_club_down.sql
-- =====================================================================

create or replace function public._leyenda_pistas(p_intento integer, p_sol integer)
returns jsonb language sql security definer set search_path = '' stable as $$
  select jsonb_build_object(
    'id', i.id, 'nombre', i.nombre, 'pais', i.pais, 'posicion', i.posicion, 'nacimiento', i.nacimiento,
    'mundial', i.mundial, 'club', i.club, 'liga', i.liga,
    'c_pais', case when i.pais = s.pais then 'verde' when i.continente = s.continente then 'amarillo' else 'gris' end,
    'c_posicion', case when i.posicion = s.posicion then 'verde' else 'gris' end,
    'c_liga', case when i.liga = s.liga then 'verde' else 'gris' end,
    'c_club', case when i.club = s.club then 'verde' when i.club = any (s.clubes) then 'amarillo' else 'gris' end,
    'c_nacimiento', case when i.nacimiento = s.nacimiento then 'verde' when abs(i.nacimiento - s.nacimiento) <= 3 then 'amarillo' else 'gris' end,
    'flecha', case when s.nacimiento > i.nacimiento then 'arriba' when s.nacimiento < i.nacimiento then 'abajo' else null end,
    'c_mundial', case when i.mundial = s.mundial then 'verde' else 'gris' end,
    'acierto', i.id = s.id)
  from public.leyendas i, public.leyendas s where i.id = p_intento and s.id = p_sol;
$$;
