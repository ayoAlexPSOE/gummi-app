-- Deshace el script 70: todos vuelven a ver el draft en directo.
begin;
drop policy if exists "draft_elecciones: solo capitanes" on public.draft_elecciones;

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

drop function if exists public.draft_elegidos(bigint);
commit;
