-- =====================================================================
-- GUMMI APP · Script 42 (DESHACER): quita el pleno al 15 y vuelve al cierre por jornada
-- Borra los pronósticos del pleno al 15. Las monedas ya ganadas se quedan.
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


create or replace function public.resolver_quiniela()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0;
begin
  -- aciertos y fallos de los partidos terminados
  update public.quiniela q
     set resultado = case
           when (case when l.goles_local > l.goles_visitante then '1' when l.goles_local < l.goles_visitante then '2' else 'X' end) = q.pron
           then 'acierto' else 'fallo' end
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado = 'FINISHED'
     and l.goles_local is not null and l.goles_visitante is not null;
  get diagnostics v_n = row_count;

  -- aplazados / cancelados: no cuentan
  update public.quiniela q set resultado = 'nulo'
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado in ('POSTPONED', 'CANCELLED', 'SUSPENDED')
     and l.fecha < now() - interval '3 days';

  -- +20 por acierto
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 20, 'quiniela', 'quiniela:' || q.partido_id
  from public.quiniela q where q.resultado = 'acierto'
  on conflict (jugador_id, ref) do nothing;

  -- +300 por pleno: jornada terminada entera y todos los partidos acertados
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 300, 'pleno', 'pleno:' || l.temporada || ':' || l.jornada
  from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
  group by q.jugador_id, l.temporada, l.jornada
  having count(*) filter (where q.resultado = 'acierto') =
         (select count(*) from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado <> 'CANCELLED')
     and not exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado not in ('FINISHED', 'CANCELLED'))
  on conflict (jugador_id, ref) do nothing;

  return v_n;
end $$;


drop function if exists public.pronosticar15(bigint, text, text);
drop table if exists public.quiniela15;
alter table public.liga_partidos drop column if exists pleno15;
