-- Quita la copia de seguridad de antes de la 2.0. No toca los datos de la app.
-- Ejecútalo solo cuando estés seguro de que ya no la necesitas: no se puede recuperar.
drop schema if exists copia_v1 cascade;
