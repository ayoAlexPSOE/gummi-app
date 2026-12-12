// Efectos animados alrededor de una carta: fuego, aura y rayos.
// Envuelve a <Carta> sin tocarla. Todo es CSS/SVG (sin imágenes ni librerías).
import type { ReactNode } from 'react'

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

const RAYOS = [
  { d: 'M6 18 L16 30 L10 33 L22 48', r: 0 },
  { d: 'M95 58 L84 70 L90 74 L78 88', r: .7 },
  { d: 'M12 112 L24 104 L20 100 L32 92', r: 1.3 },
  { d: 'M80 8 L88 20 L83 23 L93 34', r: 1.9 },
  { d: 'M96 118 L88 108 L93 104 L84 96', r: 2.4 },
]

export default function EfectoCarta({ efecto, color, children }: { efecto?: Efecto | null; color?: string; children: ReactNode }) {
  if (!efecto) return <>{children}</>
  return (
    <div className={'efc efc-' + efecto} style={{ ['--aura' as any]: color || COLORES_AURA[0] }}>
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
      {efecto === 'rayos' && (
        <svg className="efc-svg-rayos" viewBox="0 0 100 140" aria-hidden="true">
          {RAYOS.map((r, i) => <path key={i} d={r.d} style={{ animationDelay: `${r.r}s` }} />)}
        </svg>
      )}
    </div>
  )
}
