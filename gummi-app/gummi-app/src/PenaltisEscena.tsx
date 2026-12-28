// La portería de los penaltis: fondo, portero, tirador y balón. Las animaciones van con element.animate()
// (no con CSS) para que se muevan igual en los estilos Estadio y Calle, que quitan las de CSS.
import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from 'react'
import Muneco from './PenaltisMuneco'

export type Lado = 'I' | 'C' | 'D'
export const LADOS: [Lado, string, string][] = [['I', 'Izquierda', '←'], ['C', 'Centro', '↑'], ['D', 'Derecha', '→']]
export const flecha = (l?: string) => LADOS.find((x) => x[0] === l)?.[2] ?? ''
export const esGol = (tiro?: string, parada?: string) => tiro !== parada

export type EscenaRef = {
  disparo: (tiro: Lado, parada: Lado, alto: boolean, vel: number) => void // un penalti entero
  apuntar: (l: Lado) => void   // al elegir tiros: el balón va hacia ahí
  estirarse: (l: Lado) => void // al elegir paradas: el portero se tira hacia ahí
  colocar: () => void
}

export const CARRERA = 420 // lo que dura la carrerilla (ms a velocidad normal)
const calma = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

export type Quien = { p: any; color: string } // jugador y color de su camiseta
export const COLOR_A = '#2f6bff', COLOR_B = '#f2552c'

