-- =====================================================================
-- GUMMI APP · 24 · Juntar un externo con la cuenta nueva de ese jugador
-- (para cuando la cuenta nueva YA ha entrado y votado, y el botón
-- "Vincular con cuenta" de la app no deja hacerlo).
--
-- Qué hace:
--   - La ficha del externo pasa a ser la de la cuenta (entra con su usuario).
--   - Todo lo que hizo con la cuenta nueva (votos, convocatorias, partidos,
--     MVPs, comentarios, avisos, logros) se pasa a esa ficha.
--   - Se queda con el nombre, la foto y la posición que eligió al entrar.
--   - Si votó al propio externo (o sea, a sí mismo), esos votos se borran.
--   - Si el mismo voto existe en las dos fichas, se queda uno.
--   - La ficha vacía de la cuenta nueva se borra.
-- No crea ni cambia tablas, columnas ni políticas. Es una operación de
-- datos: no tiene vuelta atrás automática.
--
-- Uso: cambia los dos nombres de abajo y pulsa Run.
-- =====================================================================
do $$
declare
  v_externo text := 'NOMBRE_DEL_EXTERNO';   -- tal como sale en la Plantilla
  v_usuario text := 'usuario';              -- su usuario de login (sin @gummi.app)

  e   uuid;   -- ficha del externo
  n   uuid;   -- ficha de la cuenta nueva
  u   uuid;   -- id de la cuenta
  c   int;
begin
  perform set_config('app.sin_avisos', '1', true);

  select count(*) into c from public.perfiles
   where es_externo and (apodo = v_externo or nombre = v_externo);
  if c = 0 then raise exception 'No hay ningún externo llamado "%"', v_externo; end if;
  if c > 1 then raise exception 'Hay % externos llamados "%": cambia el nombre de uno', c, v_externo; end if;
  select id into e from public.perfiles where es_externo and (apodo = v_externo or nombre = v_externo);

  select id into u from auth.users where email = lower(v_usuario) || '@gummi.app';
  if u is null then raise exception 'No existe la cuenta "%"', v_usuario; end if;
  select id into n from public.perfiles where user_id = u;
  if n is null then raise exception 'La cuenta "%" no tiene ficha', v_usuario; end if;
  if n = e then raise exception 'Ya están juntos'; end if;

  -- 1) La ficha del externo pasa a ser la de la cuenta, con los datos que eligió al entrar
  update public.perfiles set user_id = null where id = n;
  update public.perfiles x set
    user_id    = u,
    es_externo = false,
    activo     = true,
    nombre     = coalesce(nv.nombre, x.nombre),
    apodo      = coalesce(nv.apodo, x.apodo),
    posicion   = coalesce(nv.posicion, x.posicion),
    posiciones_secundarias = coalesce(nv.posiciones_secundarias, x.posiciones_secundarias),
    foto_url   = coalesce(nv.foto_url, x.foto_url),
    dorsal     = coalesce(nv.dorsal, x.dorsal),
    pierna     = coalesce(nv.pierna, x.pierna),
    rol        = nv.rol,
    bienvenida = coalesce(nv.bienvenida, x.bienvenida)
  from public.perfiles nv
  where x.id = e and nv.id = n;

  -- 2) Votos: fuera los votos a sí mismo y los repetidos; el resto se pasan
  delete from public.votos where (votante_id = n and votado_id = e) or (votante_id = e and votado_id = n);
  delete from public.votos v using public.votos w
   where v.votante_id = n and w.votante_id = e and w.votado_id = v.votado_id
     and w.partido_id is not distinct from v.partido_id;
  delete from public.votos v using public.votos w
   where v.votado_id = n and w.votado_id = e and w.votante_id = v.votante_id
     and w.partido_id is not distinct from v.partido_id;
  update public.votos set votante_id = e where votante_id = n;
  update public.votos set votado_id  = e where votado_id  = n;

  -- 3) MVP
  delete from public.votos_mvp where (votante_id = n and votado_id = e) or (votante_id = e and votado_id = n);
  delete from public.votos_mvp v using public.votos_mvp w
   where v.votante_id = n and w.votante_id = e and w.partido_id = v.partido_id;
  update public.votos_mvp set votante_id = e where votante_id = n;
  update public.votos_mvp set votado_id  = e where votado_id  = n;

  -- 4) Partidos y convocatorias (si está en los dos, se queda lo del externo)
  delete from public.participaciones p using public.participaciones q
   where p.jugador_id = n and q.jugador_id = e and q.partido_id = p.partido_id;
  update public.participaciones set jugador_id = e where jugador_id = n;
  delete from public.convocatorias p using public.convocatorias q
   where p.jugador_id = n and q.jugador_id = e and q.partido_id = p.partido_id;
  update public.convocatorias set jugador_id = e where jugador_id = n;
  update public.eventos set jugador_id = e where jugador_id = n;

  -- 5) Logros, nota del admin, avisos, comentarios, móviles con avisos, partidos creados
  delete from public.logros_jugador l using public.logros_jugador m
   where l.jugador_id = n and m.jugador_id = e and m.logro_id = l.logro_id and m.ref is not distinct from l.ref;
  update public.logros_jugador set jugador_id = e where jugador_id = n;
  delete from public.notas_manuales where jugador_id = n and exists (select 1 from public.notas_manuales where jugador_id = e);
  update public.notas_manuales set jugador_id = e where jugador_id = n;
  update public.notificaciones set usuario_id = e where usuario_id = n;
  update public.comentarios set autor_id = e where autor_id = n;
  update public.suscripciones_push set usuario_id = e where usuario_id = n;
  update public.partidos set creado_por = e where creado_por = n;

  -- 6) Fuera la ficha vacía
  delete from public.perfiles where id = n;

  raise notice 'Hecho: "%" ahora entra con el usuario "%" y conserva todo su histórico', v_externo, v_usuario;
end $$;
