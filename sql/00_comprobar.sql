-- =====================================================================
-- GUMMI APP · Comprobación: ¿están todos los scripts bien ejecutados?
-- Solo LEE, no cambia nada. Pegar entero en SQL Editor > Run.
-- Sale una fila por cada script. Si alguno dice "FALTA", vuelve a
-- ejecutar ese script (todos se pueden repetir sin perder datos).
-- =====================================================================
with c(script, que, ok) as (values
  ('01_nucleo',          'tablas base',                 to_regclass('public.perfiles') is not null and to_regclass('public.partidos') is not null and to_regprocedure('public.es_admin()') is not null),
  ('02_votos_y_notas',   'votos y medias',              to_regclass('public.votos') is not null and to_regprocedure('public.mvp_resultado(bigint)') is not null),
  ('03_admin_ve_votos',  'ajuste ver votos',            exists (select 1 from information_schema.columns where table_schema='public' and table_name='configuracion' and column_name='admin_ve_votos')),
  ('05_temporadas',      'ranking por temporada',       to_regprocedure('public.ranking_jugadores(bigint)') is not null and to_regprocedure('public.nueva_temporada(text)') is not null),
  ('06_logros',          'logros',                      to_regclass('public.logros_jugador') is not null and to_regprocedure('public.recalcular_logros()') is not null),
  ('08_avisos',          'avisos en la app',            to_regclass('public.notificaciones') is not null and to_regprocedure('public.avisar(uuid,text,text,text,text,bigint,text)') is not null),
  ('09_vincular_externos','vincular externos',          to_regprocedure('public.cuentas_disponibles()') is not null),
  ('11_perfil',          'foto, dorsal, pierna',        exists (select 1 from information_schema.columns where table_schema='public' and table_name='perfiles' and column_name='pierna')),
  ('12_once_ideal',      'once ideal',                  to_regprocedure('public.once_ideal(bigint)') is not null),
  ('13_horario',         'hora de fin',                 exists (select 1 from information_schema.columns where table_schema='public' and table_name='partidos' and column_name='fecha_fin')),
  ('14_banda_colores',   'extremo y colores',           exists (select 1 from information_schema.columns where table_schema='public' and table_name='partidos' and column_name='color_a') and exists (select 1 from pg_enum e join pg_type t on t.oid=e.enumtypid where t.typname='posicion' and e.enumlabel='banda')),
  ('15_avisos_push',     'push configurado',            (case when to_regclass('public.push_config') is not null then (xpath('/row/n/text()', query_to_xml('select count(*) as n from (select 1 from public.push_config) x', false, true, '')))[1]::text::int > 0 else false end)),
  ('16_reservas',        'reservas',                    exists (select 1 from pg_trigger where tgname='convocatorias_sube_reserva')),
  ('17_logros',          'logros nuevos',               (case when to_regclass('public.logros') is not null then (xpath('/row/n/text()', query_to_xml('select count(*) as n from (select 1 from public.logros where id=''todoterreno'') x', false, true, '')))[1]::text::int > 0 else false end)),
  ('18_comentarios',     'comentarios',                 to_regclass('public.comentarios') is not null),
  ('19_avisos',          'tarea automática (cron)',     exists (select 1 from pg_extension where extname='pg_cron')),
  ('20_seguridad',       'permisos',                    not has_function_privilege('anon', to_regprocedure('public.mantenimiento_interno(boolean)'), 'execute')),
  ('21_textos_avisos',   'textos de avisos',            (select prosrc from pg_proc where oid = to_regprocedure('public.avisos_partido_estado()')) like '%Lleva camiseta%'),
  ('22_votar_externos',  'votar a externos',            (select prosrc from pg_proc where oid = to_regprocedure('public.voto_valido(uuid,uuid,bigint)')) like '%también externos%'),
  ('23_nota_admin',      'nota del admin 50%',          (select prosrc from pg_proc where oid = to_regprocedure('public.notas_jugadores()')) like '%mixta%'),
  ('25_votacion_24h',    'votación de 24 h',            (select prosrc from pg_proc where oid = to_regprocedure('public.fijar_votacion_hasta()')) like '%24 hours%'),
  ('26_porteros',        'paradas y logros de portero', exists (select 1 from information_schema.columns where table_schema='public' and table_name='participaciones' and column_name='paradas')),
  ('27_entrenador',      'rol de entrenador',           to_regclass('public.entrenadores_partido') is not null and to_regprocedure('public.marcar_entrenador(uuid,boolean)') is not null),
  ('28_foto_partido',    'foto del partido',            exists (select 1 from information_schema.columns where table_schema='public' and table_name='partidos' and column_name='foto_url')),
  ('29_cartas',          'cartas en Supabase',          to_regclass('public.cartas_jugador') is not null and to_regprocedure('public.recalcular_cartas()') is not null),
  ('30_lanzar_cartas',   'medias públicas',             to_regprocedure('public.medias_publicas()') is not null),
  ('31_cartas_bajas',    'cartas de medias bajas',      (select prosrc from pg_proc where oid = to_regprocedure('public.recalcular_cartas()')) like '%cuero%'),
  ('35_apuestas',         'monedas y apuestas',          to_regprocedure('public.apostar(bigint,integer,jsonb)') is not null),
  ('36_quiniela_liga',    'quiniela de La Liga',         to_regprocedure('public.pronosticar(bigint,text)') is not null),
  ('37_quiniela_cierre',  'quiniela se cierra por jornada', (select prosrc from pg_proc where oid = to_regprocedure('public.pronosticar(bigint,text)')) like '%primer partido%'),
  ('38_leyenda',          'adivina la leyenda',          to_regprocedure('public.leyenda_intentar(integer)') is not null),
  ('39_leyenda_pistas',   'pistas de la leyenda',        (select prosrc from pg_proc where oid = to_regprocedure('public.leyenda_hoy()')) like '%v_pistas%'),
  ('40_quiniela_adelantados', 'cierre con adelantados',   (select prosrc from pg_proc where oid = to_regprocedure('public.pronosticar(bigint,text)')) like '%percentile_disc%'),
  ('41_liga_horarios',    'quiniela cada 15 min en partidos', to_regprocedure('public.liga_sync_programada()') is not null),
  ('42_quiniela_por_partido', 'por partido y pleno al 15', to_regprocedure('public.pronosticar15(bigint,text,text)') is not null),
  ('43_pleno15_azar',     'pleno al 15 al azar',         (select prosrc from pg_proc where oid = to_regprocedure('public.resolver_quiniela()')) like '%gummi-pleno15%'),
  ('45_tienda',           'tienda de efectos',           to_regprocedure('public.tienda_abrir_sobre(text)') is not null),
  ('46_tienda_rotacion',  'tienda del día por turnos',   to_regprocedure('public.tienda_diaria()') is not null and pg_get_functiondef('public.tienda_diaria()'::regprocedure) like '%2026-01-01%'),
  ('47_sobre_cartas',     'sobre de cartas en la tienda', to_regprocedure('public.tienda_abrir_sobre_cartas()') is not null),
  ('32_coleccionista_25', 'coleccionista a 25',          (select prosrc from pg_proc where oid = to_regprocedure('public.recalcular_cartas()')) ~ 'x\.n >= (25|45)'),
  ('33_medias_tramos',    'medias por tramos',           (select prosrc from pg_proc where oid = to_regprocedure('public.notas_jugadores()')) like '%constancia%'),
  ('48_cartas_sin_sobre', 'cartas sin sobre, coleccionista 45', (select prosrc from pg_proc where oid = to_regprocedure('public.recalcular_cartas()')) like '%x.n >= 45%'),
  ('49_cartas_fiel_once', 'cartas Fiel y Once ideal',   to_regprocedure('public.veces_once_ideal(uuid)') is not null),
  ('50_goles_propia',     'goles en propia',            to_regclass('public.goles_propia') is not null),
  ('51_quiniela15',       'quiniela de 15 con 2ª y Granada', to_regclass('public.liga_segunda') is not null),
  ('52_permisos_liga_segunda', 'liga-sync puede escribir en 2ª', to_regclass('public.liga_segunda') is not null and has_table_privilege('service_role', 'public.liga_segunda', 'INSERT')),
  ('53_premios_quiniela', 'premios gordos de la quiniela', coalesce(pg_get_functiondef('public.resolver_quiniela()'::regprocedure) like '%25000%', false)),
  ('54_cartas_once_10_35', 'cartas once ideal 10 y 35', public.nombre_carta('onceideal35') = 'Leyenda del once'),
  ('55_economia',         'nueva economía de Gummis',    coalesce(pg_get_functiondef('public.resolver_apuestas()'::regprocedure) like '%''once:''%', false))
)
select script, que, case when coalesce(ok, false) then '✅ bien' else '❌ FALTA' end as estado
from c order by script;
