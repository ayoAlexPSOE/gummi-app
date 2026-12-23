-- =====================================================================
-- GUMMI APP · Script 39: pistas en "Adivina la leyenda"
-- Pegar entero en Supabase > SQL Editor > New query > Run
-- Solo cambia leyenda_hoy(): con 3 fallos sale una pista (cuántos clubes
-- importantes tuvo) y con 5 otra (un club de su carrera que no es el famoso).
-- Para deshacerlo: 39_leyenda_pistas_down.sql
-- =====================================================================

create or replace function public.leyenda_hoy()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id();
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_sol integer := public._leyenda_del_dia(v_dia);
  v_int jsonb; v_res boolean; v_fin boolean; v_racha integer := 0; d date;
  v_s public.leyendas; v_fallos integer; v_pistas jsonb := '[]'::jsonb; v_otro text;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select coalesce(jsonb_agg(public._leyenda_pistas(leyenda_id, v_sol) order by n), '[]'::jsonb),
         coalesce(bool_or(leyenda_id = v_sol), false)
    into v_int, v_res
    from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia;
  v_fin := v_res or jsonb_array_length(v_int) >= 8;
  -- Pistas (no muy obvias): a los 3 fallos y a los 5
  v_fallos := jsonb_array_length(v_int) - case when v_res then 1 else 0 end;
  select * into v_s from public.leyendas where id = v_sol;
  if v_fallos >= 3 then
    v_pistas := v_pistas || to_jsonb(case when cardinality(v_s.clubes) = 1 then 'Jugó toda su carrera en un solo club'
                                          else 'Pasó por ' || cardinality(v_s.clubes) || ' clubes importantes' end);
  end if;
  if v_fallos >= 5 then
    -- un club de su carrera que no es el que más se le recuerda (siempre el mismo para ese jugador)
    select c into v_otro from unnest(v_s.clubes) c where c <> v_s.club order by md5(c || v_s.id::text) limit 1;
    v_pistas := v_pistas || to_jsonb(coalesce('Otro club de su carrera: ' || v_otro, 'Nunca jugó fuera de su club de siempre'));
  end if;
  -- racha: días seguidos acertados (hasta hoy o ayer)
  d := case when v_res then v_dia else v_dia - 1 end;
  loop
    exit when not exists (select 1 from public.leyenda_intentos where jugador_id = v_yo and dia = d and leyenda_id = public._leyenda_del_dia(d));
    v_racha := v_racha + 1; d := d - 1;
  end loop;
  return jsonb_build_object(
    'dia', v_dia, 'numero', (v_dia - date '2026-12-01') + 1,
    'intentos', v_int, 'acertado', v_res, 'terminado', v_fin, 'max', 8, 'racha', v_racha, 'pistas', v_pistas,
    'solucion', case when v_fin then public._leyenda_pistas(v_sol, v_sol) end);
end $$;

