-- Deshace el script 61: quita el movimiento de ajuste y el admin vuelve a tener los Gummis de antes.
delete from public.monedas_mov where ref = 'ajuste20' and motivo = 'ajuste';
