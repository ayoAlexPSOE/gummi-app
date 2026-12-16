// Efectos animados alrededor de una carta: fuego, aura y rayos.
// Envuelve a <Carta> sin tocarla. Las texturas están en public/efectos/.
// Ningún efecto aplica filtros a la carta (así sus bordes no se ven mal recortados):
// todo son capas por detrás o por delante.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import FuegoVivo from './FuegoVivo'
import { efectosPuestos } from './datos'
import { ENTORNO } from './version'
import { V_EFECTOS, FeJudia, FeCristiana, Navidad, Halloween, Matrix, Rico, Rey, Glitch, Holo, Hielo, Destellos, Electricidad, Arcoiris, Galaxia, Campeon, Focos, Diamante, Ojos, Alas, OroLiquido, Neon, LavaGotea } from './EfectosExtra'

export type Efecto = 'fuego' | 'aura' | 'rayos' | 'holo' | 'hielo' | 'estrellas' | 'electricidad' | 'arcoiris'
  | 'galaxia' | 'campeon' | 'focos' | 'diamante' | 'sombra' | 'judia' | 'cristiana'
  | 'navidad' | 'halloween' | 'matrix' | 'rico' | 'rey' | 'glitch'
  | 'lava' | 'toxico' | 'portal' | 'alas' | 'oroliquido' | 'neon'
export const EFECTOS: { id: Efecto; nombre: string }[] = [
  { id: 'fuego', nombre: '🔥 Fuego' },
  { id: 'aura', nombre: '🌈 Aura' },
  { id: 'rayos', nombre: '⚡ Rayos' },
  { id: 'holo', nombre: '✨ Holo' },
  { id: 'hielo', nombre: '❄️ Hielo' },
  { id: 'estrellas', nombre: '⭐ Estrellas' },
  { id: 'electricidad', nombre: '🔌 Chispas' },
  { id: 'arcoiris', nombre: '🌈 Arcoíris' },
  { id: 'galaxia', nombre: '💫 Galaxia' },
  { id: 'campeon', nombre: '🏆 Campeón' },
  { id: 'focos', nombre: '🔦 Focos' },
  { id: 'diamante', nombre: '💎 Diamante' },
  { id: 'sombra', nombre: '🌑 Sombra' },
  { id: 'judia', nombre: '✡️ Gudio' },
  { id: 'cristiana', nombre: '✝️ Gesuscristo' },
  { id: 'navidad', nombre: '🎄 Navidad' },
  { id: 'halloween', nombre: '🎃 Halloween' },
  { id: 'matrix', nombre: '💚 Matrix' },
  { id: 'rico', nombre: '💸 Rico' },
  { id: 'rey', nombre: '👑 Rey' },
  { id: 'glitch', nombre: '👾 Glitch' },
  { id: 'lava', nombre: '🌋 Lava (a revisar)' },
  { id: 'toxico', nombre: '☢️ Tóxico (a revisar)' },
  { id: 'portal', nombre: '🕳️ Agujero negro (a revisar)' },
  { id: 'alas', nombre: '🪽 Alas (a revisar)' },
  { id: 'oroliquido', nombre: '🥇 Oro líquido (a revisar)' },
  { id: 'neon', nombre: '💡 Neón (a revisar)' },
]
// Imágenes que necesita cada efecto nuevo (se precargan antes de empezar)
const FICH_EXTRA: Partial<Record<Efecto, string[]>> = {
  holo: ['mascara_carta'], hielo: ['hielo', 'hielo_niebla'], galaxia: ['galaxia', 'galaxia_borde'],
  electricidad: ['chispa1', 'chispa2', 'chispa3', 'chispa4', 'chispa5'],
  sombra: ['aura_humo', 'aura_nucleo', 'aura_chispas', 'mascara_carta', 'aura_mascara', 'brillo_carta'],
  campeon: ['brillo_carta'], diamante: ['brillo_carta', 'mascara_carta'], judia: ['brillo_carta'], cristiana: ['brillo_carta'],
  matrix: ['brillo_carta'], rico: ['brillo_carta'], rey: ['brillo_carta', 'mascara_carta'], glitch: ['mascara_carta'],
  alas: ['brillo_carta'], lava: ['brillo_carta'], oroliquido: ['brillo_carta'], neon: ['brillo_carta'],
}
export const COLORES_AURA = ['#3d8bff', '#b45cff', '#3ddcff', '#ff4fd8', '#ffc83d', '#4fd18b', '#ff4d4d']

const url = (f: string) => `${import.meta.env.BASE_URL}efectos/${f}.webp?v=${V_EFECTOS}`

