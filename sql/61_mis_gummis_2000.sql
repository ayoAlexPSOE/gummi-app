-- GUMMI APP · Script 61: deja los Gummis del admin en 2.000, como el resto (los suyos venían de las pruebas)
-- Qué hace: apunta UN movimiento de ajuste al admin con la diferencia hasta 2.000. No borra ningún movimiento.
-- No toca a nadie más, ni las cartas y efectos que ya tenga, ni sus apuestas.
-- Se puede ejecutar varias veces: solo cuenta la primera.
-- Para deshacerlo: 61_mis_gummis_2000_down.sql

insert into public.monedas_mov (jugador_id, cantidad, motivo, ref)
select x.id, 2000 - x.saldo, 'ajuste', 'ajuste20'
from (select p.id, public._saldo(p.id) as saldo from public.perfiles p where p.rol = 'admin') x
where x.saldo <> 2000
on conflict (jugador_id, ref) do nothing;

-- Comprobación: tiene que salir 2000
select coalesce(p.apodo, p.nombre) as jugador, sum(m.cantidad) as gummis
from public.perfiles p join public.monedas_mov m on m.jugador_id = p.id
where p.rol = 'admin' group by 1;
