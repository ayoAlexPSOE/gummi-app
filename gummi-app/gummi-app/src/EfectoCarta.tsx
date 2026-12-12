// Efectos animados alrededor de una carta: fuego, aura y rayos.
// Envuelve a <Carta> sin tocarla. Las texturas están en public/efectos/.
// Ningún efecto aplica filtros a la carta (así sus bordes no se ven mal recortados):
// todo son capas por detrás o por delante.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'

export type Efecto = 'fuego' | 'aura' | 'rayos'
export const EFECTOS: { id: Efecto; nombre: string }[] = [
  { id: 'fuego', nombre: '🔥 Fuego' },
  { id: 'aura', nombre: '🌈 Aura' },
  { id: 'rayos', nombre: '⚡ Rayos' },
]
export const COLORES_AURA = ['#3d8bff', '#b45cff', '#3ddcff', '#ff4fd8', '#ffc83d', '#4fd18b', '#ff4d4d']

const url = (f: string) => `${import.meta.env.BASE_URL}efectos/${f}.webp`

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
// Tres versiones para probar (en la zona de prueba se elige cuál):
//  brasas: sin llamas; brillo caliente que late y chispas que suben
//  base:   llamas pequeñas solo por detrás, asomando por abajo y por los lados (la carta "sobre el fuego")
//  llamas: llamas bajas también por delante, en el borde de abajo
export const VARIANTES_FUEGO = [['brasas', 'Brasas'], ['base', 'Base'], ['llamas', 'Llamas']] as const
export type VarianteFuego = typeof VARIANTES_FUEGO[number][0]
// [x%, y%, ancho%, delante?, espejo?, retraso s]  (x/y respecto a la carta; y = parte de abajo de la llama)
const LLAMAS: Record<VarianteFuego, [number, number, number, boolean, boolean, number][]> = {
  brasas: [],
  base: [
    [-10, 101, 30, false, false, 0], [12, 104, 30, false, true, .45], [36, 105, 30, false, false, .2],
    [58, 104, 30, false, true, .65], [80, 101, 30, false, false, .3],
    [-14, 80, 24, false, true, .55], [90, 78, 24, false, false, .1],
  ],
  llamas: [
    [-18, 98, 44, false, false, 0], [74, 98, 44, false, true, .35],
    [2, 107, 28, true, false, .2], [36, 108, 28, true, true, .55], [70, 107, 28, true, false, .05],
  ],
}
const BRASAS: Record<VarianteFuego, number[][]> = {
  // [x%, retraso s, duración s, tamaño px]
  brasas: [[8, 0, 2.8, 3], [18, 1.3, 3.4, 2], [27, .6, 2.6, 4], [39, 2.1, 3.1, 2], [48, .2, 2.9, 3], [57, 1.7, 3.6, 2],
    [66, .9, 2.7, 4], [75, 2.4, 3.2, 2], [86, .4, 3, 3], [94, 1.5, 2.6, 2], [33, 2.8, 3.3, 3], [71, 3.1, 2.8, 3]],
  base: [[14, 0, 2.6, 3], [38, 1.1, 3, 2], [61, .5, 2.8, 3], [84, 1.7, 3.2, 2]],
  llamas: [[18, 0, 2.6, 3], [44, 1.1, 2.6, 3], [63, .5, 2.6, 3], [82, 1.7, 2.6, 3]],
}
function Fuego({ variante }: { variante: VarianteFuego }) {
  if (!usePrecarga(['llama'])) return null
  return <>
    <span className={'efc-calor efc-calor-' + variante} />
    {LLAMAS[variante].map(([x, y, w, delante, espejo, r], i) => (
      <span key={variante + i} className={'efc-fl' + (delante ? ' delante' : '') + (espejo ? ' espejo' : '')}
        style={{ left: x + '%', top: y + '%', width: w + '%', ['--r' as any]: `-${r}s` }}>
        <img className="a" src={url('llama')} alt="" aria-hidden="true" />
        <img className="b" src={url('llama')} alt="" aria-hidden="true" />
      </span>
    ))}
    {BRASAS[variante].map(([x, r, d, t], i) => <span key={variante + 'b' + i} className="efc-brasa" style={{ left: x + '%', width: t, height: t, animationDelay: `-${r}s`, animationDuration: d + 's' }} />)}
  </>
}

/* ---------- Aura ---------- */
// Energía que sube alrededor de la carta (estilo "aura de poder"): humo + hebras brillantes + chispas,
// en capas que suben a distinta velocidad. Las texturas son blancas y se tiñen con --aura.
const FICH_AURA = ['aura_humo', 'aura_nucleo', 'aura_chispas']
function Aura() {
  if (!usePrecarga(FICH_AURA)) return null
  return <>
    <span className="efc-au-brillo" />
    <span className="efc-au-caja">
      <span className="efc-au-capa humo" style={capa('aura_humo')} />
      <span className="efc-au-capa humo2" style={capa('aura_humo')} />
      <span className="efc-au-capa nucleo" style={capa('aura_nucleo')} />
    </span>
    <span className="efc-au-caja delante">
      <span className="efc-au-capa chispas" style={capa('aura_chispas')} />
    </span>
  </>
}

export default function EfectoCarta({ efecto, color, fuego = 'brasas', children }: { efecto?: Efecto | null; color?: string; fuego?: VarianteFuego; children: ReactNode }) {
  // El envoltorio deja hueco alrededor de la carta (la carta se ve algo más pequeña) para que
  // ningún efecto se salga ni se corte. Con efecto nulo se mantiene el mismo tamaño.
  return (
    <div className={'efc' + (efecto ? ' efc-' + efecto : '')} style={{ ['--aura' as any]: color || COLORES_AURA[0] }}>
      <div className="efc-in">
        {children}
        {efecto === 'fuego' && <Fuego variante={fuego} />}
        {efecto === 'aura' && <Aura />}
        {efecto === 'rayos' && <Rayos />}
      </div>
    </div>
  )
}
