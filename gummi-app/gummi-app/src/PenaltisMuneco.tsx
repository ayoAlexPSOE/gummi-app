// Muñeco de los penaltis: cabeza grande con la foto del jugador (o una cara dibujada si no tiene)
// y su dorsal. Lleva dibujadas todas las posturas; data-pose dice cuál se ve (styles.css).
import { forwardRef, useId } from 'react'

const BORDE = '#0a1024'
const PIEL = '#e8b48e'
type P = [number, number]
const linea = (...p: P[]) => 'M' + p.map((x) => x.join(' ')).join('L')
const espejo = ([x, y]: P): P => [120 - x, y]

// Trazo grueso con borde oscuro, tipo pegatina
const Trazo = ({ d, w, c }: { d: string; w: number; c: string }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={d} stroke={BORDE} strokeWidth={w + 4} /><path d={d} stroke={c} strokeWidth={w} /></g>
)

function Pierna({ p, bota, color }: { p: [P, P, P]; bota: number; color: string }) {
  const [cadera, rod, tob] = p
  const alto: P = [rod[0] + (tob[0] - rod[0]) * 0.25, rod[1] + (tob[1] - rod[1]) * 0.25]
  const vuelta: P = [rod[0] + (tob[0] - rod[0]) * 0.36, rod[1] + (tob[1] - rod[1]) * 0.36]
  return <>
    <Trazo d={linea(tob, [tob[0] + 9 * bota, tob[1] + 3])} w={8} c="#f5f7ff" />
    <Trazo d={linea(cadera, rod, tob)} w={11} c={PIEL} />
    <Trazo d={linea(alto, tob)} w={11.5} c={color} />
    <path d={linea(alto, vuelta)} stroke="#fff" strokeWidth={11.5} strokeLinecap="butt" />
  </>
}

function Brazo({ p, color, guante }: { p: [P, P, P]; color: string; guante?: boolean }) {
  const [h, codo, mano] = p
  const manga: P = [h[0] + (codo[0] - h[0]) * 0.72, h[1] + (codo[1] - h[1]) * 0.72]
  if (!guante) return <>
    <Trazo d={linea(h, codo, mano)} w={8.5} c={PIEL} /><Trazo d={linea(h, manga)} w={12} c={color} />
    <circle cx={mano[0]} cy={mano[1]} r={5.4} fill={PIEL} stroke={BORDE} strokeWidth={2} />
  </>
  return <>
    <Trazo d={linea(h, codo, mano)} w={11} c={color} />
    <circle cx={mano[0]} cy={mano[1]} r={9.5} fill="#f7f9ff" stroke={BORDE} strokeWidth={2.2} />
    <path d={`M${mano[0] - 5} ${mano[1] - 3.5}v-3M${mano[0]} ${mano[1] - 4}v-4M${mano[0] + 5} ${mano[1] - 3.5}v-3`} stroke="#9aa6cc" strokeWidth={1.6} strokeLinecap="round" />
    <path d={`M${mano[0] - 7.5} ${mano[1] + 3}q7.5 5 15 0`} stroke="#ffc83d" strokeWidth={3.5} fill="none" />
  </>
}

type Postura = { piernas: [[P, P, P], number][]; brazos: [P, P, P][]; delante?: boolean }
const dos = (p: [P, P, P]): [P, P, P][] => [p, p.map(espejo) as [P, P, P]]
const pie: [[P, P, P], number][] = [[[[51, 112], [49, 136], [49, 158]], -1], [[[69, 112], [71, 136], [71, 158]], 1]]
const TIRADOR: Record<string, Postura> = {
  quieto: { piernas: pie, brazos: dos([[42, 67], [30, 82], [36, 99]]) },
  corre1: { piernas: [[[[51, 112], [44, 132], [30, 143]], -1], [[[69, 112], [78, 131], [76, 156]], 1]], brazos: [[[42, 67], [27, 78], [36, 92]], [[78, 67], [95, 76], [94, 58]]] },
  corre2: { piernas: [[[[51, 112], [58, 133], [54, 157]], 1], [[[69, 112], [72, 134], [56, 147]], -1]], brazos: [[[42, 67], [25, 74], [27, 56]], [[78, 67], [93, 80], [84, 94]]] },
  chuta: { piernas: [[[[51, 112], [47, 135], [45, 158]], -1], [[[69, 112], [87, 127], [103, 139]], 1]], brazos: [[[42, 67], [23, 64], [9, 52]], [[78, 67], [95, 77], [107, 90]]] },
  festeja: { piernas: [[[[51, 112], [41, 132], [34, 151]], -1], [[[69, 112], [79, 132], [86, 151]], 1]], brazos: dos([[42, 67], [24, 50], [16, 24]]) },
  lamenta: { piernas: pie, brazos: dos([[42, 67], [20, 58], [35, 38]]), delante: true },
}
const PORTERO: Record<string, Postura> = {
  quieto: { piernas: [[[[51, 112], [38, 134], [41, 158]], -1], [[[69, 112], [82, 134], [79, 158]], 1]], brazos: dos([[42, 67], [22, 80], [11, 58]]) },
  vuela: { piernas: [[[[51, 112], [50, 137], [47, 161]], -1], [[[69, 112], [84, 128], [72, 146]], 1]], brazos: dos([[42, 65], [27, 38], [33, 4]]) },
  atrapa: { piernas: [[[[51, 112], [43, 133], [45, 156]], -1], [[[69, 112], [77, 133], [75, 156]], 1]], brazos: dos([[42, 67], [28, 84], [47, 86]]), delante: true },
}

