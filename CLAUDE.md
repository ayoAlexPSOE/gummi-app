# Gummi · app de la peña de fútbol 7

Contexto y normas del proyecto. Léelo entero antes de tocar nada.

## Quién y cómo
- El dueño es Alex, admin de la peña. **No programa**: el código, los commits y los push los haces tú. Él ejecuta los SQL en Supabase y decide.
- Háblale en español, corto y directo. Los textos de la app, los comentarios y los commits, también en español.
- Trabaja por rondas: enséñale el resultado y afínalo con lo que diga.

## Normas (no se saltan)
1. **Nada va a producción (`main`) sin un sí explícito de Alex para esa subida.** Ni arreglos pequeños. Todo va antes a `apuestas`.
2. Norma original sobre la base de datos, literal: "NO borres ni renombres tablas, columnas ni políticas RLS. Si hace falta algún cambio en Supabase, que sea solo aditivo, en un script SQL aparte, con su script de reversión (down) al lado. Antes de ejecutarlo, dime exactamente qué hace."
3. **La base de datos es la misma para producción y para pruebas.** Cualquier SQL que ejecute afecta a toda la peña al momento.
4. **El repositorio es público.** Nunca pidas ni escribas contraseñas o claves en el chat ni en el repositorio. Van en los secretos de Supabase (Edge Functions) o de GitHub.
5. Un commit por cambio lógico. Móvil primero, y sin romper lo que ya funciona.
6. Los Gummis son una moneda de juego: nunca dinero real. No hace falta poner avisos sobre eso, Alex pidió quitarlos.
7. No digas que algo está probado si no lo has probado.

## Dónde está cada cosa
- La app está en `gummi-app/gummi-app/` (React 18 + Vite + TypeScript + supabase-js). Es una PWA en GitHub Pages.
- `sql/`: scripts numerados, cada uno con su `_down`. `00_comprobar.sql` dice qué está instalado; añádele cada script nuevo. `99_puesta_a_cero.sql` borra datos: no lo propongas.
- `supabase/functions/`: `enviar-push` (avisos) y `liga-sync` (partidos de Primera y Segunda). Alex las pega a mano en Supabase.
- `.github/workflows/`: `deploy.yml` (publica todo), `apuestas.yml`, `beta.yml`, `copia.yml` (copia semanal).

| Rama | Se publica en | Quién entra |
|---|---|---|
| `main` | https://ayoalexpsoe.github.io/gummi-app/ | toda la peña |
| `apuestas` | …/gummi-app/apuestas/ | solo el admin |
| `beta` | …/gummi-app/beta/ | solo el admin |

