-- =====================================================================
-- GUMMI APP · Script 42: cada partido de la quiniela se cierra al empezar él
-- Pegar entero en Supabase > SQL Editor > New query > Run
-- Solo cambia pronosticar(). Quien llega tarde puede poner los partidos que
-- quedan y ganar sus monedas, pero no puede hacer pleno (para el pleno hay
-- que acertar todos los de la jornada, y los ya empezados no se pueden poner).
-- No toca tablas. Para deshacerlo: 42_quiniela_por_partido_down.sql
-- =====================================================================

create or replace function public.pronosticar(p_partido bigint, p_pron text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); v_f timestamptz; v_e text;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select fecha, estado into v_f, v_e from public.liga_partidos where id = p_partido;
  if v_f is null then raise exception 'Ese partido no existe'; end if;
  if v_f <= now() or v_e not in ('SCHEDULED', 'TIMED') then raise exception 'Este partido ya ha empezado: ya no se puede cambiar'; end if;
  if p_pron is null then
    delete from public.quiniela where jugador_id = v_yo and partido_id = p_partido;
    return;
  end if;
  if p_pron not in ('1', 'X', '2') then raise exception 'Pronóstico no válido'; end if;
  perform public._saldo(v_yo); -- le abre su cuenta de monedas si no la tenía
  insert into public.quiniela (jugador_id, partido_id, pron) values (v_yo, p_partido, p_pron)
  on conflict (jugador_id, partido_id) do update set pron = excluded.pron, updated_at = now();
end $$;

