-- Deshace el script 67: quita el juego de penaltis. OJO: se pierden los duelos y la clasificación.
-- Los Gummis ya ganados o perdidos se quedan como están; los apartados en retos sin responder se devuelven.
begin;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'gummi-penaltis') then perform cron.unschedule('gummi-penaltis'); end if;
end $$;
select count(public._dar_monedas(retador, importe, 'penaltis', 'penalti-dev:' || id)) as retos_devueltos
  from public.penaltis where estado = 'pendiente' and importe > 0;
-- para que, si se vuelve a instalar y los números empiezan de nuevo, los pagos no choquen con los de ahora
update public.monedas_mov set ref = 'viejo' || to_char(now(), 'YYYYMMDDHH24MISS') || ':' || ref where motivo = 'penaltis' and ref like 'penalti%';
delete from public.notificaciones where destino = 'penaltis';
drop function if exists public.penalti_retar(uuid, integer, text, text), public.penalti_responder(bigint, text, text), public.penalti_rechazar(bigint),
  public.penaltis_mios(), public.penalti_visto(bigint), public.penaltis_ranking(), public.penaltis_quedan(), public.penaltis_caducar(), public._penaltis_hoy(uuid),
  public._penalti_json(public.penaltis, uuid), public._penalti_goles(text, text), public._penalti_nombre(uuid);
drop table if exists public.penaltis;
commit;