// Se descargan y decodifican las imágenes antes de arrancar la animación:
// si no, la primera pasada se "disparaba" sin imagen y no se veía.
const cache: Record<string, Promise<void>> = {}
function precargar(fs: string[]) {
  const k = fs.join(',')
  if (!cache[k]) cache[k] = Promise.all(fs.map((f) => {
    const im = new Image(); im.src = url(f)
    return im.decode().catch(() => {})
  })).then(() => {})
  return cache[k]
}
function usePrecarga(fs: string[]) {
  const [listo, setListo] = useState(false)
  useEffect(() => { let vivo = true; precargar(fs).then(() => vivo && setListo(true)); return () => { vivo = false } }, [fs.join(',')])
  return listo
}
const capa = (f: string): CSSProperties => ({ WebkitMaskImage: `url(${url(f)})`, maskImage: `url(${url(f)})` })

/* ---------- Rayos ---------- */
// 7 descargas que se encienden por turnos, en orden salteado. PASO = segundos entre una y otra.
const RAYOS = [1, 5, 3, 6, 2, 7, 4]
const PASO = 0.8
const FICH_RAYOS = RAYOS.map((n) => 'rayo' + n)
function Rayos() {
  if (!usePrecarga(FICH_RAYOS)) return null
  // destello y rayos se montan en el mismo instante y comparten ritmo → siempre a la vez
  return <>
    <span className="efc-destello" style={{ animationDuration: `${PASO}s`, animationDelay: '0.15s' }} />
    {RAYOS.map((n, i) => (
      <img key={n} className="efc-rayo" src={url('rayo' + n)} alt="" aria-hidden="true" decoding="sync"
        style={{ animationDelay: `${i * PASO + 0.15}s`, animationDuration: `${RAYOS.length * PASO}s` }} />
    ))}
  </>
}

/* ---------- Fuego ---------- */
// Versiones para probar (en la zona de prueba se elige cuál):
//  llamaradas: llamas en distintos sitios de la carta que se encienden y apagan solapándose (siempre hay fuego);
//              asoman por detrás y por delante lamen el borde
//  hoguera: la carta sobre una franja de fuego (imagen de Alex) que tiembla; por delante solo asoma abajo
//  brasas:  sin llamas; el borde caliente que late y chispas que suben
export const VARIANTES_FUEGO = [['llamaradas', 'Llamaradas'], ['hoguera', 'Hoguera'], ['brasas', 'Brasas']] as const
export type VarianteFuego = typeof VARIANTES_FUEGO[number][0]
const BRASAS: Record<VarianteFuego, number[][]> = {
  // [x%, retraso s, duración s, tamaño px]
  llamaradas: [[20, 0, 2.6, 3], [50, 1.2, 3, 2], [78, .6, 2.8, 3]],
  hoguera: [[12, 0, 2.6, 3], [31, 1.1, 3, 2], [52, .5, 2.8, 3], [70, 1.7, 3.2, 2], [88, .9, 2.7, 3]],
  brasas: [[8, 0, 2.8, 3], [18, 1.3, 3.4, 2], [27, .6, 2.6, 4], [39, 2.1, 3.1, 2], [48, .2, 2.9, 3], [57, 1.7, 3.6, 2],
    [66, .9, 2.7, 4], [75, 2.4, 3.2, 2], [86, .4, 3, 3], [94, 1.5, 2.6, 2], [33, 2.8, 3.3, 3], [71, 3.1, 2.8, 3]],
}
function Hoguera({ delante }: { delante?: boolean }) {
  return (
    <span className={'efc-hog' + (delante ? ' delante' : '')}>
      <img className="a" src={url('hoguera')} alt="" aria-hidden="true" />
      <img className="b" src={url('hoguera')} alt="" aria-hidden="true" />
    </span>
  )
}
// 6 ráfagas (public/efectos/fuegoN.webp), en orden salteado; PASO_F = segundos entre una y otra
const FUEGOS = [1, 4, 2, 5, 3, 6]
const PASO_F = 0.8
const FICH_FUEGO = ['hoguera', ...FUEGOS.flatMap((n) => ['fuego' + n, `fuego${n}_delante`])]
function Fuego({ variante }: { variante: VarianteFuego }) {
  if (!usePrecarga(FICH_FUEGO)) return null
  return <>
    {variante === 'llamaradas' ? (
      // cada llama: la parte de detrás (con su brillo) y la de delante (solo el borde), con el mismo ritmo.
      // Retrasos negativos: al abrir ya están todas a mitad de ciclo, así que nunca empieza sin fuego.
      FUEGOS.map((n, i) => {
        const st = { animationDelay: `-${i * PASO_F}s`, animationDuration: `${FUEGOS.length * PASO_F}s` }
        return <span key={n}>
          <img className="efc-llamarada" src={url('fuego' + n)} alt="" aria-hidden="true" decoding="sync" style={st} />
          <img className="efc-llamarada delante" src={url(`fuego${n}_delante`)} alt="" aria-hidden="true" decoding="sync" style={st} />
        </span>
      })
    ) : <span className={'efc-calor efc-calor-' + variante} />}
    {variante === 'hoguera' && <><Hoguera /><Hoguera delante /></>}
    {BRASAS[variante].map(([x, r, d, t], i) => <span key={variante + 'b' + i} className="efc-brasa" style={{ left: x + '%', width: t, height: t, animationDelay: `-${r}s`, animationDuration: d + 's' }} />)}
  </>
}

