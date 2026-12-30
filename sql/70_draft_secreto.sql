-- =====================================================================
-- GUMMI APP · Script 70: el draft es secreto hasta que están los equipos
-- Pegar entero en Supabase > SQL Editor > New query > Run. Necesita el 44.
-- Qué hace:
--   1) Añade una política a draft_elecciones que cierra más el acceso: lo elegido solo lo pueden leer los dos
--      capitanes de ese draft (y el admin), y solo mientras está en marcha. Al acabar no lo lee nadie desde la app,
--      así que tampoco se puede saber el orden. La política que ya había no se toca: se tienen que cumplir las dos.
--   2) _draft_terminar(): igual que en el 44, pero guarda los equipos por orden alfabético, no en el que se eligieron.
--   3) draft_elegidos(): nueva. Dice solo cuántos van elegidos, sin decir quiénes, para enseñar cómo avanza.
-- No borra ni renombra tablas, columnas ni políticas. No toca los drafts ni los equipos que ya hay.
-- Para deshacerlo: 70_draft_secreto_down.sql
-- =====================================================================

begin;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'draft_elecciones' and policyname = 'draft_elecciones: solo capitanes') then
    create policy "draft_elecciones: solo capitanes" on public.draft_elecciones as restrictive for select to authenticated
    using (exists (
      select 1 from public.drafts d
      where d.partido_id = draft_elecciones.partido_id and d.estado = 'en_curso'
        and ((select public.mi_perfil_id()) in (d.capitan_a, d.capitan_b) or (select public.es_admin()))
    ));
  end if;
end $$;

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
  join public.perfiles pr on pr.id = x.jugador_id
  order by lower(coalesce(nullif(pr.apodo, ''), pr.nombre)), x.jugador_id;  -- que no se note en qué orden se eligió

  update public.partidos
  set color_a = coalesce(d.color_a, color_a),
      color_b = coalesce(d.color_b, color_b),
      estado = case when estado = 'convocatoria' then 'equipos'::public.estado_partido else estado end
  where id = p_partido;

  update public.drafts set estado = 'terminado', updated_at = now() where partido_id = p_partido;
end;
$$;

create or replace function public.draft_elegidos(p_partido bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.draft_elecciones e
  join public.drafts d on d.partido_id = e.partido_id and d.estado = 'en_curso' where e.partido_id = p_partido;
$$;
revoke all on function public._draft_terminar(bigint) from public, anon, authenticated;
revoke all on function public.draft_elegidos(bigint) from public, anon;
grant execute on function public.draft_elegidos(bigint) to authenticated;

commit;
