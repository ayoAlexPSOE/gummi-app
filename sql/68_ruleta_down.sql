-- Deshace el script 68: quita la ruleta. OJO: se pierde el historial de tiradas.
-- Los Gummis ya ganados o perdidos se quedan como están.
begin;
-- para que, si se vuelve a instalar y los números empiezan de nuevo, los pagos no choquen con los de ahora
update public.monedas_mov set ref = 'viejo' || to_char(now(), 'YYYYMMDDHH24MISS') || ':' || ref where motivo = 'ruleta' and ref like 'ruleta%';
drop function if exists public.ruleta_girar(jsonb), public.ruleta_estado(), public.ruleta_ranking(), public._ruleta_quedan(uuid), public._ruleta_numeros(text);
drop table if exists public.ruleta_tiradas;
commit;