/* ---------- Aura ---------- */
// Energía que sube alrededor de la carta (estilo "aura de poder"): humo + hebras brillantes + chispas,
// en capas que suben a distinta velocidad. Las texturas son blancas y se tiñen con --aura.
// La energía se apaga hacia fuera siguiendo la forma de la carta (aura_mascara), no en óvalo,
// y el brillo de detrás también tiene la forma de la carta (brillo_carta).
const FICH_AURA = ['aura_humo', 'aura_nucleo', 'aura_chispas', 'aura_mascara', 'brillo_carta']
export function Aura({ delanteHumo }: { delanteHumo?: boolean }) {
  if (!usePrecarga(FICH_AURA)) return null
  return <>
    <span className="efc-caja efc-halo efc-au-halo" style={capa('brillo_carta')} />
    <span className="efc-au-caja" style={capa('aura_mascara')}>
      <span className="efc-au-capa humo" style={capa('aura_humo')} />
      <span className="efc-au-capa humo2" style={capa('aura_humo')} />
      <span className="efc-au-capa nucleo" style={capa('aura_nucleo')} />
    </span>
    <span className="efc-au-caja delante" style={capa('aura_mascara')}>
      {delanteHumo && <span className="efc-au-capa humo-delante" style={capa('aura_humo')} />}
      <span className="efc-au-capa chispas" style={capa('aura_chispas')} />
    </span>
  </>
}

function Extra({ efecto, color }: { efecto: Efecto; color?: string }) {
  if (!usePrecarga(FICH_EXTRA[efecto] || [])) return null
  switch (efecto) {
    case 'holo': return <Holo />
    case 'hielo': return <Hielo />
    case 'estrellas': return <><FuegoVivo modo="estrellas" /><Destellos /></>
    case 'electricidad': return <Electricidad />
    case 'arcoiris': return <Arcoiris />
    case 'galaxia': return <Galaxia />
    case 'campeon': return <Campeon />
    case 'focos': return <Focos />
    case 'diamante': return <Diamante />
    case 'sombra': return <><Aura delanteHumo /><Ojos /></>
    case 'judia': return <FeJudia />
    case 'cristiana': return <FeCristiana />
    case 'navidad': return <Navidad />
    case 'halloween': return <Halloween />
    case 'matrix': return <Matrix />
    case 'rico': return <Rico />
    case 'rey': return <Rey />
    case 'glitch': return <Glitch />
    case 'lava': return <LavaGotea />
    case 'toxico': return <FuegoVivo modo="toxico" />
    case 'portal': return <FuegoVivo modo="portal" />
    case 'alas': return <Alas />
    case 'oroliquido': return <OroLiquido />
    case 'neon': return <Neon />

    default: return null
  }
}

export default function EfectoCarta({ efecto, color, fuego = 'llamaradas', children }: { efecto?: Efecto | null; color?: string; fuego?: VarianteFuego; children: ReactNode }) {
  // El envoltorio deja hueco alrededor de la carta (la carta se ve algo más pequeña) para que
  // ningún efecto se salga ni se corte. Con efecto nulo se mantiene el mismo tamaño.
  return (
    <div className={'efc' + (efecto ? ' efc-' + efecto : '')} style={{ ['--aura' as any]: color || COLORES_AURA[0] }}>
      <div className="efc-in">
        {children}
        {efecto === 'fuego' && <>
          <FuegoVivo />
          {[[14, 0, 2.6, 3], [36, 1.2, 3, 2], [58, .6, 2.8, 3], [82, 1.8, 3.2, 2]].map(([x, r, d, t], i) => (
            <span key={'b' + i} className="efc-brasa" style={{ left: x + '%', width: t, height: t, animationDelay: `-${r}s`, animationDuration: d + 's' }} />
          ))}
        </>}
        {efecto === 'aura' && <FuegoVivo modo="aura" color={color || COLORES_AURA[0]} />}
        {efecto === 'rayos' && <Rayos />}
        {efecto && !['fuego', 'aura', 'rayos'].includes(efecto) && <Extra key={efecto} efecto={efecto} color={color} />}
      </div>
    </div>
  )
}

// Efectos que lleva cada jugador (tienda, script 45). De momento solo en el entorno de pruebas APUESTAS:
// en el resto devuelve null y las cartas se ven como siempre.
export const CON_TIENDA = ENTORNO === 'APUESTAS'
export function useEfectosPuestos() {
  const [m, setM] = useState<Record<string, { efecto: string; color: string }> | null>(null)
  useEffect(() => {
    if (!CON_TIENDA) return
    let vivo = true
    efectosPuestos().then((r) => { if (vivo) setM(r.data || {}) }, () => {})
    return () => { vivo = false }
  }, [])
  return m
}
