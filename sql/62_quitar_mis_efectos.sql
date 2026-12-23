-- GUMMI APP · Script 62: quita al admin los efectos y colores de aura que consiguió probando la tienda
-- Qué hace, SOLO con el admin:
--   1) guarda una copia de lo que va a quitar (en copia_v1, que la app no ve)
--   2) le quita los efectos y colores comprados o salidos en sobres, y el que lleve puesto
--   3) cambia la etiqueta de esas compras antiguas: si no, al volver a comprar un efecto le saldría gratis
-- No toca a nadie más, ni sus Gummis (eso es el 61), ni sus cartas.
-- Solo se puede ejecutar una vez: si se repite da error y no quita nada, para no borrar compras de verdad.
-- Para deshacerlo: 62_quitar_mis_efectos_down.sql

begin;

create schema if not exists copia_v1;
create table copia_v1.quitado_efectos as
  select i.* from public.inventario i join public.perfiles p on p.id = i.jugador_id where p.rol = 'admin';
create table copia_v1.quitado_puesto as
  select e.* from public.efecto_puesto e join public.perfiles p on p.id = e.jugador_id where p.rol = 'admin';
alter table copia_v1.quitado_efectos enable row level security;
alter table copia_v1.quitado_puesto enable row level security;
revoke all on copia_v1.quitado_efectos, copia_v1.quitado_puesto from public, anon, authenticated;

delete from public.efecto_puesto e using copia_v1.quitado_puesto q where e.jugador_id = q.jugador_id;
delete from public.inventario i using copia_v1.quitado_efectos q where i.jugador_id = q.jugador_id and i.item = q.item;

update public.monedas_mov m set ref = 'prueba62:' || m.ref
  from public.perfiles p
 where p.id = m.jugador_id and p.rol = 'admin' and m.ref like 'tienda:%';

commit;

-- Comprobación: quitados = los que tenías; le_quedan = 0
select (select count(*) from copia_v1.quitado_efectos) as quitados,
       (select count(*) from public.inventario i join public.perfiles p on p.id = i.jugador_id where p.rol = 'admin') as le_quedan;
