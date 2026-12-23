-- =====================================================================
-- GUMMI APP · Script 40: cierre de la quiniela con partidos adelantados
-- Pegar entero en Supabase > SQL Editor > New query > Run
-- Solo cambia pronosticar(): la jornada se cierra al empezar el primer partido
-- de su fin de semana; un partido adelantado semanas antes se cierra solo él
-- (antes cerraba la jornada entera antes de tiempo). No toca tablas.
-- Para deshacerlo: 40_quiniela_adelantados_down.sql
-- =====================================================================

create or replace function public.pronosticar(p_partido bigint, p_pron text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); v_f timestamptz; v_e text; v_ini timestamptz;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select fecha, estado into v_f, v_e from public.liga_partidos where id = p_partido;
  if v_f is null then raise exception 'Ese partido no existe'; end if;
  -- la jornada entera se cierra cuando empieza su primer partido
  -- (los partidos adelantados semanas antes no cuentan: solo el bloque de la jornada,
  --  es decir, los que se juegan hasta 4 días antes de la fecha central de la jornada)
  with j as (
    select l.fecha from public.liga_partidos l
    where (l.temporada, l.jornada) = (select temporada, jornada from public.liga_partidos where id = p_partido)
      and l.estado not in ('POSTPONED', 'CANCELLED')),
  centro as (select percentile_disc(0.5) within group (order by fecha) as f from j)
  select min(j.fecha) into v_ini from j, centro where j.fecha >= centro.f - interval '4 days';
  if v_f <= now() or coalesce(v_ini, v_f) <= now() or v_e not in ('SCHEDULED', 'TIMED') then raise exception 'La jornada ya ha empezado: la quiniela está cerrada'; end if;
  if p_pron is null then
    delete from public.quiniela where jugador_id = v_yo and partido_id = p_partido;
    return;
  end if;
  if p_pron not in ('1', 'X', '2') then raise exception 'Pronóstico no válido'; end if;
  perform public._saldo(v_yo); -- le abre su cuenta de monedas si no la tenía
  insert into public.quiniela (jugador_id, partido_id, pron) values (v_yo, p_partido, p_pron)
  on conflict (jugador_id, partido_id) do update set pron = excluded.pron, updated_at = now();
end $$;

