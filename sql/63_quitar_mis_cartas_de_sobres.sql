-- GUMMI APP · Script 63 (OPCIONAL): quita al admin las cartas que le salieron en sobres probando la tienda
-- Qué hace, SOLO con el admin: guarda copia de esas cartas y se las quita. Si lleva puesta una, vuelve a la de su media.
-- Las cartas ganadas jugando (media, logros, desafíos) NO se tocan. Tampoco los Gummis ni a nadie más.
-- Solo se puede ejecutar una vez: si se repite da error y no quita nada.
-- Para deshacerlo: 63_quitar_mis_cartas_de_sobres_down.sql

begin;

create schema if not exists copia_v1;
create table copia_v1.quitado_cartas as
  select c.*, (p.carta = c.carta_id) as puesta
    from public.cartas_jugador c
    join public.perfiles p on p.id = c.jugador_id
   where p.rol = 'admin'
     and exists (select 1 from public.tienda_sobres s
                  where s.jugador_id = c.jugador_id and s.item = 'carta:' || c.carta_id and not s.repetido);
alter table copia_v1.quitado_cartas enable row level security;
revoke all on copia_v1.quitado_cartas from public, anon, authenticated;

update public.perfiles p set carta = null from copia_v1.quitado_cartas q where p.id = q.jugador_id and p.carta = q.carta_id;
delete from public.cartas_jugador c using copia_v1.quitado_cartas q where c.jugador_id = q.jugador_id and c.carta_id = q.carta_id;

commit;

-- Las que se han quitado (si no sale ninguna, es que no te había tocado ninguna)
select carta_id as carta_quitada from copia_v1.quitado_cartas order by 1;
