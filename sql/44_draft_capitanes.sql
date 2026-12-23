-- =====================================================================
-- GUMMI APP · Script 44: draft de capitanes (cada capitán elige desde su móvil)
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Solo AÑADE cosas (no borra ni cambia nada de lo que ya hay):
--   * Tabla "drafts": un draft por partido (capitanes, jugadores, quién empieza, colores).
--   * Tabla "draft_elecciones": cada elección, en orden.
--     Todos pueden VER el draft; nadie escribe directamente, solo con las funciones.
--   * draft_empezar   (solo admin): crea el draft y avisa a los capitanes.
--   * draft_elegir    (el capitán al que le toca, o el admin por él): elige un jugador
--                     y avisa al siguiente. Al elegir el último se guardan los equipos
--                     igual que cuando los guarda el admin (y llega el aviso de "Equipos listos").
--   * draft_deshacer  (admin o quien hizo la última elección): quita la última.
--   * draft_cancelar  (solo admin).
--   * Tarea "gummi-draft" cada 10 min: si faltan menos de 3 h para el partido y el
--     draft sigue a medias, la app termina de elegir sola para que haya equipos.
-- Turnos: elige siempre el equipo que va por detrás (su suma de medias más lo que le
-- falta, calculado con la media de los que quedan libres). Así acaban igualados.
-- Para deshacerlo: 44_draft_capitanes_down.sql
-- Se puede ejecutar más de una vez.
-- =====================================================================

