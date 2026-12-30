// La rueda: aro de madera y pista quietos, plato con los números girando y la bola en sentido contrario.
// Se mueve con requestAnimationFrame, así que funciona igual en los tres estilos.
import { forwardRef, memo, useEffect, useImperativeHandle, useRef } from 'react'
import { RUEDA, color } from './reglasRuleta'
import { vibra } from './movil'

const PASO = 360 / 37
export const DURACION = 7200 // lo que tarda en caer la bola (ms)
export type RuedaRef = { girar: (n: number) => Promise<void>; saltar: () => void }

const pt = (r: number, g: number) => { const a = ((g - 90) * Math.PI) / 180; return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}` }
const gajo = (r1: number, r2: number, a: number, b: number) => `M${pt(r1, a)}A${r1} ${r1} 0 0 1 ${pt(r1, b)}L${pt(r2, b)}A${r2} ${r2} 0 0 0 ${pt(r2, a)}Z`
const TINTE = { rojo: '#c3161c', negro: '#17171b', verde: '#0c8a4a' }
const HONDO = { rojo: '#7d0c11', negro: '#09090b', verde: '#065a2f' }

const Aro = memo(() => (
  <svg viewBox="-200 -200 400 400" aria-hidden>
    <defs>
      <radialGradient id="rlMad" r="50%"><stop offset=".8" stopColor="#2b1207" /><stop offset=".87" stopColor="#7a3d18" /><stop offset=".93" stopColor="#a9622c" /><stop offset=".97" stopColor="#6a3212" /><stop offset="1" stopColor="#2a1106" /></radialGradient>
      <radialGradient id="rlPista" r="50%"><stop offset=".8" stopColor="#1c0b04" /><stop offset=".9" stopColor="#54260e" /><stop offset="1" stopColor="#8a4a20" /></radialGradient>
      <linearGradient id="rlOro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3c4" /><stop offset=".35" stopColor="#d9a441" /><stop offset=".6" stopColor="#8f5f17" /><stop offset="1" stopColor="#f6d98a" /></linearGradient>
    </defs>
    <circle r="199" fill="url(#rlMad)" />
    {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} r={178 + i * 3.6} fill="none" stroke="#000" strokeOpacity={i % 2 ? 0.1 : 0.05} strokeWidth="1.4" />)}
    <circle r="175" fill="url(#rlPista)" stroke="url(#rlOro)" strokeWidth="3" />
    {/* los rombos que hacen saltar la bola */}
    {Array.from({ length: 8 }, (_, i) => <g key={i} transform={`rotate(${i * 45 + 22.5}) translate(0 -156)`}><path d={i % 2 ? 'M0 -9L4 0L0 9L-4 0Z' : 'M0 -4L9 0L0 4L-9 0Z'} fill="url(#rlOro)" stroke="#3a2207" strokeWidth=".8" /></g>)}
  </svg>
))

const Plato = memo(() => (
  <svg viewBox="-200 -200 400 400" aria-hidden>
    <defs>
      <radialGradient id="rlCono" r="50%"><stop offset="0" stopColor="#b9713a" /><stop offset=".45" stopColor="#7d4118" /><stop offset=".85" stopColor="#4b220b" /><stop offset="1" stopColor="#241005" /></radialGradient>
      <radialGradient id="rlBola" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fffbe6" /><stop offset=".4" stopColor="#e3b355" /><stop offset="1" stopColor="#6d4510" /></radialGradient>
      <linearGradient id="rlOro2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffeeb0" /><stop offset=".5" stopColor="#c08a2e" /><stop offset="1" stopColor="#f3d380" /></linearGradient>
    </defs>
    <circle r="149" fill="url(#rlOro2)" />
    {RUEDA.map((n, i) => {
      const c = color(n) as keyof typeof TINTE, a = (i - 0.5) * PASO, b = (i + 0.5) * PASO
      return <g key={n}>
        <path d={gajo(146, 119, a, b)} fill={TINTE[c]} /><path d={gajo(117, 90, a, b)} fill={HONDO[c]} />
        <text transform={`rotate(${i * PASO}) translate(0 -126.5)`} className="rl-num">{n}</text>
      </g>
    })}
    {RUEDA.map((n, i) => <path key={n} d={`M${pt(146, (i + 0.5) * PASO)}L${pt(90, (i + 0.5) * PASO)}`} stroke="url(#rlOro2)" strokeWidth="1.5" />)}
    <circle r="118" fill="none" stroke="url(#rlOro2)" strokeWidth="2" />
    <circle r="90" fill="url(#rlCono)" stroke="url(#rlOro2)" strokeWidth="2.5" />
    {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${pt(88, i * 30)}L${pt(34, i * 30)}`} stroke="#000" strokeOpacity=".18" strokeWidth="1.5" />)}
    {[0, 90, 180, 270].map((g) => <g key={g} transform={`rotate(${g})`}><path d="M-3.5 -16L-2 -52H2L3.5 -16Z" fill="url(#rlOro2)" stroke="#4a2d08" strokeWidth=".8" /><circle cy="-56" r="7" fill="url(#rlBola)" stroke="#4a2d08" strokeWidth=".8" /></g>)}
    <circle r="25" fill="url(#rlBola)" stroke="#4a2d08" /><circle r="13" fill="url(#rlBola)" stroke="#4a2d08" strokeOpacity=".6" />
  </svg>
))