const PELO = ['#23170f', '#4b2e18', '#7a4a22', '#15151c', '#c08a3e']

const Muneco = forwardRef<SVGSVGElement, { p: any; color: string; portero?: boolean }>(function Muneco({ p, color, portero }, ref) {
  const id = 'mn' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const maquina = p?.id === 'maquina'
  const pelo = PELO[[...String(p?.id || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % PELO.length]
  const posturas = Object.entries(portero ? PORTERO : TIRADOR)
  return (
    <svg ref={ref} className="pn-muneco" viewBox="0 0 120 170" data-pose="quieto" aria-hidden>
      <defs>
        <clipPath id={id + 'c'}><circle cx="60" cy="33" r="23" /></clipPath>
        <linearGradient id={id + 's'} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".3" /></linearGradient>
      </defs>
      {posturas.map(([n, x]) => <g key={n} className={'pn-p ' + n}>
        {x.piernas.map(([pi, b], i) => <Pierna key={i} p={pi} bota={b} color={color} />)}
        {!x.delante && x.brazos.map((b, i) => <Brazo key={i} p={b} color={color} guante={portero} />)}
      </g>)}
      {/* pantalón y camiseta */}
      <path d="M41 93H79L84 117Q74 121 64 119L60 108L56 119Q46 121 36 117Z" fill={portero ? '#141b36' : '#f3f5ff'} stroke={BORDE} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M38 63Q48 57 60 57Q72 57 82 63Q80 80 80 97Q60 103 40 97Q40 80 38 63Z" fill={color} stroke={BORDE} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M38 63Q48 57 60 57Q72 57 82 63Q80 80 80 97Q60 103 40 97Q40 80 38 63Z" fill={`url(#${id}s)`} />
      <text x="60" y="89" className="pn-dorsal">{maquina ? '01' : p?.dorsal ?? (portero ? 1 : 10)}</text>
      {/* cabeza */}
      <rect x="53" y="51" width="14" height="11" rx="4" fill="#d49b74" stroke={BORDE} strokeWidth="2" />
      {maquina ? <>
        <path d="M60 10V2" stroke={BORDE} strokeWidth="4" /><circle cx="60" cy="3" r="4" fill="#ff4d6a" stroke={BORDE} strokeWidth="1.6" />
        <rect x="36" y="10" width="48" height="44" rx="12" fill="#b9c4dc" stroke={BORDE} strokeWidth="2.6" /><rect x="42" y="20" width="36" height="17" rx="8" fill="#0a1024" />
        <circle cx="52" cy="28.5" r="4" fill="#3ddcff" /><circle cx="68" cy="28.5" r="4" fill="#3ddcff" /><path d="M50 45H70M55 42V48M60 42V48M65 42V48" stroke={BORDE} strokeWidth="1.8" />
      </> : <>
        <circle cx="60" cy="33" r="25.5" fill="#fff" stroke={BORDE} strokeWidth="2.2" />
        {p?.foto_url ? <image href={p.foto_url} x="37" y="10" width="46" height="46" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}c)`} /> : <g clipPath={`url(#${id}c)`}>
          <rect x="36" y="9" width="48" height="48" fill={PIEL} />
          <path d="M34 34Q32 6 60 7Q88 6 86 34Q81 22 71 21Q56 25 45 20Q39 24 34 34Z" fill={pelo} />
          <ellipse cx="51" cy="34" rx="2.6" ry="3.4" fill="#1a1208" /><ellipse cx="69" cy="34" rx="2.6" ry="3.4" fill="#1a1208" /><circle cx="52" cy="32.8" r=".9" fill="#fff" /><circle cx="70" cy="32.8" r=".9" fill="#fff" />
          <path d="M46.5 28.500q4-2.5 8 0M65.5 28.500q4-2.5 8 0" stroke={pelo} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M53 44q7 6 14 0" stroke="#7a3d25" strokeWidth="2.4" fill="none" strokeLinecap="round" /><circle cx="45" cy="41" r="3.5" fill="#e58a6f" opacity=".5" /><circle cx="75" cy="41" r="3.5" fill="#e58a6f" opacity=".5" />
        </g>}
      </>}
      {posturas.filter(([, x]) => x.delante).map(([n, x]) => <g key={n} className={'pn-p ' + n}>{x.brazos.map((b, i) => <Brazo key={i} p={b} color={color} guante={portero} />)}</g>)}
    </svg>
  )
})
export default Muneco