create table if not exists public.drafts (
  partido_id  bigint primary key references public.partidos (id) on delete cascade,
  capitan_a   uuid not null references public.perfiles (id) on delete cascade,
  capitan_b   uuid not null references public.perfiles (id) on delete cascade,
  jugadores   uuid[] not null,                    -- todos los que juegan (capitanes incluidos)
  empieza     public.equipo not null,
  color_a     text,
  color_b     text,
  estado      text not null default 'en_curso' check (estado in ('en_curso', 'terminado', 'cancelado')),
  creado_por  uuid references public.perfiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.draft_elecciones (
  partido_id  bigint not null references public.drafts (partido_id) on delete cascade,
  orden       integer not null,
  jugador_id  uuid not null references public.perfiles (id) on delete cascade,
  equipo      public.equipo not null,
  elegido_por uuid references public.perfiles (id) on delete set null,
  automatico  boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (partido_id, jugador_id)
);
create index if not exists draft_elecciones_orden_idx on public.draft_elecciones (partido_id, orden);

alter table public.drafts enable row level security;
alter table public.draft_elecciones enable row level security;
drop policy if exists "drafts: ver" on public.drafts;
create policy "drafts: ver" on public.drafts for select to authenticated using (true);
drop policy if exists "draft_elecciones: ver" on public.draft_elecciones;
create policy "draft_elecciones: ver" on public.draft_elecciones for select to authenticated using (true);
grant select on public.drafts, public.draft_elecciones to authenticated;

-- ---------- ¿A quién le toca? ('A', 'B' o null si ya no queda nadie) ----------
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

  v_proy_a := v_sum_a + (v_tope - v_cnt_a) * v_media_libres;
  v_proy_b := v_sum_b + (v_tope - v_cnt_b) * v_media_libres;
  if abs(v_proy_a - v_proy_b) > 0.5 then
    return case when v_proy_a < v_proy_b then 'A' else 'B' end;
  end if;
  if v_cnt_a <> v_cnt_b then
    return case when v_cnt_a < v_cnt_b then 'A' else 'B' end;
  end if;
  return case when v_ultimo = 'A' then 'B' else 'A' end;
end;
$$;

-- ---------- Avisar al capitán al que le toca ----------
create or replace function public._draft_avisar_turno(p_partido bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.drafts;
  v_turno public.equipo;
  v_n integer;
  v_fecha timestamptz;
begin
  select * into d from public.drafts where partido_id = p_partido;
  v_turno := public._draft_turno(p_partido);
  if v_turno is null then return; end if;
  select count(*) into v_n from public.draft_elecciones where partido_id = p_partido;
  select fecha into v_fecha from public.partidos where id = p_partido;
  perform public.avisar(
    case when v_turno = 'A' then d.capitan_a else d.capitan_b end,
    'draft', '👑 Te toca elegir',
    'Elige al siguiente jugador de tu equipo para el partido del ' || to_char(v_fecha at time zone 'Europe/Madrid', 'DD/MM') || '.',
    'partido', p_partido, 'draft:' || p_partido || ':' || v_n || ':' || extract(epoch from d.created_at)::bigint);
end;
$$;

-- ---------- Guardar los equipos al acabar ----------
create or replace function public._draft_terminar(p_partido bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.drafts;
begin
  select * into d from public.drafts where partido_id = p_partido for update;
  if not found or d.estado <> 'en_curso' then return; end if;

  delete from public.participaciones where partido_id = p_partido;
  insert into public.participaciones (partido_id, jugador_id, equipo, posicion)
  select p_partido, x.jugador_id, x.equipo, pr.posicion
  from (
    select d.capitan_a as jugador_id, 'A'::public.equipo as equipo
    union all select d.capitan_b, 'B'
    union all select e.jugador_id, e.equipo from public.draft_elecciones e where e.partido_id = p_partido
  ) x
  join public.perfiles pr on pr.id = x.jugador_id;

  update public.partidos
  set color_a = coalesce(d.color_a, color_a),
      color_b = coalesce(d.color_b, color_b),
      estado = case when estado = 'convocatoria' then 'equipos'::public.estado_partido else estado end
  where id = p_partido;

  update public.drafts set estado = 'terminado', updated_at = now() where partido_id = p_partido;
end;
$$;

-- ---------- Empezar (admin) ----------
create or replace function public.draft_empezar(
  p_partido bigint, p_capitan_a uuid, p_capitan_b uuid, p_jugadores uuid[],
  p_empieza text, p_color_a text default null, p_color_b text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fecha timestamptz;
  v_yo uuid := public.mi_perfil_id();
begin
  if not public.es_admin() then raise exception 'Solo el admin puede empezar un draft'; end if;
  if p_capitan_a = p_capitan_b then raise exception 'Los capitanes tienen que ser dos personas distintas'; end if;
  if not (p_capitan_a = any(p_jugadores) and p_capitan_b = any(p_jugadores)) then
    raise exception 'Los capitanes tienen que estar entre los que juegan';
  end if;
  if cardinality(p_jugadores) < 2 then raise exception 'Hacen falta al menos 2 jugadores'; end if;
  if p_empieza not in ('A', 'B') then raise exception 'Empieza A o B'; end if;
  select fecha into v_fecha from public.partidos where id = p_partido and estado in ('convocatoria', 'equipos');
  if not found then raise exception 'Este partido ya no admite cambios de equipos'; end if;

  delete from public.drafts where partido_id = p_partido;  -- si había uno, se empieza de cero
  insert into public.drafts (partido_id, capitan_a, capitan_b, jugadores, empieza, color_a, color_b, creado_por)
  values (p_partido, p_capitan_a, p_capitan_b, p_jugadores, p_empieza::public.equipo, p_color_a, p_color_b, v_yo);
  -- Las camisetas se fijan ya, para que todos vean "blancos" / "negros" durante el draft
  update public.partidos set color_a = coalesce(p_color_a, color_a), color_b = coalesce(p_color_b, color_b) where id = p_partido;

  -- A los dos capitanes: que lo sepan (al que empieza le llega además el "te toca")
  perform public.avisar(c, 'draft', '👑 ¡Eres capitán!',
    'Te ha tocado ser capitán en el partido del ' || to_char(v_fecha at time zone 'Europe/Madrid', 'DD/MM')
      || '. Elegiréis por turnos; te avisamos cuando te toque.',
    'partido', p_partido, 'draftcap:' || p_partido || ':' || c || ':' || extract(epoch from now())::bigint)
  from unnest(array[p_capitan_a, p_capitan_b]) c;
  perform public._draft_avisar_turno(p_partido);
end;
$$;

-- ---------- Elegir (capitán al que le toca, o admin) ----------
create or replace function public.draft_elegir(p_partido bigint, p_jugador uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.drafts;
  v_turno public.equipo;
  v_yo uuid := public.mi_perfil_id();
  v_orden integer;
  v_tope integer;
  v_cnt_a integer;
  v_cnt_b integer;
begin
  select * into d from public.drafts where partido_id = p_partido for update;
  if not found or d.estado <> 'en_curso' then raise exception 'No hay ningún draft en marcha en este partido'; end if;
  v_turno := public._draft_turno(p_partido);
  if v_turno is null then raise exception 'Ya no queda nadie por elegir'; end if;
  if not public.es_admin() and v_yo is distinct from (case when v_turno = 'A' then d.capitan_a else d.capitan_b end) then
    raise exception 'No es tu turno';
  end if;
  if not (p_jugador = any(d.jugadores)) or p_jugador in (d.capitan_a, d.capitan_b)
     or exists (select 1 from public.draft_elecciones e where e.partido_id = p_partido and e.jugador_id = p_jugador) then
    raise exception 'Ese jugador no se puede elegir';
  end if;

  select coalesce(max(orden), 0) + 1 into v_orden from public.draft_elecciones where partido_id = p_partido;
  insert into public.draft_elecciones (partido_id, orden, jugador_id, equipo, elegido_por)
  values (p_partido, v_orden, p_jugador, v_turno, v_yo);
  update public.drafts set updated_at = now() where partido_id = p_partido;

  -- Si un equipo ya está lleno, los que quedan van al otro sin esperar
  v_tope := ceil(cardinality(d.jugadores) / 2.0);
  select 1 + count(*) filter (where equipo = 'A'), 1 + count(*) filter (where equipo = 'B')
  into v_cnt_a, v_cnt_b from public.draft_elecciones where partido_id = p_partido;
  if v_cnt_a >= v_tope or v_cnt_b >= v_tope then
    insert into public.draft_elecciones (partido_id, orden, jugador_id, equipo, automatico)
    select p_partido, v_orden + row_number() over (), j.id, case when v_cnt_a >= v_tope then 'B'::public.equipo else 'A'::public.equipo end, true
    from unnest(d.jugadores) j(id)
    where j.id not in (d.capitan_a, d.capitan_b)
      and not exists (select 1 from public.draft_elecciones e where e.partido_id = p_partido and e.jugador_id = j.id);
  end if;

  if public._draft_turno(p_partido) is null then
    perform public._draft_terminar(p_partido);
    return 'terminado';
  end if;
  perform public._draft_avisar_turno(p_partido);
  return 'sigue';
end;
$$;

-- ---------- Deshacer la última elección (admin o quien la hizo) ----------
create or replace function public.draft_deshacer(p_partido bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.draft_elecciones;
begin
  perform 1 from public.drafts where partido_id = p_partido and estado = 'en_curso' for update;
  if not found then raise exception 'No hay ningún draft en marcha en este partido'; end if;
  select * into e from public.draft_elecciones where partido_id = p_partido and not automatico order by orden desc limit 1;
  if not found then raise exception 'No hay nada que deshacer'; end if;
  if not public.es_admin() and e.elegido_por is distinct from public.mi_perfil_id() then
    raise exception 'Solo puede deshacerlo quien eligió o el admin';
  end if;
  delete from public.draft_elecciones where partido_id = p_partido and orden >= e.orden;
  update public.drafts set updated_at = now() where partido_id = p_partido;
  perform public._draft_avisar_turno(p_partido);
end;
$$;

-- ---------- Cancelar (admin) ----------
create or replace function public.draft_cancelar(p_partido bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then raise exception 'Solo el admin puede cancelar el draft'; end if;
  update public.drafts set estado = 'cancelado', updated_at = now() where partido_id = p_partido and estado = 'en_curso';
end;
$$;

-- ---------- Completar sola los drafts a punto de empezar (tarea programada) ----------
-- Elige por el capitán al que le toca al jugador con más media que quede libre.
create or replace function public.draft_completar_pendientes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  q record;
  v_turno public.equipo;
  v_jug uuid;
  v_n integer := 0;
  d public.drafts;
begin
  for q in
    select dr.partido_id from public.drafts dr join public.partidos p on p.id = dr.partido_id
    where dr.estado = 'en_curso' and p.fecha < now() + interval '3 hours'
  loop
    select * into d from public.drafts where partido_id = q.partido_id;
    loop
      v_turno := public._draft_turno(q.partido_id);
      exit when v_turno is null;
      select j.id into v_jug
      from unnest(d.jugadores) j(id)
      left join public.medias_internas() m on m.jugador_id = j.id
      where j.id not in (d.capitan_a, d.capitan_b)
        and not exists (select 1 from public.draft_elecciones e where e.partido_id = q.partido_id and e.jugador_id = j.id)
      order by coalesce(m.nota, 50) desc
      limit 1;
      insert into public.draft_elecciones (partido_id, orden, jugador_id, equipo, automatico)
      values (q.partido_id, (select coalesce(max(orden), 0) + 1 from public.draft_elecciones where partido_id = q.partido_id), v_jug, v_turno, true);
    end loop;
    perform public._draft_terminar(q.partido_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke all on function public._draft_turno(bigint) from public, anon, authenticated;
revoke all on function public._draft_avisar_turno(bigint) from public, anon, authenticated;
revoke all on function public._draft_terminar(bigint) from public, anon, authenticated;
revoke all on function public.draft_completar_pendientes() from public, anon, authenticated;
revoke all on function public.draft_empezar(bigint, uuid, uuid, uuid[], text, text, text) from public, anon;
revoke all on function public.draft_elegir(bigint, uuid) from public, anon;
revoke all on function public.draft_deshacer(bigint) from public, anon;
revoke all on function public.draft_cancelar(bigint) from public, anon;
grant execute on function public.draft_empezar(bigint, uuid, uuid, uuid[], text, text, text) to authenticated;
grant execute on function public.draft_elegir(bigint, uuid) to authenticated;
grant execute on function public.draft_deshacer(bigint) to authenticated;
grant execute on function public.draft_cancelar(bigint) to authenticated;

-- Cada 10 minutos: termina los drafts de partidos que empiezan en menos de 3 h
do $$
begin
  if exists (select 1 from cron.job where jobname = 'gummi-draft') then
    perform cron.unschedule('gummi-draft');
  end if;
  perform cron.schedule('gummi-draft', '*/10 * * * *', 'select public.draft_completar_pendientes()');
end $$;
