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
// [x%, y%, ancho%, delante?, espejo?, retraso s]  (x/y respecto a la carta; y = parte de abajo de la llama)
const LLAMAS: [number, number, number, boolean, boolean, number][] = [
  // detrás: lamen los laterales y asoman por arriba
  [-24, 96, 58, false, false, 0], [66, 96, 58, false, true, .35],
  [-16, 52, 48, false, false, .6], [68, 50, 48, false, true, .15],
  [-2, 26, 40, false, true, .5], [60, 24, 40, false, false, .25], [28, 18, 42, false, false, .75],
  // delante: llamas bajas en el borde de abajo (no tapan el nombre)
  [-12, 108, 34, true, false, .2], [14, 110, 32, true, true, .55], [40, 109, 32, true, false, .05], [66, 108, 34, true, true, .4],
]
const BRASAS = [[12, 0], [27, .9], [41, 1.7], [55, .4], [68, 1.2], [83, 2], [20, 2.4], [74, .7]]
function Fuego() {
  if (!usePrecarga(['llama'])) return null
  return <>
    <span className="efc-calor" />
    {LLAMAS.map(([x, y, w, delante, espejo, r], i) => (
      <span key={i} className={'efc-fl' + (delante ? ' delante' : '') + (espejo ? ' espejo' : '')}
        style={{ left: x + '%', top: y + '%', width: w + '%', ['--r' as any]: `-${r}s` }}>
        <img className="a" src={url('llama')} alt="" aria-hidden="true" />
        <img className="b" src={url('llama')} alt="" aria-hidden="true" />
      </span>
    ))}
    {BRASAS.map(([x, r], i) => <span key={'b' + i} className="efc-brasa" style={{ left: x + '%', animationDelay: `-${r}s` }} />)}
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

export default function EfectoCarta({ efecto, color, children }: { efecto?: Efecto | null; color?: string; children: ReactNode }) {
  // El envoltorio deja hueco alrededor de la carta (la carta se ve algo más pequeña) para que
  // ningún efecto se salga ni se corte. Con efecto nulo se mantiene el mismo tamaño.
  return (
    <div className={'efc' + (efecto ? ' efc-' + efecto : '')} style={{ ['--aura' as any]: color || COLORES_AURA[0] }}>
      <div className="efc-in">
        {children}
        {efecto === 'fuego' && <Fuego />}
        {efecto === 'aura' && <Aura />}
        {efecto === 'rayos' && <Rayos />}
      </div>
    </div>
  )
}
