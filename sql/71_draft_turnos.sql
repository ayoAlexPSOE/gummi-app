-- =====================================================================
-- GUMMI APP · Script 71: en el draft nadie elige más de 2 veces seguidas
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 44.
-- Qué pasaba: elegía siempre el equipo que iba por detrás en media, sin límite. Si un capitán tenía la media
-- bastante más baja que el otro, le podía tocar 3, 4 o más veces seguidas.
-- Qué hace: cambia solo _draft_turno(), la función que dice a quién le toca:
--   * cada ronda elige uno de cada equipo, y la empieza el que va por detrás en media;
--   * así, como mucho, un capitán elige 2 veces seguidas (la última de una ronda y la primera de la siguiente).
-- Vale desde ya, también para los drafts en marcha: lo elegido se queda como está, y si con la regla nueva
-- le toca al otro capitán, le llega el aviso.
-- No toca tablas, columnas, permisos ni nada de lo ya elegido. Se puede ejecutar más de una vez.
-- Para deshacerlo: 71_draft_turnos_down.sql
-- =====================================================================

begin;

create temporary table _antes on commit drop as
  select partido_id, public._draft_turno(partido_id) as turno from public.drafts where estado = 'en_curso';

create or replace function public._draft_turno(p_partido bigint)
returns public.equipo
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d public.drafts;
  v_tope integer;
  v_cnt_a integer; v_cnt_b integer;
  v_sum_a numeric; v_sum_b numeric;
  v_libres integer; v_media_libres numeric;
  v_proy_a numeric; v_proy_b numeric;
  v_ultimo public.equipo;
  v_penultimo public.equipo;
begin
  select * into d from public.drafts where partido_id = p_partido;
  if not found or d.estado <> 'en_curso' then return null; end if;
  v_tope := ceil(cardinality(d.jugadores) / 2.0);

  with m as (select jugador_id, nota from public.medias_internas()),
  eq as (
    select d.capitan_a as jugador_id, 'A'::public.equipo as equipo
    union all select d.capitan_b, 'B'
    union all select e.jugador_id, e.equipo from public.draft_elecciones e where e.partido_id = p_partido
  )
  select count(*) filter (where eq.equipo = 'A'), count(*) filter (where eq.equipo = 'B'),
         coalesce(sum(coalesce(m.nota, 50)) filter (where eq.equipo = 'A'), 0),
         coalesce(sum(coalesce(m.nota, 50)) filter (where eq.equipo = 'B'), 0)
  into v_cnt_a, v_cnt_b, v_sum_a, v_sum_b
  from eq left join m on m.jugador_id = eq.jugador_id;

  select count(*), avg(coalesce(m.nota, 50))
  into v_libres, v_media_libres
  from unnest(d.jugadores) j(jugador_id)
  left join public.medias_internas() m on m.jugador_id = j.jugador_id
  where j.jugador_id not in (d.capitan_a, d.capitan_b)
    and not exists (select 1 from public.draft_elecciones e where e.partido_id = p_partido and e.jugador_id = j.jugador_id);

  if v_libres = 0 then return null; end if;
  if v_cnt_a >= v_tope then return 'B'; end if;
  if v_cnt_b >= v_tope then return 'A'; end if;

  select e.equipo into v_ultimo from public.draft_elecciones e where e.partido_id = p_partido order by e.orden desc limit 1;
  if v_ultimo is null then return d.empieza; end if;

  -- Nunca más de 2 seguidas (hace falta para los drafts que empezaron con la regla de antes)
  select e.equipo into v_penultimo from public.draft_elecciones e where e.partido_id = p_partido order by e.orden desc offset 1 limit 1;
  if v_penultimo = v_ultimo then return case when v_ultimo = 'A' then 'B' else 'A' end; end if;
  -- Cada ronda elige uno de cada equipo: si uno lleva menos, le toca
  if v_cnt_a <> v_cnt_b then return case when v_cnt_a < v_cnt_b then 'A' else 'B' end; end if;
  -- Ronda nueva: empieza el que va por detrás en media

  v_proy_a := v_sum_a + (v_tope - v_cnt_a) * v_media_libres;
  v_proy_b := v_sum_b + (v_tope - v_cnt_b) * v_media_libres;
  if abs(v_proy_a - v_proy_b) > 0.5 then
    return case when v_proy_a < v_proy_b then 'A' else 'B' end;
  end if;
  return case when v_ultimo = 'A' then 'B' else 'A' end;
end;
$$;
revoke all on function public._draft_turno(bigint) from public, anon, authenticated;

-- En los drafts en marcha, avisar al capitán si con la regla nueva le toca a él
select count(public._draft_avisar_turno(partido_id)) as avisados
from _antes where public._draft_turno(partido_id) is distinct from turno;

commit;
