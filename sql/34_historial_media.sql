-- =====================================================================
-- GUMMI APP · Script 34: evolución de la media (para la gráfica del perfil)
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade, no toca tablas ni otras funciones):
--   * Crea historial_media(): la media de un jugador después de cada partido,
--     con el mismo cálculo que las medias (script 33).
--   * Cada jugador solo puede ver la suya; el admin, la de cualquiera.
-- Necesita el 33. Para deshacerlo: 34_historial_media_down.sql
-- =====================================================================

create or replace function public.historial_media(p_jugador uuid default null)
returns table (
  partido_id bigint,       -- null = media de partida
  fecha      timestamptz,
  media      numeric,      -- media tras ese partido (0-99, 1 decimal)
  cambio     numeric       -- lo que se movió en ese partido
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  k      constant numeric := 0.06;   -- cuánto se mueve la media por partido
  v_base jsonb := '{}'::jsonb;
  v_med  jsonb := '{}'::jsonb;
  r      record;
  actual numeric;
  obj    numeric;
  esp    numeric;
  ofe    numeric;
  extra  numeric;
  kk     numeric;
  v_j    uuid;
  antes  numeric;
begin
  v_j := coalesce(p_jugador, public.mi_perfil_id());
  if v_j is null then return; end if;
  if v_j is distinct from public.mi_perfil_id() and not public.es_admin() then
    raise exception 'Solo puedes ver tu propia evolución';
  end if;

  -- 1) Media de partida
  for r in
    select pr.id,
           (select avg(x.nota)
            from (
              select v.nota,
                     row_number() over (order by v.nota, v.id)      as ra,
                     row_number() over (order by v.nota desc, v.id) as rd,
                     count(*)     over ()                           as n
              from public.votos v
              where v.votado_id = pr.id and v.partido_id is null
            ) x
            where x.n < 5 or (x.ra > 1 and x.rd > 1)) * 10 as ini,
           nm.nota as manual
    from public.perfiles pr
    left join public.notas_manuales nm on nm.jugador_id = pr.id
    where pr.id = v_j
  loop
    if r.ini is not null and r.manual is not null then
      -- Base = 50 % la nota del admin + 50 % la votación inicial
      v_base := v_base || jsonb_build_object(r.id::text, 0.5 * r.manual + 0.5 * r.ini);
      v_med  := v_med  || jsonb_build_object(r.id::text, 0.5 * r.manual + 0.5 * r.ini);
    elsif r.ini is not null then
      v_base := v_base || jsonb_build_object(r.id::text, r.ini);
      v_med  := v_med  || jsonb_build_object(r.id::text, r.ini);
    elsif r.manual is not null then
      v_base := v_base || jsonb_build_object(r.id::text, r.manual);
      v_med  := v_med  || jsonb_build_object(r.id::text, r.manual);
    end if;
  end loop;

  if v_med ? v_j::text then
    partido_id := null; fecha := null; media := round((v_med ->> v_j::text)::numeric, 1); cambio := 0;
    return next;
  end if;

  -- 2) Partidos con la votación terminada, en orden
  for r in
    with jugados as (
      select p.id, p.fecha, p.goles_a, p.goles_b
      from public.partidos p
      where p.estado in ('jugado', 'cerrado')
        and p.goles_a is not null and p.goles_b is not null
        and p.votacion_hasta is not null and p.votacion_hasta < now()
    ),
    mvp_g as (
      select x.partido_id, x.votado_id as jugador_id
      from (
        select m.partido_id, m.votado_id,
               rank() over (partition by m.partido_id order by count(*) desc) as pos
        from public.votos_mvp m
        join jugados j on j.id = m.partido_id
        group by m.partido_id, m.votado_id
      ) x
      where x.pos = 1
    ),
    ev as (
      select e.partido_id, e.jugador_id, count(*) as ga
      from public.eventos e
      group by e.partido_id, e.jugador_id
    )
    select pa.jugador_id, j.id as partido, j.fecha, pr.posicion,
           (select avg(x.nota)
            from (
              select v.nota,
                     row_number() over (order by v.nota, v.id)      as ra,
                     row_number() over (order by v.nota desc, v.id) as rd,
                     count(*)     over ()                           as n
              from public.votos v
              where v.votado_id = pa.jugador_id and v.partido_id = j.id
            ) x
            where x.n < 5 or (x.ra > 1 and x.rd > 1)) as voto,
           coalesce(ev.ga, 0) as ga,
           case
             when (pa.equipo = 'A' and j.goles_a > j.goles_b) or (pa.equipo = 'B' and j.goles_b > j.goles_a) then 1
             when (pa.equipo = 'A' and j.goles_a < j.goles_b) or (pa.equipo = 'B' and j.goles_b < j.goles_a) then -1
             else 0
           end as res,
           (mg.jugador_id is not null) as es_mvp
    from public.participaciones pa
    join jugados j on j.id = pa.partido_id
    join public.perfiles pr on pr.id = pa.jugador_id and pr.id = v_j
    left join ev   on ev.partido_id = j.id and ev.jugador_id = pa.jugador_id
    left join mvp_g mg on mg.partido_id = j.id and mg.jugador_id = pa.jugador_id
    order by j.fecha, j.id
  loop
    continue when r.voto is null;   -- sin votos en ese partido no se mueve nada

    obj := r.voto * 10;
    actual := (v_med ->> r.jugador_id::text)::numeric;
    if actual is null then
      actual := obj;                 -- primera referencia
    end if;

    esp := case r.posicion::text when 'defensa' then 0.5 when 'medio' then 0.8
                                 when 'banda' then 1.0 when 'delantero' then 1.2 else 0.8 end;
    ofe := case when r.posicion::text = 'portero' then 0
                else greatest(-1, least(1, (r.ga - esp) / (esp + 0.6))) end;
    extra := 0.5 * (0.4 * ofe + 0.3 * (case when r.es_mvp then 1 else 0 end) + 0.3 * r.res);

    -- Ritmo por tramos (script 33): subir rápido con media baja, más lento arriba; bajar siempre al 8 %
    kk := case
            when obj <= actual then 0.08
            when actual < 83 then 0.20
            when actual < 90 then 0.15
            else 0.12
          end;
    -- Premio por constancia: si le votan a su nivel o más (hasta 2 puntos por debajo), suma un poco
    if obj >= actual - 2 then
      extra := extra + case when actual < 83 then 0.4 when actual < 90 then 0.3 else 0.2 end;
    end if;
    antes := actual;
    actual := greatest(0, least(99, actual + kk * (obj - actual) + extra));
    v_med := v_med || jsonb_build_object(r.jugador_id::text, actual);
    partido_id := r.partido; fecha := r.fecha; media := round(actual, 1); cambio := round(actual - antes, 1);
    return next;
  end loop;

end;
$$;

revoke all on function public.historial_media(uuid) from public, anon;
grant execute on function public.historial_media(uuid) to authenticated;
