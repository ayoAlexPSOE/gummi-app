-- =====================================================================
-- GUMMI APP · Script 50 (deshacer): quita los goles en propia
-- Borra la tabla goles_propia (y los goles en propia apuntados). El marcador de
-- cada partido no cambia: está guardado aparte.
-- =====================================================================
drop table if exists public.goles_propia;
