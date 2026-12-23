-- GUMMI APP · Script 39 (DESHACER): "Adivina la leyenda" sin pistas

create or replace function public.leyenda_hoy()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id();
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_sol integer := public._leyenda_del_dia(v_dia);
  v_int jsonb; v_res boolean; v_fin boolean; v_racha integer := 0; d date;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select coalesce(jsonb_agg(public._leyenda_pistas(leyenda_id, v_sol) order by n), '[]'::jsonb),
         coalesce(bool_or(leyenda_id = v_sol), false)
    into v_int, v_res
    from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia;
  v_fin := v_res or jsonb_array_length(v_int) >= 8;
  -- racha: días seguidos acertados (hasta hoy o ayer)
  d := case when v_res then v_dia else v_dia - 1 end;
  loop
    exit when not exists (select 1 from public.leyenda_intentos where jugador_id = v_yo and dia = d and leyenda_id = public._leyenda_del_dia(d));
    v_racha := v_racha + 1; d := d - 1;
  end loop;
  return jsonb_build_object(
    'dia', v_dia, 'numero', (v_dia - date '2026-12-01') + 1,
    'intentos', v_int, 'acertado', v_res, 'terminado', v_fin, 'max', 8, 'racha', v_racha,
    'solucion', case when v_fin then public._leyenda_pistas(v_sol, v_sol) end);
end $$;

