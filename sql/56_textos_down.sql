-- GUMMI APP · Script 56 (DESHACER): vuelven las frases de antes

do $script$
declare r record; f record; d text; n integer;
begin
  for r in select * from (values
    ('apostar', '''La apuesta mínima es de 10 Gummis''', '''La apuesta mínima es de 10 monedas'''),
    ('apostar', '''No tienes Gummis suficientes (tienes %)''', '''No tienes monedas suficientes (tienes %)'''),
    ('tienda_comprar', '''No tienes Gummis suficientes''', '''No tienes monedas suficientes'''),
    ('tienda_abrir_sobre', '''No tienes Gummis suficientes''', '''No tienes monedas suficientes'''),
    ('tienda_abrir_sobre_cartas', '''No tienes Gummis suficientes''', '''No tienes monedas suficientes'''),
    ('tienda_comprar', '''Tienes que iniciar sesión''', '''Tienes que entrar con tu cuenta'''),
    ('tienda_abrir_sobre', '''Tienes que iniciar sesión''', '''Tienes que entrar con tu cuenta'''),
    ('tienda_abrir_sobre_cartas', '''Tienes que iniciar sesión''', '''Tienes que entrar con tu cuenta'''),
    ('tienda_poner', '''Tienes que iniciar sesión''', '''Tienes que entrar con tu cuenta'''),
    ('guardar_suscripcion', '''Tienes que iniciar sesión''', '''Sin perfil'''),
    ('probar_push', '''Tienes que iniciar sesión''', '''Sin perfil'''),
    ('once_ideal', '''Tienes que iniciar sesión''', '''Hay que iniciar sesión'''),
    ('avisos_partido_nuevo', '''📅 Nuevo partido''', '''Nuevo partido'''),
    ('avisos_votacion_inicial', '''📋 Votación inicial abierta''', '''Votación inicial abierta'''),
    ('convocatoria_sube_reserva', '''⚽ ¡Entras al partido!''', '''¡Entras al partido! ⚽'''),
    ('mantenimiento_interno', '''⏰ Te queda poco para votar''', '''Te queda poco para votar'''),
    ('mantenimiento_interno', '''❓ ¿Vas al partido?''', '''¿Vas al partido?'''),
    ('mantenimiento_interno', 'case when v_plazas - v_van = 1 then ''⏳ ¡Queda 1 plaza!'' else ''⏳ ¡Quedan '' || (v_plazas - v_van) || '' plazas!'' end', '''⏳ ¡Quedan '' || (v_plazas - v_van) || '' plazas!''')
  ) t(funcion, antes, ahora) loop
    n := 0;
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.funcion loop
      d := pg_get_functiondef(f.oid);
      if position(r.antes in d) = 0 then continue; end if;
      execute replace(d, r.antes, r.ahora);
      n := n + 1;
    end loop;
    if n = 0 then raise warning 'No se ha encontrado % en la función %', r.antes, r.funcion; end if;
  end loop;
end $script$;
