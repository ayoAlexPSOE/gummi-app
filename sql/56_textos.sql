-- =====================================================================
-- GUMMI APP · Script 56: repaso de textos y avisos del servidor
-- Qué hace: cambia SOLO frases dentro de las funciones que ya existen (el resto de cada función no se toca):
--   * "monedas" pasa a "Gummis" en los errores de apuestas y tienda.
--   * "Tienes que iniciar sesión" siempre se dice igual.
--   * Avisos: todos los títulos empiezan con su icono, y "¡Quedan 1 plazas!" pasa a "¡Queda 1 plaza!".
-- No toca tablas, datos ni permisos. Se puede ejecutar más de una vez.
-- Para deshacerlo: 56_textos_down.sql
-- =====================================================================

do $script$
declare r record; f record; d text; n integer;
begin
  for r in select * from (values
    ('apostar', '''La apuesta mínima es de 10 monedas''', '''La apuesta mínima es de 10 Gummis'''),
    ('apostar', '''No tienes monedas suficientes (tienes %)''', '''No tienes Gummis suficientes (tienes %)'''),
    ('tienda_comprar', '''No tienes monedas suficientes''', '''No tienes Gummis suficientes'''),
    ('tienda_abrir_sobre', '''No tienes monedas suficientes''', '''No tienes Gummis suficientes'''),
    ('tienda_abrir_sobre_cartas', '''No tienes monedas suficientes''', '''No tienes Gummis suficientes'''),
    ('tienda_comprar', '''Tienes que entrar con tu cuenta''', '''Tienes que iniciar sesión'''),
    ('tienda_abrir_sobre', '''Tienes que entrar con tu cuenta''', '''Tienes que iniciar sesión'''),
    ('tienda_abrir_sobre_cartas', '''Tienes que entrar con tu cuenta''', '''Tienes que iniciar sesión'''),
    ('tienda_poner', '''Tienes que entrar con tu cuenta''', '''Tienes que iniciar sesión'''),
    ('guardar_suscripcion', '''Sin perfil''', '''Tienes que iniciar sesión'''),
    ('probar_push', '''Sin perfil''', '''Tienes que iniciar sesión'''),
    ('once_ideal', '''Hay que iniciar sesión''', '''Tienes que iniciar sesión'''),
    ('avisos_partido_nuevo', '''Nuevo partido''', '''📅 Nuevo partido'''),
    ('avisos_votacion_inicial', '''Votación inicial abierta''', '''📋 Votación inicial abierta'''),
    ('convocatoria_sube_reserva', '''¡Entras al partido! ⚽''', '''⚽ ¡Entras al partido!'''),
    ('mantenimiento_interno', '''Te queda poco para votar''', '''⏰ Te queda poco para votar'''),
    ('mantenimiento_interno', '''¿Vas al partido?''', '''❓ ¿Vas al partido?'''),
    ('mantenimiento_interno', '''⏳ ¡Quedan '' || (v_plazas - v_van) || '' plazas!''', 'case when v_plazas - v_van = 1 then ''⏳ ¡Queda 1 plaza!'' else ''⏳ ¡Quedan '' || (v_plazas - v_van) || '' plazas!'' end')
  ) t(funcion, antes, ahora) loop
    n := 0;
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.funcion loop
      d := pg_get_functiondef(f.oid);
      if position(r.ahora in d) > 0 then n := n + 1; continue; end if;   -- ya estaba cambiado
      if position(r.antes in d) = 0 then continue; end if;
      execute replace(d, r.antes, r.ahora);
      n := n + 1;
    end loop;
    if n = 0 then raise warning 'No se ha encontrado % en la función %', r.antes, r.funcion; end if;
  end loop;
end $script$;