// Radio de la bola según avanza (0 a 1): pista, cae, da en un rombo, bota y se queda en el hueco
const RADIO: [number, number][] = [[0, 164], [0.6, 164], [0.71, 134], [0.765, 145], [0.845, 112], [0.885, 124], [0.93, 105], [0.962, 111], [1, 103]]
function radio(u: number) {
  for (let i = 1; i < RADIO.length; i++) if (u <= RADIO[i][0]) {
    const [u0, r0] = RADIO[i - 1], [u1, r1] = RADIO[i], x = (u - u0) / (u1 - u0)
    return r0 + (r1 - r0) * (r1 < r0 ? x * x : 1 - (1 - x) * (1 - x)) // cae acelerando y bota frenando
  }
  return 103
}
// Ángulo del plato a los t segundos: frena poco a poco y acaba parándose
const plato = (t: number) => { const T = DURACION / 1000; return t < T ? 95 * t - 4.9 * t * t : 95 * T - 4.9 * T * T + (95 - 9.8 * T) * 2.6 * (1 - Math.exp(-(t - T) / 2.6)) }

const Rueda = forwardRef<RuedaRef, { reposo?: boolean }>(function Rueda({ reposo }, ref) {
  const disco = useRef<HTMLDivElement>(null)
  const bola = useRef<HTMLDivElement>(null)
  const giro = useRef(Math.random() * 360) // dónde está el plato
  const cuadro = useRef(0)
  const alAcabar = useRef<(() => void) | null>(null)
  const prisa = useRef(false)

  const pinta = (d: number, b: number | null, r = 0) => {
    if (disco.current) disco.current.style.transform = `rotate(${d}deg)`
    if (bola.current) { bola.current.style.opacity = b == null ? '0' : '1'; if (b != null) bola.current.style.transform = `rotate(${b}deg) translateY(${-r / 4}cqw)` }
  }
  useEffect(() => {
    pinta(giro.current, null)
    if (reposo && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let antes = performance.now()
      const f = (t: number) => { giro.current += (Math.min(60, t - antes) / 1000) * 9; antes = t; pinta(giro.current, null); cuadro.current = requestAnimationFrame(f) }
      cuadro.current = requestAnimationFrame(f)
    }
    return () => cancelAnimationFrame(cuadro.current)
  }, [])

  useImperativeHandle(ref, () => ({
    saltar: () => { prisa.current = true },
    girar: (n) => new Promise((ok) => {
      cancelAnimationFrame(cuadro.current)
      prisa.current = matchMedia('(prefers-reduced-motion: reduce)').matches
      alAcabar.current = ok
      const base = giro.current, hueco = RUEDA.indexOf(n) * PASO, vueltas = 3300 + Math.random() * 300
      let ini = performance.now(), botes = 0
      const f = (ahora: number) => {
        if (prisa.current) { prisa.current = false; ini = ahora - DURACION }
        const t = Math.max(0, ahora - ini), u = Math.min(1, t / DURACION), d = base + plato(t / 1000)
        // la bola se mide respecto al plato: así, al parar, se queda en su hueco y gira con él
        pinta(d, d + hueco + vueltas * Math.pow(1 - u, 2.3), radio(u))
        const b = u > 0.71 ? (u > 0.845 ? (u > 0.93 ? 3 : 2) : 1) : 0
        if (b > botes) { botes = b; vibra(8) }
        giro.current = d
        if (u >= 1 && alAcabar.current) { const fin = alAcabar.current; alAcabar.current = null; fin() }
        if (t < DURACION + 14000) cuadro.current = requestAnimationFrame(f)
      }
      cuadro.current = requestAnimationFrame(f)
    }),
  }))

  return (
    <div className="rl-rueda" aria-hidden>
      <Aro /><div className="rl-plato" ref={disco}><Plato /></div>
      <div className="rl-bola" ref={bola}><i /></div><div className="rl-brillo" />
    </div>
  )
})
export default Rueda
