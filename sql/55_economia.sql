-- =====================================================================
-- GUMMI APP · Script 55: nueva economía de Gummis
--   Partido: jugar +150 (antes 50) · ganar +50 · cada gol +20 · cada asistencia +10
--            · salir en el once ideal +50 · MVP +250 (antes 100)
--   Leyenda: 50 → 10 según intentos (antes 100 → 20)
--   Regalo de bienvenida a la 2.0: +2.000 a todos (a los que ya tienen cuenta, ahora;
--   a los nuevos, al entrar por primera vez junto a los 1.000 de inicio)
--   Quiniela, rescate y tienda: sin cambios.
-- Qué hace: vuelve a crear _saldo(), resolver_apuestas() y leyenda_intentar() con estos premios.
-- Lo ya cobrado no cambia. No borra ni renombra nada. Para deshacerlo: 55_economia_down.sql
-- =====================================================================

create or replace function public._saldo(p_jugador uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform public._dar_monedas(p_jugador, 1000, 'inicio', 'inicio');
  -- regalo de bienvenida a la 2.0 (script 55)
  perform public._dar_monedas(p_jugador, 2000, 'regalo', 'bienvenida20');
  return coalesce((select sum(cantidad) from public.monedas_mov where jugador_id = p_jugador), 0);
end $$;

create or replace function public.resolver_apuestas()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record; ap record; v_n integer := 0; v_mvp uuid[]; v_goles integer; v_res text;
  v_pend integer; v_perd integer; v_cuota numeric;
begin
  -- selecciones pendientes de partidos con resultado
  for r in
    select s.id, s.mercado, s.opcion, p.id partido, p.goles_a, p.goles_b, p.votacion_hasta
    from public.apuestas_sel s join public.apuestas a on a.id = s.apuesta_id
    join public.partidos p on p.id = a.partido_id
    where s.resultado is null and a.estado = 'pendiente' and p.goles_a is not null and p.goles_b is not null
      and p.estado in ('jugado', 'cerrado')
  loop
    v_res := null;
    if r.mercado = 'ganador' then
      v_res := case when (r.opcion = 'A' and r.goles_a > r.goles_b) or (r.opcion = 'B' and r.goles_b > r.goles_a)
                      or (r.opcion = 'X' and r.goles_a = r.goles_b) then 'ganada' else 'perdida' end;
    elsif r.mercado in ('mas', 'menos') then
      v_res := case when (r.mercado = 'mas') = ((r.goles_a + r.goles_b) > r.opcion::numeric) then 'ganada' else 'perdida' end;
    elsif r.mercado = 'marca' then
      if not exists (select 1 from public.participaciones where partido_id = r.partido and jugador_id = r.opcion::uuid) then
        v_res := 'anulada';
      else
        select count(*) into v_goles from public.eventos where partido_id = r.partido and jugador_id = r.opcion::uuid and tipo = 'gol';
        v_res := case when v_goles > 0 then 'ganada' else 'perdida' end;
      end if;
    elsif r.mercado = 'mvp' and r.votacion_hasta is not null and r.votacion_hasta < now() then
      select array_agg(votado_id) into v_mvp from (
        select votado_id, rank() over (order by count(*) desc) rk from public.votos_mvp where partido_id = r.partido group by votado_id) t
      where rk = 1;
      v_res := case when v_mvp is null then 'anulada' when r.opcion::uuid = any(v_mvp) then 'ganada' else 'perdida' end;
    end if;
    if v_res is not null then update public.apuestas_sel set resultado = v_res where id = r.id; end if;
  end loop;

  -- cerrar apuestas: pierde si falla una; gana si están todas decididas
  for ap in select * from public.apuestas where estado = 'pendiente' loop
    if ap.partido_id is null then
      update public.apuestas set estado = 'anulada', pago = importe, resuelta_at = now() where id = ap.id;
      perform public._dar_monedas(ap.jugador_id, ap.importe, 'premio', 'pago:' || ap.id);
      v_n := v_n + 1; continue;
    end if;
    select count(*) filter (where resultado is null), count(*) filter (where resultado = 'perdida'),
           coalesce(exp(sum(ln(case when resultado = 'ganada' then cuota else 1 end))), 1)
      into v_pend, v_perd, v_cuota from public.apuestas_sel where apuesta_id = ap.id;
    if v_perd > 0 then
      update public.apuestas set estado = 'perdida', pago = 0, resuelta_at = now() where id = ap.id;
      v_n := v_n + 1;
    elsif v_pend = 0 then
      update public.apuestas
         set estado = case when v_cuota = 1 and not exists (select 1 from public.apuestas_sel where apuesta_id = ap.id and resultado = 'ganada') then 'anulada' else 'ganada' end,
             pago = floor(ap.importe * v_cuota), resuelta_at = now()
       where id = ap.id;
      perform public._dar_monedas(ap.jugador_id, floor(ap.importe * v_cuota)::int, 'premio', 'pago:' || ap.id);
      v_n := v_n + 1;
    end if;
  end loop;

  -- Gummis por el partido (script 55), solo a quien ya tiene cuenta y por partidos desde que la tiene:
  -- jugar +150 · ganar +50 · cada gol +20 · cada asistencia +10 · once ideal +50 · MVP +250
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select x.jugador_id, 150, 'partido', 'jugar:' || x.partido_id
  from public.participaciones x join public.partidos p on p.id = x.partido_id
  where p.goles_a is not null and p.estado in ('jugado', 'cerrado')
    and exists (select 1 from public.monedas_mov m where m.jugador_id = x.jugador_id and m.ref = 'inicio')
    and p.fecha > (select min(created_at) from public.monedas_mov m where m.jugador_id = x.jugador_id)
  on conflict (jugador_id, ref) do nothing;

  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select x.jugador_id, 50, 'partido', 'ganar:' || x.partido_id
  from public.participaciones x join public.partidos p on p.id = x.partido_id
  where p.goles_a is not null and p.goles_b is not null and p.estado in ('jugado', 'cerrado')
    and ((x.equipo = 'A' and p.goles_a > p.goles_b) or (x.equipo = 'B' and p.goles_b > p.goles_a))
    and exists (select 1 from public.monedas_mov m where m.jugador_id = x.jugador_id and m.ref = 'inicio')
    and p.fecha > (select min(created_at) from public.monedas_mov m where m.jugador_id = x.jugador_id)
  on conflict (jugador_id, ref) do nothing;

  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select x.jugador_id, e.n, 'partido', 'goles:' || x.partido_id
  from public.participaciones x join public.partidos p on p.id = x.partido_id
  join lateral (
    select sum(case ev.tipo when 'gol' then 20 when 'asistencia' then 10 else 0 end)::int as n
    from public.eventos ev where ev.partido_id = x.partido_id and ev.jugador_id = x.jugador_id
  ) e on e.n > 0
  where p.goles_a is not null and p.estado in ('jugado', 'cerrado')
    and exists (select 1 from public.monedas_mov m where m.jugador_id = x.jugador_id and m.ref = 'inicio')
    and p.fecha > (select min(created_at) from public.monedas_mov m where m.jugador_id = x.jugador_id)
  on conflict (jugador_id, ref) do nothing;

  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select x.jugador_id, 50, 'partido', 'once:' || x.partido_id
  from public.participaciones x join public.partidos p on p.id = x.partido_id
  where p.goles_a is not null and p.estado in ('jugado', 'cerrado')
    and p.votacion_hasta is not null and p.votacion_hasta < now()
    and x.jugador_id in (select public._once_ideal_ids(p.id))
    and exists (select 1 from public.monedas_mov m where m.jugador_id = x.jugador_id and m.ref = 'inicio')
    and p.fecha > (select min(created_at) from public.monedas_mov m where m.jugador_id = x.jugador_id)
  on conflict (jugador_id, ref) do nothing;

  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select t.votado_id, 250, 'mvp', 'mvp:' || t.partido_id
  from (select v.partido_id, v.votado_id, rank() over (partition by v.partido_id order by count(*) desc) rk
        from public.votos_mvp v join public.partidos p on p.id = v.partido_id
        where p.votacion_hasta < now() group by v.partido_id, v.votado_id) t
  join public.partidos p on p.id = t.partido_id
  where t.rk = 1
    and exists (select 1 from public.monedas_mov m where m.jugador_id = t.votado_id and m.ref = 'inicio')
    and p.fecha > (select min(created_at) from public.monedas_mov m where m.jugador_id = t.votado_id)
  on conflict (jugador_id, ref) do nothing;

  -- rescate semanal: quien tenga menos de 100 recibe 200 (una vez por semana)
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select jugador_id, 200, 'rescate', 'rescate:' || to_char(now(), 'IYYY-IW')
  from public.monedas_mov group by jugador_id having sum(cantidad) < 100
  on conflict (jugador_id, ref) do nothing;

  return v_n;
end $$;

create or replace function public.leyenda_intentar(p_leyenda integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id();
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_sol integer := public._leyenda_del_dia(v_dia);
  v_n integer;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  if not exists (select 1 from public.leyendas where id = p_leyenda) then raise exception 'Ese futbolista no está en la lista'; end if;
  perform pg_advisory_xact_lock(hashtext('leyenda:' || v_yo::text));
  if exists (select 1 from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia and leyenda_id = v_sol) then
    raise exception 'Ya la has acertado hoy. ¡Vuelve mañana!';
  end if;
  select count(*) into v_n from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia;
  if v_n >= 8 then raise exception 'Ya has gastado los 8 intentos de hoy'; end if;
  if exists (select 1 from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia and leyenda_id = p_leyenda) then
    raise exception 'Ya has probado con ese';
  end if;
  insert into public.leyenda_intentos (jugador_id, dia, n, leyenda_id) values (v_yo, v_dia, v_n + 1, p_leyenda);
  if p_leyenda = v_sol then
    perform public._saldo(v_yo);
    perform public._dar_monedas(v_yo, (array[50, 43, 35, 30, 25, 20, 15, 10])[v_n + 1], 'leyenda', 'leyenda:' || v_dia);
  end if;
  return public.leyenda_hoy();
end $$;

-- regalo de bienvenida a quien ya tiene cuenta de Gummis
insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
select distinct jugador_id, 2000, 'regalo', 'bienvenida20' from public.monedas_mov where ref = 'inicio'
on conflict (jugador_id, ref) do nothing;

select public.resolver_apuestas();
