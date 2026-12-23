-- =====================================================================
-- GUMMI APP · Script 36: quiniela de 1ª División (da monedas)
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade cosas nuevas):
--   * liga_partidos: partidos de La Liga. Los trae solos la función "liga-sync"
--     desde football-data.org (cada hora).
--   * quiniela: el 1 / X / 2 de cada jugador en cada partido. Se puede cambiar
--     hasta que empieza ese partido.
--   * pronosticar(): guarda tu 1 / X / 2.
--   * resolver_quiniela(): reparte monedas. Cada acierto +20; pleno de jornada
--     (los 10 acertados) +300 extra. Partidos aplazados o cancelados no cuentan.
--   * Tarea "gummi-liga" (cada hora): llama a la función liga-sync.
-- Necesita el 35 (monedas). Para deshacerlo: 36_quiniela_liga_down.sql
-- =====================================================================

create table if not exists public.liga_partidos (
  id               bigint primary key,          -- id del partido en football-data.org
  temporada        integer not null,
  jornada          integer not null,
  fecha            timestamptz not null,
  local            text not null,
  visitante        text not null,
  local_corto      text,
  visitante_corto  text,
  escudo_local     text,
  escudo_visitante text,
  estado           text not null,               -- SCHEDULED, TIMED, IN_PLAY, PAUSED, FINISHED, POSTPONED…
  goles_local      integer,
  goles_visitante  integer,
  actualizado      timestamptz not null default now()
);
create index if not exists liga_partidos_jornada_idx on public.liga_partidos (temporada, jornada);

create table if not exists public.quiniela (
  jugador_id  uuid not null references public.perfiles(id) on delete cascade,
  partido_id  bigint not null references public.liga_partidos(id) on delete cascade,
  pron        text not null check (pron in ('1', 'X', '2')),
  resultado   text check (resultado in ('acierto', 'fallo', 'nulo')),
  updated_at  timestamptz not null default now(),
  primary key (jugador_id, partido_id)
);

alter table public.liga_partidos enable row level security;
alter table public.quiniela      enable row level security;

drop policy if exists "liga: ver" on public.liga_partidos;
create policy "liga: ver" on public.liga_partidos for select to authenticated using (true);
grant select, insert, update on public.liga_partidos to service_role;
grant select on public.liga_partidos to authenticated;
grant select on public.quiniela to authenticated;
revoke insert, update, delete on public.quiniela from anon, authenticated;
revoke insert, update, delete on public.liga_partidos from anon, authenticated;

-- Tus pronósticos siempre; los de los demás, cuando ese partido ya ha empezado (para comparar sin copiar)
drop policy if exists "quiniela: ver" on public.quiniela;
create policy "quiniela: ver" on public.quiniela for select to authenticated
  using (jugador_id = public.mi_perfil_id() or public.es_admin()
         or exists (select 1 from public.liga_partidos l where l.id = partido_id and l.fecha <= now()));

-- ---------- Pronosticar ----------
create or replace function public.pronosticar(p_partido bigint, p_pron text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public.mi_perfil_id(); v_f timestamptz; v_e text;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select fecha, estado into v_f, v_e from public.liga_partidos where id = p_partido;
  if v_f is null then raise exception 'Ese partido no existe'; end if;
  if v_f <= now() or v_e not in ('SCHEDULED', 'TIMED') then raise exception 'Este partido ya ha empezado'; end if;
  if p_pron is null then
    delete from public.quiniela where jugador_id = v_yo and partido_id = p_partido;
    return;
  end if;
  if p_pron not in ('1', 'X', '2') then raise exception 'Pronóstico no válido'; end if;
  perform public._saldo(v_yo); -- le abre su cuenta de monedas si no la tenía
  insert into public.quiniela (jugador_id, partido_id, pron) values (v_yo, p_partido, p_pron)
  on conflict (jugador_id, partido_id) do update set pron = excluded.pron, updated_at = now();
end $$;

-- ---------- Resolver (lo llama liga-sync y la tarea de cada 10 min) ----------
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

-- ---------- Tabla de la quiniela (aciertos por temporada) ----------
create or replace function public.ranking_quiniela(p_temporada integer default null)
returns table (jugador_id uuid, aciertos integer, jugados integer)
language sql security definer set search_path = '' stable as $$
  select q.jugador_id, count(*) filter (where q.resultado = 'acierto')::int, count(*) filter (where q.resultado in ('acierto', 'fallo'))::int
  from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
  where l.temporada = coalesce(p_temporada, (select max(temporada) from public.liga_partidos))
  group by q.jugador_id
  order by 2 desc, 3 asc;
$$;

revoke all on function public.pronosticar(bigint, text) from public, anon;
revoke all on function public.resolver_quiniela() from public, anon, authenticated;
revoke all on function public.ranking_quiniela(integer) from public, anon;
grant execute on function public.pronosticar(bigint, text) to authenticated;
grant execute on function public.ranking_quiniela(integer) to authenticated;
grant execute on function public.resolver_quiniela() to service_role;

-- ---------- Tareas automáticas ----------
-- Cada hora (minuto 7) se llama a la función liga-sync, que vive al lado de enviar-push.
create or replace function public.lanzar_liga_sync()
returns void language plpgsql security definer set search_path = '' as $$
declare v_url text; v_sec text;
begin
  select replace(url, 'enviar-push', 'liga-sync'), secreto into v_url, v_sec from public.push_config where id;
  if v_url is null then raise warning 'liga-sync: falta la dirección de las funciones (push_config.url)'; return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-gummi-secreto', v_sec),
    timeout_milliseconds := 20000);
end $$;
revoke all on function public.lanzar_liga_sync() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'gummi-liga') then perform cron.unschedule('gummi-liga'); end if;
  perform cron.schedule('gummi-liga', '7 * * * *', 'select public.lanzar_liga_sync()');
  if exists (select 1 from cron.job where jobname = 'gummi-quiniela') then perform cron.unschedule('gummi-quiniela'); end if;
  perform cron.schedule('gummi-quiniela', '*/10 * * * *', 'select public.resolver_quiniela()');
end $$;

-- Primera carga ya mismo
select public.lanzar_liga_sync();
