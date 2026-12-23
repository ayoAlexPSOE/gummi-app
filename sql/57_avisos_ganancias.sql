-- =====================================================================
-- GUMMI APP · Script 57: avisos cuando ganas Gummis
-- Qué hace:
--   * Función nueva avisar_ganancias(), que se ejecuta sola cada 10 minutos y avisa de:
--       - Apuestas: cuando ganas una (o se anula y se te devuelve lo apostado).
--       - Partido: al cerrarse la votación, un único aviso con todo lo que has ganado por él.
--       - Quiniela: al terminar la jornada entera, tus aciertos y lo que te llevas.
--   * Solo avisa de lo de los últimos 3 días, y una sola vez de cada cosa.
-- No toca ninguna función, tabla ni dato que ya exista. Necesita el 53 y el 55.
-- Para deshacerlo: 57_avisos_ganancias_down.sql
-- =====================================================================

create or replace function public.avisar_ganancias()
returns void language plpgsql security definer set search_path = '' as $$
declare r record; v_tit text; v_txt text;
begin
  -- que todo lo de ahora esté ya pagado antes de avisar (no paga dos veces)
  perform public.resolver_apuestas();
  perform public.resolver_quiniela();

  -- 1) Apuestas ganadas o anuladas
  for r in
    select a.* from public.apuestas a
    where a.estado in ('ganada', 'anulada') and a.resuelta_at > now() - interval '3 days'
  loop
    if r.estado = 'ganada' then
      perform public.avisar(r.jugador_id, 'ganancia', '🎉 ¡Apuesta ganada!',
        'Apostaste ' || public._gummis(r.importe) || ' y te llevas ' || public._gummis(r.pago) || '.',
        'apuestas', null, 'apuesta:' || r.id);
    else
      perform public.avisar(r.jugador_id, 'ganancia', '↩️ Apuesta anulada',
        'Te hemos devuelto ' || public._gummis(r.importe) || '.', 'apuestas', null, 'apuesta:' || r.id);
    end if;
  end loop;

  -- 2) Lo ganado en un partido: un solo aviso, cuando ya se sabe el MVP y el once ideal
  for r in
    select m.jugador_id, p.id as partido_id, p.fecha, sum(m.cantidad)::int as total,
           string_agg(x.txt || ' ' || m.cantidad, ' · ' order by x.orden) as detalle
    from public.partidos p
    cross join (values ('jugar', 'Jugar', 1), ('ganar', 'Ganar', 2), ('goles', 'Goles y asistencias', 3),
                       ('once', 'Once ideal', 4), ('mvp', 'MVP', 5)) x(clave, txt, orden)
    join public.monedas_mov m on m.ref = x.clave || ':' || p.id
    where p.votacion_hasta < now() and p.votacion_hasta > now() - interval '3 days'
    group by m.jugador_id, p.id, p.fecha
  loop
    perform public.avisar(r.jugador_id, 'ganancia', '🪙 +' || public._gummis(r.total) || ' por el partido',
      'Partido del ' || to_char(r.fecha at time zone 'Europe/Madrid', 'DD/MM') || ': ' || r.detalle || '.',
      'apuestas', null, 'ganado:' || r.partido_id);
  end loop;

  -- 3) Jornada de quiniela terminada
  for r in
    with jor as (
      select l.temporada, l.jornada, count(*) filter (where l.estado = 'FINISHED' and not l.pleno15) as total
      from public.liga_partidos l
      group by l.temporada, l.jornada
      having bool_and(l.estado in ('FINISHED', 'CANCELLED')) and max(l.fecha) > now() - interval '3 days'
    ), jug as (
      select q.jugador_id, l.temporada, l.jornada from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
      union
      select q.jugador_id, l.temporada, l.jornada from public.quiniela15 q join public.liga_partidos l on l.id = q.partido_id
    )
    select g.jugador_id, j.temporada, j.jornada, j.total,
           (select count(*) from public.quiniela q join public.liga_partidos l on l.id = q.partido_id
             where q.jugador_id = g.jugador_id and l.temporada = j.temporada and l.jornada = j.jornada
               and not l.pleno15 and q.resultado = 'acierto') as aciertos,
           exists (select 1 from public.quiniela15 q join public.liga_partidos l on l.id = q.partido_id
             where q.jugador_id = g.jugador_id and l.temporada = j.temporada and l.jornada = j.jornada
               and q.resultado = 'acierto') as p15,
           coalesce((select sum(m.cantidad) from public.monedas_mov m
             where m.jugador_id = g.jugador_id
               and (m.ref in ('gordo:' || j.temporada || ':' || j.jornada, 'pleno:' || j.temporada || ':' || j.jornada)
                    or m.ref in (select k || ':' || l.id from public.liga_partidos l, unnest(array['quiniela', 'q15']) k
                                  where l.temporada = j.temporada and l.jornada = j.jornada))), 0)::int as ganado,
           exists (select 1 from public.monedas_mov m where m.jugador_id = g.jugador_id
                     and m.ref = 'gordo:' || j.temporada || ':' || j.jornada) as gordo
    from jor j join jug g on g.temporada = j.temporada and g.jornada = j.jornada
  loop
    v_tit := case
      when r.gordo and r.aciertos = r.total and r.p15 then '🤯 ¡PLENO! Has acertado la quiniela entera'
      when r.gordo then '🏆 ¡' || r.aciertos || ' aciertos en la quiniela!'
      else '🏟️ Quiniela: jornada ' || r.jornada || ' terminada' end;
    v_txt := 'Has acertado ' || r.aciertos || ' de ' || r.total || case when r.p15 then ' y el pleno al 15' else '' end
      || case when r.ganado > 0 then '. Te llevas ' || public._gummis(r.ganado) || ' en total.'
              else '. Esta vez no ha habido suerte.' end;
    perform public.avisar(r.jugador_id, 'ganancia', v_tit, v_txt, 'quiniela', null,
      'jornada:' || r.temporada || ':' || r.jornada);
  end loop;
end $$;

-- 25000 -> '25.000 Gummis'
create or replace function public._gummis(n integer)
returns text language sql immutable set search_path = '' as $$
  select replace(trim(to_char(n, 'FM999,999,999')), ',', '.') || case when n = 1 then ' Gummi' else ' Gummis' end
$$;

revoke all on function public.avisar_ganancias() from public, anon, authenticated;
revoke all on function public._gummis(integer) from public, anon, authenticated;

do $$ begin
  perform cron.schedule('gummi-ganancias', '5,15,25,35,45,55 * * * *', 'select public.avisar_ganancias()');
end $$;
