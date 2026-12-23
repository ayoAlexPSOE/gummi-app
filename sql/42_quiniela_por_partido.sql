-- =====================================================================
-- GUMMI APP · Script 42: quiniela por partido + pleno al 15
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade cosas y cambia dos funciones; no borra nada):
--   * Cada partido se cierra cuando empieza él. Quien llega tarde puede poner
--     los que quedan (y ganar sus monedas), pero ya no puede hacer pleno.
--   * Pleno al 15: el último partido de cada jornada se juega como en la quiniela
--     real: aciertas los goles de cada equipo (0, 1, 2 o M = 3 o más).
--     Cada jornada se abre cuando LaLiga fija todos sus horarios.
--     Acertar los dos da +60. Ese partido no entra en el 1 / X / 2 ni en el pleno.
--   * Nuevo: columna liga_partidos.pleno15, tabla quiniela15 y función pronosticar15().
-- Necesita el 36. Para deshacerlo: 42_quiniela_por_partido_down.sql
-- =====================================================================

alter table public.liga_partidos add column if not exists pleno15 boolean not null default false;

create table if not exists public.quiniela15 (
  jugador_id      uuid not null references public.perfiles(id) on delete cascade,
  partido_id      bigint not null references public.liga_partidos(id) on delete cascade,
  goles_local     text not null check (goles_local in ('0', '1', '2', 'M')),
  goles_visitante text not null check (goles_visitante in ('0', '1', '2', 'M')),
  resultado       text check (resultado in ('acierto', 'fallo', 'nulo')),
  updated_at      timestamptz not null default now(),
  primary key (jugador_id, partido_id)
);
alter table public.quiniela15 enable row level security;
drop policy if exists "quiniela15: ver" on public.quiniela15;
create policy "quiniela15: ver" on public.quiniela15 for select to authenticated
  using (jugador_id = public.mi_perfil_id() or public.es_admin()
         or exists (select 1 from public.liga_partidos l where l.id = partido_id and l.fecha <= now()));
grant select on public.quiniela15 to authenticated;
revoke insert, update, delete on public.quiniela15 from anon, authenticated;

-- 1 / X / 2: cada partido se cierra al empezar él
create or replace function public.pronosticar(p_partido bigint, p_pron text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); v_f timestamptz; v_e text;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select fecha, estado into v_f, v_e from public.liga_partidos where id = p_partido;
  if v_f is null then raise exception 'Ese partido no existe'; end if;
  if v_f <= now() or v_e not in ('SCHEDULED', 'TIMED') then raise exception 'Este partido ya ha empezado: ya no se puede cambiar'; end if;
  if not exists (select 1 from public.liga_partidos x join public.liga_partidos y on y.temporada = x.temporada and y.jornada = x.jornada
                 where x.id = p_partido and y.pleno15) then
    raise exception 'Aún no se puede jugar esta jornada: LaLiga no ha fijado los horarios';
  end if;
  if exists (select 1 from public.liga_partidos where id = p_partido and pleno15) then
    raise exception 'Este es el pleno al 15: se acierta con los goles de cada equipo';
  end if;
  if p_pron is null then
    delete from public.quiniela where jugador_id = v_yo and partido_id = p_partido;
    return;
  end if;
  if p_pron not in ('1', 'X', '2') then raise exception 'Pronóstico no válido'; end if;
  perform public._saldo(v_yo); -- le abre su cuenta de monedas si no la tenía
  insert into public.quiniela (jugador_id, partido_id, pron) values (v_yo, p_partido, p_pron)
  on conflict (jugador_id, partido_id) do update set pron = excluded.pron, updated_at = now();
end $$;


