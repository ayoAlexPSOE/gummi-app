-- GUMMI APP · Script 59 (DESHACER): el draft vuelve a completarse solo 3 horas antes del partido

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
