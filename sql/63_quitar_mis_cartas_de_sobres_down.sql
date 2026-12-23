-- Deshace el script 63: devuelve al admin las cartas de sobres que tenía, y la que llevaba puesta.
begin;
insert into public.cartas_jugador (jugador_id, carta_id, conseguida_at, abierta)
  select jugador_id, carta_id, conseguida_at, abierta from copia_v1.quitado_cartas on conflict do nothing;
update public.perfiles p set carta = q.carta_id from copia_v1.quitado_cartas q where p.id = q.jugador_id and q.puesta;
drop table copia_v1.quitado_cartas;
commit;