-- Pleno al 15: goles de cada equipo
create or replace function public.pronosticar15(p_partido bigint, p_local text, p_visitante text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); l public.liga_partidos;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select * into l from public.liga_partidos where id = p_partido;
  if l.id is null or not l.pleno15 then raise exception 'Este partido no es el pleno al 15'; end if;
  if l.fecha <= now() or l.estado not in ('SCHEDULED', 'TIMED') then raise exception 'Este partido ya ha empezado: ya no se puede cambiar'; end if;
  if p_local is null or p_visitante is null then
    delete from public.quiniela15 where jugador_id = v_yo and partido_id = p_partido;
    return;
  end if;
  if p_local not in ('0', '1', '2', 'M') or p_visitante not in ('0', '1', '2', 'M') then raise exception 'Pronóstico no válido'; end if;
  perform public._saldo(v_yo);
  insert into public.quiniela15 (jugador_id, partido_id, goles_local, goles_visitante) values (v_yo, p_partido, p_local, p_visitante)
  on conflict (jugador_id, partido_id) do update set goles_local = excluded.goles_local, goles_visitante = excluded.goles_visitante, updated_at = now();
end $$;
revoke all on function public.pronosticar15(bigint, text, text) from public, anon;
grant execute on function public.pronosticar15(bigint, text, text) to authenticated;

-- Reparto de monedas (ahora también el pleno al 15) y elección del pleno al 15 de cada jornada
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

  -- Pleno al 15: goles de cada equipo (0, 1, 2 o M = 3 o más)
  update public.quiniela15 q
     set resultado = case when q.goles_local = (case when l.goles_local >= 3 then 'M' else l.goles_local::text end)
                           and q.goles_visitante = (case when l.goles_visitante >= 3 then 'M' else l.goles_visitante::text end)
                          then 'acierto' else 'fallo' end
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado = 'FINISHED'
     and l.goles_local is not null and l.goles_visitante is not null;
  update public.quiniela15 q set resultado = 'nulo'
    from public.liga_partidos l
   where l.id = q.partido_id and q.resultado is null and l.estado in ('POSTPONED', 'CANCELLED', 'SUSPENDED')
     and l.fecha < now() - interval '3 days';
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 60, 'quiniela', 'q15:' || q.partido_id
  from public.quiniela15 q where q.resultado = 'acierto'
  on conflict (jugador_id, ref) do nothing;

  -- +300 por pleno: jornada terminada entera y todos los 1/X/2 acertados (el pleno al 15 va aparte)
  insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
  select q.jugador_id, 300, 'pleno', 'pleno:' || l.temporada || ':' || l.jornada
  from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
  group by q.jugador_id, l.temporada, l.jornada
  having count(*) filter (where q.resultado = 'acierto') =
         (select count(*) from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado <> 'CANCELLED' and not x.pleno15)
     and not exists (select 1 from public.liga_partidos x where x.temporada = l.temporada and x.jornada = l.jornada and x.estado not in ('FINISHED', 'CANCELLED'))
  on conflict (jugador_id, ref) do nothing;

  -- Pleno al 15: el último partido de la jornada. Se elige cuando LaLiga ya ha fijado todos
  -- los horarios de la jornada (football-data pone las 00:00 UTC mientras no hay hora).
  -- Los partidos adelantados semanas antes no cuentan.
  update public.liga_partidos l set pleno15 = true
  from (
    select distinct on (x.temporada, x.jornada) x.id
    from public.liga_partidos x
    join lateral (
      select percentile_disc(0.5) within group (order by y.fecha) as centro
      from public.liga_partidos y
      where y.temporada = x.temporada and y.jornada = x.jornada and y.estado not in ('POSTPONED', 'CANCELLED')
    ) c on true
    where x.estado in ('SCHEDULED', 'TIMED') and x.fecha > now() + interval '1 hour'
      and x.fecha >= c.centro - interval '4 days'
      and not exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada and y.pleno15)
      and not exists (select 1 from public.liga_partidos y where y.temporada = x.temporada and y.jornada = x.jornada
                        and y.estado = 'SCHEDULED' and (y.fecha at time zone 'UTC')::time = '00:00')
    order by x.temporada, x.jornada, x.fecha desc, x.id desc
  ) e
  where l.id = e.id;

  return v_n;
end $$;


-- Elegir ya el pleno al 15 de las jornadas que vienen
select public.resolver_quiniela();