Compilar: `cd gummi-app/gummi-app && npm install && npx tsc --noEmit && npm run build`. Necesita `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (en GitHub son secretos). `npm run build` no comprueba tipos: pasa siempre `tsc` antes.

La versión sale de `package.json`: arreglo pequeño, sube el último número; algo nuevo, el de en medio.

## ESTADO (2 ene 2027, 18:40)
Si esto no cuadra con `git log origin/main` y `package.json`, manda el repositorio. **Actualiza este apartado cada vez que cambie algo.**

- Producción: **v2.3.1**, subida el 1 de enero de 2027 a petición de Alex: con los equipos hechos, si el admin quita o mete a alguien en la convocatoria, quien entra ocupa el hueco de quien sale (`cambiarEnEquipos` en `equipos.ts`). Si no cuadran, el admin ve un aviso con el botón «Ponerlos al día». No lleva SQL.
- Antes, la v2.3.0, subida el 30 de diciembre de 2026 a petición de Alex: lo elegido en el draft es secreto hasta que están los equipos, los equipos salen por orden alfabético y cada ronda del draft elige uno de cada equipo (2 seguidas como mucho).
- **Faltan por ejecutar el 70** (`70_draft_secreto.sql`) **y el 71** (`71_draft_turnos.sql`).
- Antes, la v2.2.0, subida el 30 de diciembre de 2026 a petición de Alex: el admin puede elegir a los capitanes del draft, y los capitanes ven las medias de todos, también las de los externos, mientras dura. (La 2.1.1, del mismo día, arregló los nombres de los externos en vertical.)
- **Falta por ejecutar el 69** (`69_draft_medias.sql`): sin él, los capitanes siguen viendo «–» en los externos.
- Historial: (La 2.0.0 salió el 24; la 2.0.1 y la 2.1.0, el 27.) La 2.1.0 trae: calidad 1-10 de los externos, al añadirlos y en la convocatoria (se guarda en `notas_manuales`), desplegable con los externos de otras veces y su media privada en el draft. La 2.0.1 trae: texto de ayuda de la leyenda (naranja del club), carta de los entrenadores en su perfil (bronce, con ENT), nombres largos enteros en el perfil, externos sin carta (plantilla y ranking) y sin poder ser capitanes.
- `apuestas` lleva además, sin subir a producción: el juego de penaltis (Juegos › Penaltis; `Penaltis.tsx`, `PenaltisEscena.tsx`, `PenaltisMuneco.tsx`). También la ruleta (Juegos › Ruleta; `Ruleta.tsx`, `RuletaRueda.tsx`, `reglasRuleta.ts`).
- **v2.4.0, también solo en `apuestas`** (2 ene 2027, sin SQL):
  - Resumen del partido para WhatsApp: botón en Inicio y en el partido jugado (`ResumenPartido.tsx` reúne los datos y `resumen.ts` dibuja el cartel). MVP y once solo salen con la votación cerrada.
  - Rachas (`rachas.ts`, `EnRacha.tsx`): se calculan en el móvil. Desde 3 victorias o 3 partidos marcando, y desde 5 sin perder o viniendo. Salen en Inicio, en la ficha y en la esquina de la carta (ahí, todas menos la de venir). Sin externos.
- **Falta por ejecutar el 68** (`68_ruleta.sql`), antes de subir la ruleta a producción. En `apuestas` no hace falta.
- Alex está pensando qué meter en la 3.0. Idea sin decidir: una ruleta común cada noche, con un solo número para toda la peña.
- Scripts ejecutados por Alex, según él: todos, hasta el 67 incluido. Antes de subir los penaltis, confirma que el 67 es la última versión: `select to_regprocedure('public.penaltis_quedan()') is not null;` tiene que dar `true`.

Volver a la 1 si hiciera falta (solo con su sí): un commit nuevo en `main` con el contenido de `backup/v1.5.21`, sin forzar. Los datos no se tocan: la 1 funciona con la misma base de datos.

### Pendiente
- `copia.yml` falla cada lunes: la contraseña dentro del secreto `SUPABASE_DB_URL` no es correcta. Lo tiene que cambiar Alex en GitHub.
- Decidir un diseño del sobre de cartas sin Navidad para después del 6 de enero.
- Sin probar en móviles reales: avisos push y subida de fotos en la 2.0.
- Si se corrige un partido ya cerrado y cobrado, los Gummis pagados no se recalculan.
- Ideas aparcadas: avatares GIF, estadísticas en la carta, elegir pareja, carta de Messi.

## Qué trae la 2.0
Menú: Inicio, Partidos, Peña (ranking y plantilla), Juegos (apuestas, quiniela, leyenda) y Tienda.

**Economía** (scripts 55 y 58): se empieza con 2.000 (1.000 + 1.000 de regalo). Jugar 150, ganar 50, gol 20, asistencia 10, once ideal 50, MVP 250. Leyenda del día: de 50 a 10 según intentos (8 como máximo).

**Quiniela** (51 y 53): 15 partidos, 4 de Segunda al azar. El pleno al 15 es el partido del Granada; si no juega, uno de Primera al azar. Acierto 15, pleno al 15 suelto 300. 12 aciertos 1.000, 13 → 1.500, 14 → 2.500, 14 y pleno → 25.000. Desde 12 se cobra ese total, sin sumar los aciertos sueltos.

**Tienda** (45 a 48): efectos y colores de aura, tienda diaria y sobres a 1.000. Rarezas: común 55 %, rara 28 %, épica 12 %, legendaria 4 %, gummi 1 %. Los repetidos devuelven Gummis.

**Equipos**: automático, a mano o draft de capitanes (44 y 59; cada turno desde su móvil; 24 h antes del partido se completa solo si no han acabado).

**Estilos**: Actual, Estadio y Calle (`src/tema.ts`, `src/temas.css`). Cada uno elige el suyo en el perfil y se guarda en su móvil. Por defecto, Actual.

### Decisiones de Alex que no hay que deshacer
- La media de los externos solo la ve el admin y, mientras dura un draft, sus dos capitanes (`draft_medias()`, script 69). Cuenta para igualar equipos, turnos del draft y cuotas (por dentro, con `medias_internas()`).
- Los externos (sin cuenta) no salen como carta ni pueden ser capitanes. Al vincularlos a una cuenta dejan de ser externos y ya cuentan como los demás.
- La carta `coleccionista` se queda con el nombre y el texto que tiene (se le propuso cambiarlos y dijo que no).
- Las cartas de la tienda cuentan para la carta de coleccionista (45 cartas).
- Los textos de Novedades y los premios están como él los pidió.
- La primera hoja de Novedades es la felicitación de Navidad (`ArbolNavidad.tsx`). Sale sola del 1 de diciembre al 6 de enero.

**Penaltis** (67, sin lanzar): duelo entre dos con cuenta; cada uno elige 5 tiros y 5 paradas (I/C/D, según se ve en pantalla). Gol si no coinciden; si empatan tras los 5, no gana nadie y se devuelve. De 0 a 200 Gummis cada uno, apartados al retar; máximo 5 tandas al día por persona; caduca a las 48 h. La tabla `penaltis` no se puede leer desde la app: lo elegido solo sale por las funciones cuando ya se ha jugado. Las animaciones van con `element.animate()`, así que se ven en los tres estilos.

**Ruleta** (68, sin lanzar): europea, del 0 al 36. Pleno 35 a 1, caballo 17, calle 11, cuadro 8, seisena 5, docena y columna 2, sencillas 1. Máximo 200 Gummis por tirada (50 por número cubierto en las apuestas pequeñas) y 10 tiradas al día; los límites los propuso Claude y Alex aún no los ha confirmado. El número lo saca el servidor. Las reglas están repetidas en `reglasRuleta.ts` y en `_ruleta_numeros()`: si cambian, en los dos sitios.

**Gummis en las ramas de prueba:** en `apuestas` y `beta` el saldo es aparte (10.000, guardado en el móvil). `pruebas.ts` atrapa las llamadas que gastan o ganan Gummis y no llegan a Supabase. **Todo juego o compra nueva hay que atraparlo también ahí.** Lo demás (votos, partidos, convocatorias…) sí es real en las ramas de prueba.

## Trampas conocidas
- **Supabase devuelve 1.000 filas como máximo**, aunque pongas `.limit(5000)`. Usa `traerTodo()` de `util.ts`.
- **Las tablas nuevas no reciben permisos solas** en este proyecto: pon los `grant` a `authenticated` y `service_role`, y activa RLS.
- Funciones SQL: `security definer` con `set search_path = ''` y nombres completos (`public.x`).
- **`monedas_mov` es único por (jugador_id, ref)** y los pagos repetidos se ignoran. Si borras algo del `inventario`, cambia también el `ref` de su compra o al recomprarlo saldrá gratis.
- **Imágenes de cartas** (`public/cartas/*.webp`): 510×714, con el marco de 420×588 en el centro y margen para los adornos. Se pintan en `.carta.con-fondo::before`. Si las cambias, sube el `?v=` en `Carta.tsx` y `FuegoVivo.tsx`.
- **Estadio y Calle quitan las animaciones** salvo una lista de excepciones al principio de cada estilo en `temas.css`. Un efecto nuevo tiene que entrar en ella o no se verá.
- Los efectos sobresalen de la carta: `#root` lleva `overflow-x: clip` para que no ensanchen la página. No lo cambies a `hidden`, rompe la cabecera fija.
- Una pantalla con algo a medias debe usar `useAMedias()` (`movil.tsx`), o al volver de otra app se recarga y se pierde.
- Ventanas y capas: `useAtras()` para que el botón atrás las cierre.
- Números: `miles()` y `decimales()` de `util.ts` (1.000 y 0,78).
- La camiseta negra va con el dibujo en `::before`; un filtro en el mismo elemento que la máscara no se ve.

## Antes de dar algo por bueno
Míralo a 390 y 320 px y en PC, en los tres estilos, con nombres largos, como jugador y como admin. Las pruebas automáticas (navegador y base de datos de mentira) se hicieron en el chat en la nube y **no están en este repositorio**.

## Dos chats a la vez
Alex puede trabajar desde Claude Code en el PC y desde un chat en el móvil. No se ven entre sí: lo que comparten es GitHub. Haz `git pull` al empezar, y al terminar sube los cambios y actualiza el apartado ESTADO.
