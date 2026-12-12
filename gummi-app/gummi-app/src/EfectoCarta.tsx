// Efectos animados alrededor de una carta: fuego, aura y rayos.
// Envuelve a <Carta> sin tocarla. CSS/SVG + imágenes propias para los rayos.
import { useEffect, useState, type ReactNode } from 'react'

export type Efecto = 'fuego' | 'aura' | 'rayos'
export const EFECTOS: { id: Efecto; nombre: string }[] = [
  { id: 'fuego', nombre: '🔥 Fuego' },
  { id: 'aura', nombre: '🌈 Aura' },
  { id: 'rayos', nombre: '⚡ Rayos' },
]
export const COLORES_AURA = ['#b45cff', '#3ddcff', '#ff4fd8', '#ffc83d', '#4fd18b', '#ff4d4d']

// llamas fijas (posición, altura, anchura, retraso) para que no cambien en cada render
const LLAMAS = [[4, 55, 4, 0], [11, 80, 5, .3], [19, 62, 4, .1], [27, 92, 5, .5], [35, 70, 4, .2], [43, 100, 6, .6], [51, 78, 5, .05],
  [59, 96, 6, .4], [67, 66, 4, .25], [75, 88, 5, .55], [83, 60, 4, .15], [91, 82, 5, .45], [97, 52, 3, .35]]

// Rayos: 7 imágenes (public/efectos/rayoN.webp) que se encienden por turnos, en orden salteado
// para que no parezca que dan la vuelta a la carta. Paso = segundos entre un rayo y el siguiente.
const RAYOS = [1, 5, 3, 6, 2, 7, 4]
const PASO = 0.8
const urlRayo = (n: number) => `${import.meta.env.BASE_URL}efectos/rayo${n}.webp`
// Se descargan y decodifican todas antes de empezar: si no, el primer rayo
// se "disparaba" cuando la imagen aún no había llegado y no se veía.
let rayosListos: Promise<void> | null = null
function precargarRayos() {
  if (!rayosListos) rayosListos = Promise.all(RAYOS.map((n) => {
    const im = new Image(); im.src = urlRayo(n)
    return im.decode().catch(() => {})
  })).then(() => {})
  return rayosListos
}

function Rayos() {
  const [listo, setListo] = useState(false)
  useEffect(() => { let vivo = true; precargarRayos().then(() => vivo && setListo(true)); return () => { vivo = false } }, [])
  if (!listo) return null
  return <>{RAYOS.map((n, i) => (
    <img key={n} className="efc-rayo" src={urlRayo(n)} alt="" aria-hidden="true" decoding="sync"
      style={{ animationDelay: `${i * PASO + 0.15}s`, animationDuration: `${RAYOS.length * PASO}s` }} />
  ))}<span className="efc-destello" style={{ animationDuration: `${PASO}s`, animationDelay: '0.15s' }} /></>
}

export default function EfectoCarta({ efecto, color, children }: { efecto?: Efecto | null; color?: string; children: ReactNode }) {
  // El envoltorio deja hueco alrededor de la carta (la carta se ve algo más pequeña) para que
  // ningún efecto se salga ni se corte. Con efecto nulo se mantiene el mismo tamaño.
  return (
    <div className={'efc' + (efecto ? ' efc-' + efecto : '')} style={{ ['--aura' as any]: color || COLORES_AURA[0] }}>
     <div className="efc-in">
      {children}
      {efecto === 'fuego' && (
        <svg className="efc-llamas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="efc-fl" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#ff2a00" /><stop offset=".45" stopColor="#ff8a00" /><stop offset=".85" stopColor="#ffd84a" /><stop offset="1" stopColor="#fff3b0" stopOpacity=".15" />
            </linearGradient>
          </defs>
          {LLAMAS.map(([x, h, w, r], i) => (
            <path key={i} className="efc-llama" style={{ animationDelay: `-${r}s`, transformOrigin: `${x}px 100px` }} fill="url(#efc-fl)"
              d={`M${x - w} 100 C ${x - w} ${100 - h * 0.45}, ${x - 2} ${100 - h * 0.6}, ${x} ${100 - h} C ${x + 2} ${100 - h * 0.6}, ${x + w} ${100 - h * 0.45}, ${x + w} 100 Z`} />
          ))}
        </svg>
      )}
      {efecto === 'rayos' && <Rayos />}
     </div>
    </div>
  )
}