type Props = { children?: ReactNode; portero: Quien; tirador?: Quien | null; tenue?: boolean; sinBalon?: boolean }
const Escena = forwardRef<EscenaRef, Props>(function Escena({ children, portero: qp, tirador: qt, tenue, sinBalon }, ref) {
  const caja = useRef<HTMLDivElement>(null)
  const balon = useRef<HTMLDivElement>(null)
  const sombra = useRef<HTMLDivElement>(null)
  const portero = useRef<HTMLDivElement>(null)
  const tirador = useRef<HTMLDivElement>(null)
  const red = useRef<HTMLDivElement>(null)
  const relojes = useRef<number[]>([])

  const luego = (ms: number, f: () => void) => { relojes.current.push(window.setTimeout(f, ms)) }
  const limpiar = () => { relojes.current.forEach(clearTimeout); relojes.current = [] }
  useEffect(() => limpiar, [])
  const pose = (r: { current: HTMLDivElement | null }, n: string) => r.current?.querySelector('svg')?.setAttribute('data-pose', n)
  const colocar = () => {
    limpiar()
    ;[balon, sombra, portero, tirador, red].forEach((r) => r.current?.getAnimations?.().forEach((a) => a.cancel()))
    pose(portero, 'quieto'); pose(tirador, 'quieto')
  }
  const ancho = () => caja.current?.clientWidth || 340

  // Todo en fracciones del ancho de la escena; el balón sale de (0, 0)
  const X: Record<Lado, number> = { I: -0.245, C: 0, D: 0.245 }
  const tirarse = (l: Lado, dur: number, espera: number, atrapa = true) => {
    const w = ancho(), lado = Math.sign(X[l])
    luego(espera + dur * (l === 'C' ? 0.45 : 0.2), () => pose(portero, l !== 'C' ? 'vuela' : atrapa ? 'atrapa' : 'quieto'))
    portero.current?.animate?.(l === 'C'
      ? [{ transform: 'none' }, { transform: `translate(0, ${w * 0.014}px) scaleY(.94)`, offset: 0.35 }, { transform: `translate(0, ${-w * 0.012}px)` }]
      : [{ transform: 'none' }, { transform: `translate(${-lado * w * 0.012}px, ${w * 0.014}px) scaleY(.94)`, offset: 0.22 }, { transform: `translate(${lado * w * 0.092}px, 0) rotate(${lado * 74}deg)` }],
      { duration: dur, delay: espera, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' })
  }

  const chutar = (l: Lado, dy: number, dur: number, espera: number, parada: boolean) => {
    const w = ancho(), b = balon.current
    if (!b?.animate) return
    const x = X[l] * w, y = dy * w
    const en = (px: number, py: number, s: number, g: number) => `translate(${px}px, ${py}px) scale(${s}) rotate(${g}deg)`
    b.animate([{ transform: en(0, 0, 1, 0) }, { transform: en(x * 0.62, y * 0.72, 0.7, 260), offset: 0.55 }, { transform: en(x, y, 0.5, 520) }],
      { duration: dur, delay: espera, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' })
    // si es gol cae dentro de la red; si la para de lado sale rebotado; por el centro se la queda
    if (!(parada && l === 'C')) b.animate(parada
      ? [{ transform: en(x, y, 0.5, 520) }, { transform: en(x * 1.25, y - w * 0.05, 0.6, 700), offset: 0.35 }, { transform: en(x * 1.6, -w * 0.12, 0.8, 1000) }]
      : [{ transform: en(x, y, 0.5, 520) }, { transform: en(x * 0.98, -w * 0.215, 0.5, 600) }],
      { duration: dur * 1.2, delay: espera + dur, easing: 'ease-in', fill: 'forwards' })
    sombra.current?.animate([{ opacity: 0.4, transform: 'none' }, { opacity: 0, transform: `translate(${x * 0.6}px, ${-w * 0.12}px) scale(.5)` }], { duration: dur * 0.7, delay: espera, fill: 'forwards' })
  }

  useImperativeHandle(ref, () => ({
    colocar,
    apuntar: (l) => { colocar(); pose(tirador, 'chuta'); chutar(l, -0.4, calma() ? 1 : 320, 0, false) },
    estirarse: (l) => { colocar(); tirarse(l, calma() ? 1 : 320, 0) },
    disparo: (tiro, parada, alto, vel) => {
      colocar()
      const quieto = calma()
      const w = ancho(), dur = quieto ? 1 : 430 / vel, carrera = quieto ? 1 : CARRERA / vel
      const para = tiro === parada
      // carrerilla y golpeo
      tirador.current?.animate?.([{ transform: `translate(${-w * 0.13}px, ${w * 0.045}px)` }, { transform: 'none' }], { duration: carrera, easing: 'ease-in', fill: 'backwards' })
      if (!quieto) for (let i = 0; i < 4; i++) luego((carrera / 4) * i, () => pose(tirador, i % 2 ? 'corre2' : 'corre1'))
      luego(carrera * 0.94, () => pose(tirador, 'chuta'))
      // si la para, el balón va a los guantes; si no, arriba o abajo
      chutar(tiro, para ? (tiro === 'C' ? -0.355 : -0.38) : alto ? -0.48 : -0.31, dur, carrera, para)
      tirarse(parada, dur * 1.02, carrera + dur * 0.1, para)
      luego(carrera + dur + (quieto ? 0 : 130 / vel), () => {
        pose(tirador, para ? 'lamenta' : 'festeja')
        if (!para && !quieto) tirador.current?.animate?.([{ transform: 'none' }, { transform: `translateY(${-w * 0.055}px)` }, { transform: 'none' }], { duration: 380 / vel, iterations: 2, easing: 'ease-in-out' })
      })
      if (!para) red.current?.animate?.([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], { duration: 420 / vel, delay: carrera + dur * 0.95 })
      else if (!quieto) caja.current?.animate?.([{ transform: 'none' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 220 / vel, delay: carrera + dur })
    },
  }))

  return (
    <div className="pn-escena" ref={caja}>
      <svg className="pn-fondo" viewBox="0 0 360 300" aria-hidden>
        <defs>
          <linearGradient id="pnCielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#070d2b" /><stop offset="1" stopColor="#16245c" /></linearGradient>
          <radialGradient id="pnFoco"><stop offset="0" stopColor="#fff" stopOpacity=".85" /><stop offset=".25" stopColor="#dce8ff" stopOpacity=".3" /><stop offset="1" stopColor="#dce8ff" stopOpacity="0" /></radialGradient>
          <linearGradient id="pnCesped" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f7a45" /><stop offset="1" stopColor="#0f4a2a" /></linearGradient>
          <pattern id="pnGente" width="14" height="11" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="4" r="2.1" fill="#8ea2e6" opacity=".45" /><circle cx="10" cy="3" r="2.1" fill="#f4f6ff" opacity=".28" /><circle cx="6.5" cy="9" r="2.1" fill="#ff8f6b" opacity=".32" />
          </pattern>
          <pattern id="pnRed" width="11" height="11" patternUnits="userSpaceOnUse"><path d="M0 0H11M0 0V11" stroke="#fff" strokeOpacity=".3" strokeWidth=".9" fill="none" /></pattern>
        </defs>
        <rect width="360" height="190" fill="url(#pnCielo)" />
        <rect y="26" width="360" height="118" fill="url(#pnGente)" />
        <circle cx="26" cy="16" r="60" fill="url(#pnFoco)" /><circle cx="334" cy="16" r="60" fill="url(#pnFoco)" />
        <g className="pn-vallas"><rect y="140" width="360" height="24" /></g>
        {[36, 132, 228, 324].map((x) => <text key={x} x={x} y="157" className="pn-valla-t">GUMMI</text>)}
        <rect y="164" width="360" height="136" fill="url(#pnCesped)" />
        <path d="M0 188H360V214H0ZM0 244H360V282H0Z" fill="#fff" opacity=".045" />
        <path d="M0 187H360M10 187L-24 268H384L350 187" stroke="#fff" strokeOpacity=".6" strokeWidth="2" fill="none" />
        <ellipse cx="180" cy="263" rx="8" ry="2.6" fill="#fff" opacity=".85" />
        {/* portería: red, laterales y palos */}
        <path d="M46 62H314L298 78V176H62V78Z" fill="#05092380" />
        <path d="M46 62H314V187H298V176H62V187H46Z" fill="url(#pnRed)" /><rect x="62" y="78" width="236" height="98" fill="url(#pnRed)" />
        <path d="M46 187V62H314V187" stroke="#fff" strokeWidth="5.5" fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M48.5 187V64.5H311.5" stroke="#b9c4e8" strokeWidth="1.2" fill="none" />
      </svg>
      <div className="pn-red" ref={red} />
      <div className={'pn-portero' + (tenue ? ' lejos' : '')} ref={portero}><Muneco p={qp.p} color={qp.color} portero /></div>
      <div className="pn-sombra" ref={sombra} />
      <div className={'pn-balon' + (sinBalon ? ' lejos' : '')} ref={balon} aria-hidden>
        <svg viewBox="0 0 40 40">
          <circle cx="20" cy="20" r="18.5" fill="#fff" stroke="#c4cbe0" />
          <path d="M20 12l7.5 5.5-2.9 8.900h-9.200L12.5 17.500Z" fill="#141a33" />
          <path d="M20 12V3M27.5 17.500L36 14M24.6 26.400L30 34M15.4 26.400L10 34M12.5 17.500L4 14" stroke="#141a33" strokeWidth="1.8" />
          <path d="M15 2.300L20 5.500L25 2.300ZM36.5 11l-2 5.5 3.5 4.500ZM27 36.500l1.5-5 5.5-.500ZM13 36.500l-1.5-5L6 31ZM3.5 11l2 5.500L2 21Z" fill="#141a33" />
        </svg>
      </div>
      {qt && <div className="pn-tirador" ref={tirador}><Muneco p={qt.p} color={qt.color} /></div>}
      {children}
    </div>
  )
})
export default Escena
