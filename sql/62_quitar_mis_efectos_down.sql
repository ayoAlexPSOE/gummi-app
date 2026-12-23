-- Deshace el script 62: devuelve al admin los efectos y colores que tenía, y el que llevaba puesto.
begin;
insert into public.inventario select * from copia_v1.quitado_efectos on conflict do nothing;
insert into public.efecto_puesto select * from copia_v1.quitado_puesto on conflict do nothing;
update public.monedas_mov m set ref = substr(m.ref, 10)
 where m.ref like 'prueba62:%'
   and not exists (select 1 from public.monedas_mov o where o.jugador_id = m.jugador_id and o.ref = substr(m.ref, 10));
drop table copia_v1.quitado_efectos, copia_v1.quitado_puesto;
commit;
