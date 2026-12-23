-- =====================================================================
-- GUMMI APP · Script 37: la quiniela se cierra al empezar el primer partido de la jornada
-- Pegar entero en Supabase > SQL Editor > New query > Run
-- Solo cambia pronosticar(): antes cada partido se cerraba al empezar él;
-- ahora toda la jornada se cierra con el primer partido. No toca tablas.
-- Para deshacerlo: 37_quiniela_cierre_down.sql
-- =====================================================================

create or replace function public.pronosticar(p_partido bigint, p_pron text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); v_f timestamptz; v_e text; v_ini timestamptz;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select fecha, estado into v_f, v_e from public.liga_partidos where id = p_partido;
  if v_f is null then raise exception 'Ese partido no existe'; end if;
  -- la jornada entera se cierra cuando empieza su primer partido
  select min(l.fecha) into v_ini from public.liga_partidos l
   where (l.temporada, l.jornada) = (select temporada, jornada from public.liga_partidos where id = p_partido)
     and l.estado not in ('POSTPONED', 'CANCELLED');
  if coalesce(v_ini, v_f) <= now() or v_e not in ('SCHEDULED', 'TIMED') then raise exception 'La jornada ya ha empezado: la quiniela está cerrada'; end if;
  if p_pron is null then
    delete from public.quiniela where jugador_id = v_yo and partido_id = p_partido;
    return;
  end if;
  if p_pron not in ('1', 'X', '2') then raise exception 'Pronóstico no válido'; end if;
  perform public._saldo(v_yo); -- le abre su cuenta de monedas si no la tenía
  insert into public.quiniela (jugador_id, partido_id, pron) values (v_yo, p_partido, p_pron)
  on conflict (jugador_id, partido_id) do update set pron = excluded.pron, updated_at = now();
end $$;

