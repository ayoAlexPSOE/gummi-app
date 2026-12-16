// Más efectos de carta (en pruebas): holográfico, hielo, estrellas, electricidad, arcoíris,
// galaxia, campeón, focos, balones, diamante y sombra.
// Igual que los demás: capas por detrás o por delante de la carta, sin filtros sobre ella.
// Geometría común de las texturas: lienzo 600×750 con la carta en 142,154–457,595 (.efc-caja).
import { useEffect, useId, useRef, type CSSProperties } from 'react'

// Ids únicos para los degradados y filtros de cada carta: si dos cartas con el mismo efecto
// compartieran id, al quedar una fuera de pantalla la otra podía perder el degradado (se veía roja).
function useK() {
  const u = useId().replace(/:/g, '')
  const k = (n: string) => `${n}-${u}`
  k.url = (n: string) => `url(#${n}-${u})`
  return k
}

// ?v=… obliga al móvil a bajar la versión nueva cuando cambian las imágenes (súbelo al cambiarlas)
export const V_EFECTOS = '8'
const url = (f: string) => `${import.meta.env.BASE_URL}efectos/${f}.webp?v=${V_EFECTOS}`
const mascara = (f: string): CSSProperties => ({ WebkitMaskImage: `url(${url(f)})`, maskImage: `url(${url(f)})` })

// Borde de la carta (todas las cartas tienen el mismo marco), en un lienzo de 420×588
const CONTORNO = 'M2,59 L2,508 L4,519 L11,535 L21,544 L43,553 L72,559 L110,561 L142,567 L176,577 L198,587 L220,587 L248,575 L291,564 L364,556 L388,549 L402,541 L412,527 L417,505 L417,60 L403,58 L385,52 L321,16 L302,7 L281,0 L257,0 L249,9 L243,12 L233,12 L224,7 L217,0 L201,0 L194,7 L184,12 L174,12 L168,9 L160,0 L136,0 L115,7 L91,19 L53,42 L29,54 L11,59 Z'

// Números "aleatorios" fijos (así cada vez se ve igual)
const az = (i: number, s = 1) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x) }

/* ---------- Holográfico: reflejo arcoíris que barre la carta; con el móvil, sigue la inclinación ---------- */
// Holográfico: la carta se inclina en 3D (sola, o con el móvil si se da permiso) y la lámina arcoíris,
// el purpurina y el reflejo de luz se mueven con la inclinación, como una carta holo de verdad.
// Además: aura arcoíris detrás y un borde holográfico que cambia de color.
export function Holo() {
  const k = useK()
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const yo = ref.current
    const el = yo?.closest('.efc-in') as HTMLElement | null
    if (!el) return
    let vivo = true, raf = 0, visible = true, ultimo = 0, tMovil = 0
    let mx = 50, my = 50
    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const mover = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      mx = Math.max(0, Math.min(100, 50 + e.gamma * 1.8))
      my = Math.max(0, Math.min(100, 50 + (e.beta - 45) * 1.4))
      tMovil = performance.now()
    }
    window.addEventListener('deviceorientation', mover)
    const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting })
    io.observe(el)
    const t0 = performance.now()
    const pinta = (ahora: number) => {
      if (!vivo) return
      raf = requestAnimationFrame(pinta)
      if (!visible || document.hidden || ahora - ultimo < 33) return
      ultimo = ahora
      const t = (ahora - t0) / 1000
      let x = mx, y = my
      if (ahora - tMovil > 1500) {   // sin móvil: se balancea sola
        x = quieto ? 35 : 50 + 42 * Math.sin(t * 0.85)
        y = quieto ? 40 : 50 + 30 * Math.sin(t * 0.55 + 1.2)
      }
      el.style.setProperty('--hx', x.toFixed(1) + '%')
      el.style.setProperty('--hy', y.toFixed(1) + '%')
      el.style.setProperty('--hd', (Math.hypot(x - 50, y - 50) / 60).toFixed(3))
      el.style.transform = `perspective(900px) rotateY(${((x - 50) * 0.4).toFixed(2)}deg) rotateX(${(-(y - 50) * 0.32).toFixed(2)}deg)`
    }
    raf = requestAnimationFrame(pinta)
    return () => {
      vivo = false; cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener('deviceorientation', mover)
      el.style.transform = ''; ;['--hx', '--hy', '--hd'].forEach((k) => el.style.removeProperty(k))
    }
  }, [])
  return <>
    <span className="efc-caja efc-halo efc-hl-aura" style={mascara('brillo_carta')} />
    <span className="efc-hl-lamina" style={mascara('mascara_carta')} />
    <span className="efc-hl-purpurina" style={mascara('mascara_carta')} />
    <span className="efc-hl-reflejo" style={mascara('mascara_carta')} />
    <svg ref={ref} className="efc-borde efc-hl-borde" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={k('efc-hl-g')} x1="0" y1="0" x2="1" y2="1">
          {['#ff3d9a', '#ffd23f', '#3dff9a', '#3ddcff', '#9b5cff', '#ff3d9a'].map((c, i) => <stop key={i} offset={i / 5} stopColor={c} />)}
        </linearGradient>
      </defs>
      <path d={CONTORNO} fill="none" stroke={k.url('efc-hl-g')} strokeWidth="5" />
    </svg>
  </>
}
// En iPhone hay que pedir permiso para leer la inclinación (desde un toque del usuario)
export async function pedirInclinacion() {
  const D: any = (window as any).DeviceOrientationEvent
  if (D && typeof D.requestPermission === 'function') { try { await D.requestPermission() } catch { /* no pasa nada */ } }
}

/* ---------- Hielo: escarcha en el borde, vaho frío y copos ---------- */
export function Hielo() {
  return <>
    <img className="efc-caja efc-hielo-niebla" src={url('hielo_niebla')} alt="" aria-hidden="true" />
    <img className="efc-caja efc-hielo-capa" src={url('hielo')} alt="" aria-hidden="true" />
    {Array.from({ length: 12 }, (_, i) => (
      <span key={i} className="efc-copo" style={{ left: `${-25 + az(i) * 150}%`, animationDelay: `-${(az(i, 2) * 6).toFixed(2)}s`, animationDuration: `${(4.5 + az(i, 3) * 3).toFixed(2)}s`, fontSize: `${8 + Math.round(az(i, 4) * 8)}px` }}>❄</span>
    ))}
  </>
}

/* ---------- Órbita: cosas que dan vueltas alrededor de la carta (pasan por delante y por detrás) ---------- */
// Cada objeto lleva una estela (copias que van un poco por detrás, más pequeñas y transparentes)
// y se hace más grande y brillante al pasar por delante y más pequeño y oscuro por detrás.
function Orbita({ n, periodo, clase, estela = 4, retraso = 0.05, inclinacion = 0, children }: {
  n: number; periodo: number; clase: string; estela?: number; retraso?: number; inclinacion?: number; children: (i: number) => any
}) {
  return <>
    {Array.from({ length: n }, (_, i) => Array.from({ length: estela + 1 }, (_, k) => {
      const d = (i * periodo) / n - k * retraso
      return (
        <span key={i + '-' + k} className={'efc-orb ' + clase + (k ? ' estela' : '')} style={{
          animationDuration: `${periodo / 2}s, ${periodo}s`,
          animationDelay: `${-d}s, ${-d}s`,
          ['--k' as any]: k, opacity: k ? 0.5 - k * 0.1 : undefined,
        }}>
          <span className="efc-orb-y" style={{ animationDuration: `${periodo / 2}s`, animationDelay: `${-(d + periodo / 4 - inclinacion * periodo)}s` }}>
            {k ? <span className="efc-orb-fantasma" /> : children(i)}
          </span>
        </span>
      )
    }))}
  </>
}
const Estrella = () => (
  <svg viewBox="0 0 24 24" className="efc-estrella"><path d="M12 1.5l3 7.2 7.8.6-6 5.1 1.9 7.6L12 17.8 5.3 22l1.9-7.6-6-5.1 7.8-.6z" /></svg>
)
// Estrellas: el polvo de estrellas va en FuegoVivo (modo "estrellas"); aquí, destellos grandes delante de la carta
const DESTELLOS: [number, number, number, number][] = [[4, 4, 20, 0], [95, 22, 14, 1.1], [98, 72, 18, 2.3], [6, 90, 13, 3.0], [62, -1, 11, 1.7], [-2, 46, 11, 2.7]]
export const Destellos = () => <>
  {DESTELLOS.map(([x, y, t, r], i) => (
    <svg key={i} className="efc-chispa-estrella" viewBox="-50 -50 100 100" aria-hidden="true"
      style={{ left: x + '%', top: y + '%', width: t + '%', animationDelay: `${r}s` }}>
      <path d="M0 -50 Q2 -2 50 0 Q2 2 0 50 Q-2 2 -50 0 Q-2 -2 0 -50 Z" fill="#fff" />
      <path d="M0 -22 Q1 -1 22 0 Q1 1 0 22 Q-1 1 -22 0 Q-1 -1 0 -22 Z" fill="#fff3c4" transform="rotate(45)" />
    </svg>
  ))}
</>

/* ---------- Electricidad: chispas que corren por el borde ---------- */
export function Electricidad() {
  return <>
    <svg className="efc-borde efc-elec" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <path d={CONTORNO} className="e0" />
      <path d={CONTORNO} className="e1" pathLength="1000" />
      <path d={CONTORNO} className="e2" pathLength="1000" />
      <path d={CONTORNO} className="e3" pathLength="1000" />
      <path d={CONTORNO} className="e4" pathLength="1000" />
    </svg>
    {[1, 2, 3, 4, 5].map((n, i) => (
      <img key={n} className="efc-caja efc-elec-arco" src={url('chispa' + n)} alt="" aria-hidden="true" style={{ animationDelay: `-${(i * 0.52).toFixed(2)}s` }} />
    ))}
  </>
}

/* ---------- Arcoíris: un borde de luz que cambia de color dando la vuelta ---------- */
// El borde arcoíris es un degradado cónico de CSS que gira, recortado con la forma del contorno
// (máscara fija): así no depende de degradados SVG animados, que en iPhone se dejaban de pintar al hacer scroll.
const MASCARA_CONTORNO = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 588' preserveAspectRatio='none'><path d='${CONTORNO}' fill='none' stroke='white' stroke-width='6'/></svg>`)}")`
export function Arcoiris() {
  return <>
    <span className="efc-arco-halo" />
    <span className="efc-caja efc-arco-aura" style={mascara('brillo_carta')}><i /></span>
    <span className="efc-arco-borde" style={{ WebkitMaskImage: MASCARA_CONTORNO, maskImage: MASCARA_CONTORNO }}><i /></span>
    <svg className="efc-borde efc-arco" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <path d={CONTORNO} className="luz" pathLength="1000" />
      <path d={CONTORNO} className="luz dos" pathLength="1000" />
    </svg>
    {Array.from({ length: 6 }, (_, i) => (
      <svg key={i} className="efc-destello4 arco" viewBox="0 0 24 24" aria-hidden="true"
        style={{ left: `${-12 + az(i, 21) * 124}%`, top: `${-8 + az(i, 22) * 116}%`, animationDelay: `-${(az(i, 23) * 3).toFixed(2)}s`, width: `${(3.5 + az(i, 24) * 3.5).toFixed(1)}cqw`, ['--tono' as any]: `${Math.round(az(i, 25) * 360)}deg` }}>
        <path d="M12 0 C13 9 15 11 24 12 C15 13 13 15 12 24 C11 15 9 13 0 12 C9 11 11 9 12 0Z" />
      </svg>
    ))}
  </>
}

/* ---------- Galaxia: nebulosa que gira despacio detrás y alguna estrella fugaz ---------- */
export function Galaxia() {
  return <>
    <img className="efc-caja efc-galaxia-capa" src={url('galaxia')} alt="" aria-hidden="true" />
    <img className="efc-caja efc-galaxia-capa dos" src={url('galaxia')} alt="" aria-hidden="true" />
    <img className="efc-caja efc-galaxia-borde" src={url('galaxia_borde')} alt="" aria-hidden="true" />
    {Array.from({ length: 14 }, (_, i) => (
      <span key={i} className="efc-titila" style={{ left: `${-14 + az(i, 31) * 128}%`, top: `${-10 + az(i, 32) * 120}%`, animationDelay: `-${(az(i, 33) * 2.5).toFixed(2)}s` }} />
    ))}
    <span className="efc-fugaz" />
    <span className="efc-fugaz dos" />
  </>
}

/* ---------- Campeón: confeti cayendo y brillo dorado ---------- */
const CONFETI = ['#ffd23f', '#ffffff', '#3ddcff', '#ff4f8b', '#4fd18b', '#ffb03b']
// Corona de laurel dorada alrededor de la parte de abajo de la carta (hojas a lo largo de una curva)
const LAUREL = (() => {
  const hojas: { x: number; y: number; r: number; s: number }[] = []
  const P = (t: number) => {   // curva de abajo-centro a media altura por la izquierda
    const x0 = 196, y0 = 600, cx = -10, cy = 590, x1 = 26, y1 = 440, u = 1 - t
    return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]
  }
  for (let i = 0; i < 7; i++) {
    const t = 0.08 + i * 0.13, [x, y] = P(t), [x2, y2] = P(t + 0.01)
    const ang = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI
    const s = 1.5 - i * 0.07
    hojas.push({ x, y, r: ang - 38, s }, { x, y, r: ang + 38, s })
  }
  const [xf, yf] = P(1)
  return { hojas, rama: `M196 600 Q-10 590 26 440`, punta: [xf, yf] }
})()
const Laurel = () => {
  const k = useK()
  return (
  <svg className="efc-borde efc-laurel" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id={k('efc-laurel-g')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff1b0" /><stop offset=".45" stopColor="#f2c14e" /><stop offset="1" stopColor="#a86b12" /></linearGradient>
    </defs>
    {[0, 1].map((lado) => (
      <g key={lado} transform={lado ? 'translate(420 0) scale(-1 1)' : undefined}>
        <path d={LAUREL.rama} fill="none" stroke="#b07a1a" strokeWidth="3" />
        {LAUREL.hojas.map((h, i) => (
          <path key={i} transform={`translate(${h.x.toFixed(1)} ${h.y.toFixed(1)}) rotate(${h.r.toFixed(1)}) scale(${h.s.toFixed(2)})`}
            d="M0 0 C6 -7 20 -8 30 0 C20 8 6 7 0 0 Z" fill={k.url('efc-laurel-g')} stroke="#8a5a0e" strokeWidth="1" />
        ))}
        <circle cx="196" cy="600" r="7" fill={k.url('efc-laurel-g')} stroke="#8a5a0e" />
      </g>
    ))}
  </svg>
) }
export function Campeon() {
  return <>
    <span className="efc-gloria" />
    <span className="efc-caja efc-halo efc-halo-oro" style={mascara('brillo_carta')} />
    {[[18, 6, 0], [86, 14, 1.3], [50, -10, 2.4]].map(([x, y, r], i) => (
      <span key={'f' + i} className="efc-fuegoart" style={{ left: x + '%', top: y + '%', animationDelay: `-${r}s`, ['--c' as any]: ['#ffd23f', '#ff4f8b', '#3ddcff'][i] }}>
        {Array.from({ length: 12 }, (_, k) => <i key={k} style={{ rotate: `${k * 30}deg` }} />)}
      </span>
    ))}
    <Laurel />
    {Array.from({ length: 16 }, (_, i) => (
      <span key={i} className="efc-confeti" style={{
        left: `${-20 + az(i, 5) * 140}%`, background: CONFETI[i % CONFETI.length],
        animationDelay: `-${(az(i, 6) * 4).toFixed(2)}s`, animationDuration: `${(3 + az(i, 7) * 2.5).toFixed(2)}s`,
        ['--giro' as any]: `${Math.round(360 + az(i, 8) * 720)}deg`, ['--va' as any]: `${Math.round(-20 + az(i, 9) * 40)}px`,
      }} />
    ))}
  </>
}

/* ---------- Focos de estadio: dos haces de luz que barren por detrás ---------- */
export function Focos() {
  return <>
    <span className="efc-foco izq" />
    <span className="efc-foco der" />
  </>
}

/* ---------- Diamante: destellos que saltan por el borde ---------- */
const PUNTOS = [[2, 10], [98, 10], [50, 1], [2, 50], [98, 50], [10, 92], [90, 92], [50, 99], [25, 3], [75, 3], [0, 75], [100, 75]]
export function Diamante() {
  return <>
    <span className="efc-caja efc-halo efc-halo-hielo" style={mascara('brillo_carta')} />
    <span className="efc-prisma" style={mascara('mascara_carta')} />
    {[[2, 10, 0], [98, 50, 1.1], [50, 99, 2.2]].map(([x, y, r], i) => (
      <span key={'l' + i} className="efc-flare" style={{ left: x + '%', top: y + '%', animationDelay: `-${r}s` }}><i /><i /></span>
    ))}
    {PUNTOS.map(([x, y], i) => (
      <svg key={i} className="efc-destello4" viewBox="0 0 24 24" aria-hidden="true"
        style={{ left: x + '%', top: y + '%', animationDelay: `-${(az(i, 11) * 3).toFixed(2)}s`, width: `${(5 + az(i, 12) * 5).toFixed(1)}cqw` }}>
        <path d="M12 0 C13 9 15 11 24 12 C15 13 13 15 12 24 C11 15 9 13 0 12 C9 11 11 9 12 0Z" />
      </svg>
    ))}
  </>
}

/* ---------- Sombra: humo oscuro (las capas del aura, en negro y morado) y ojos rojos ---------- */
export function Ojos() {
  return <>
    <span className="efc-sombra-borde" style={mascara('mascara_carta')} />
    <span className="efc-sombra-pulso" />
    {[[-26, 22, 0, 1], [108, 44, 1.6, .8], [10, -16, 3.1, .9], [-20, 78, 2.3, .7], [96, -6, 4.2, .75]].map(([x, y, r, t], i) => (
      <span key={i} className="efc-ojos" style={{ left: x + '%', top: y + '%', animationDelay: `-${r}s`, scale: String(t) }}><i /><i /></span>
    ))}
    {Array.from({ length: 10 }, (_, i) => (
      <span key={'b' + i} className="efc-brasa roja" style={{ left: `${-10 + az(i, 41) * 120}%`, animationDelay: `-${(az(i, 42) * 3).toFixed(2)}s`, animationDuration: `${(2.4 + az(i, 43) * 1.6).toFixed(2)}s` }} />
    ))}
  </>
}

/* ---------- Fe judía: estrella de David de luz, bandera de Israel ondeando, menorá encendida y estrellas doradas cayendo ---------- */
const triangulos = (cx: number, cy: number, r: number) => {
  const p = (a: number) => `${(cx + r * Math.cos((a * Math.PI) / 180)).toFixed(1)},${(cy + r * Math.sin((a * Math.PI) / 180)).toFixed(1)}`
  return [`M${p(-90)} L${p(30)} L${p(150)} Z`, `M${p(90)} L${p(210)} L${p(330)} Z`]
}
const Magen = ({ className, color = '#0038b8', grosor = 6 }: { className?: string; color?: string; grosor?: number }) => (
  <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
    {triangulos(50, 50, 42).map((d, i) => <path key={i} d={d} fill="none" stroke={color} strokeWidth={grosor} strokeLinejoin="miter" />)}
  </svg>
)
// Estrella de David dorada (dos triángulos entrelazados con relieve y un destello)
const MagenOro = () => {
  const k = useK()
  return (
  <svg viewBox="0 0 100 100" className="efc-magen-oro" aria-hidden="true">
    <defs>
      <linearGradient id={k('efc-oro-s')} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff1a8" /><stop offset=".35" stopColor="#f2c14e" /><stop offset=".65" stopColor="#b9791a" /><stop offset="1" stopColor="#f7d774" />
      </linearGradient>
    </defs>
    {triangulos(50, 52, 44).map((d, i) => <path key={i} d={d} fill="none" stroke={k.url('efc-oro-s')} strokeWidth="9" strokeLinejoin="miter" />)}
    {triangulos(50, 52, 44).map((d, i) => <path key={'l' + i} d={d} fill="none" stroke="#8a5a0e" strokeWidth="1.4" opacity=".55" />)}
    <path d="M28 41 l2.5 -6 2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5z" fill="#fff" className="efc-guino" />
  </svg>
) }
const BanderaIsrael = () => {
  const k = useK()
  return (
  <svg viewBox="0 0 220 160" className="efc-bandera-svg" aria-hidden="true">
    <defs>
      <linearGradient id={k('efc-ondas')} x1="0" x2="1">
        <stop offset="0" stopColor="#000" stopOpacity=".18" /><stop offset=".25" stopColor="#fff" stopOpacity=".15" />
        <stop offset=".5" stopColor="#000" stopOpacity=".16" /><stop offset=".75" stopColor="#fff" stopOpacity=".14" /><stop offset="1" stopColor="#000" stopOpacity=".18" />
        <animateTransform attributeName="gradientTransform" type="translate" from="-1 0" to="1 0" dur="2.2s" repeatCount="indefinite" />
      </linearGradient>
    </defs>
    <rect width="220" height="160" fill="#fff" />
    <rect y="15" width="220" height="25" fill="#0038b8" />
    <rect y="120" width="220" height="25" fill="#0038b8" />
    {triangulos(110, 80, 31).map((d, i) => <path key={i} d={d} fill="none" stroke="#0038b8" strokeWidth="5.5" />)}
    <rect width="220" height="160" fill={k.url('efc-ondas')} />
  </svg>
) }
const Menora = () => {
  const k = useK()
  return (
  <svg viewBox="0 0 140 120" className="efc-menora-svg" aria-hidden="true">
    <g fill="none" stroke={k.url('efc-oro-m')} strokeWidth="4.5" strokeLinecap="round">
      <defs><linearGradient id={k('efc-oro-m')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff2b3" /><stop offset="1" stopColor="#d49a1e" /></linearGradient></defs>
      <path d="M70 40 V100" />
      {[20, 40, 60].map((r) => <path key={r} d={`M${70 - r} 40 Q${70 - r} ${40 + r * 1.05} 70 ${40 + r * 1.05} Q${70 + r} ${40 + r * 1.05} ${70 + r} 40`} />)}
      <path d="M50 112 H90 M58 104 H82" />
    </g>
    {[10, 30, 50, 70, 90, 110, 130].map((x, i) => (
      <g key={x}>
        <rect x={x - 5} y="36" width="10" height="5" rx="1.5" fill="#e8b84a" />
        <ellipse className="efc-llamita" cx={x} cy="28" rx="3.6" ry="8" fill={k.url('efc-llama-g')} style={{ animationDelay: `-${(i * 0.17).toFixed(2)}s` }} />
      </g>
    ))}
    <defs><radialGradient id={k('efc-llama-g')} cx="50%" cy="70%" r="60%"><stop offset="0" stopColor="#fff" /><stop offset=".45" stopColor="#ffd34d" /><stop offset="1" stopColor="#ff7a1a" stopOpacity="0" /></radialGradient></defs>
  </svg>
) }
export function FeJudia() {
  return <>
    <span className="efc-caja efc-halo efc-halo-judia" style={mascara('brillo_carta')} />
    <Magen className="efc-magen-grande" color="#5fa0ff" grosor={3.2} />
    <Magen className="efc-magen-grande dos" color="#ffffff" grosor={1.2} />
    <span className="efc-banderin"><span className="efc-mastil" /><BanderaIsrael /></span>
    <span className="efc-menora"><Menora /></span>
    {Array.from({ length: 12 }, (_, i) => (
      <span key={'c' + i} className="efc-magen-cae" style={{
        left: `${-14 + az(i, 51) * 128}%`, animationDelay: `-${(az(i, 52) * 6).toFixed(2)}s`,
        animationDuration: `${(4.5 + az(i, 53) * 3).toFixed(2)}s`, width: `${(5 + az(i, 54) * 4).toFixed(1)}cqw`,
        ['--giro' as any]: `${Math.round(-90 + az(i, 55) * 180)}deg`,
      }}><MagenOro /></span>
    ))}
  </>
}

/* ---------- Fe cristiana: cruz de luz, rayos de gloria, aureola, paloma y luz dorada que cae ---------- */
export function FeCristiana() {
  const k = useK()
  return <>
    <span className="efc-rayos-luz" />
    <span className="efc-caja efc-halo efc-halo-cristiana" style={mascara('brillo_carta')} />
    <svg className="efc-cruz" viewBox="0 0 100 140" aria-hidden="true">
      <defs>
        <linearGradient id={k('efc-cruz-g')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fffbe6" /><stop offset=".5" stopColor="#ffe08a" /><stop offset="1" stopColor="#e8a92a" /></linearGradient>
        <filter id={k('efc-cruz-f')} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" /></filter>
      </defs>
      <path d="M42 0 H58 V38 H100 V54 H58 V140 H42 V54 H0 V38 H42 Z" fill="#fff3c4" filter={k.url('efc-cruz-f')} opacity=".9" />
      <path d="M44.5 3 H55.5 V40.5 H97 V51.5 H55.5 V137 H44.5 V51.5 H3 V40.5 H44.5 Z" fill={k.url('efc-cruz-g')} />
    </svg>
    <span className="efc-aureola" />
    <span className="efc-paloma">🕊️</span>
    {Array.from({ length: 14 }, (_, i) => (
      <span key={i} className="efc-bendicion" style={{ left: `${-12 + az(i, 61) * 124}%`, animationDelay: `-${(az(i, 62) * 5).toFixed(2)}s`, animationDuration: `${(4 + az(i, 63) * 2.5).toFixed(2)}s` }} />
    ))}
  </>
}

/* ---------- Navidad: guirnalda de luces, nieve acumulada arriba, gorro, acebo, brillo navideño y nieve cayendo ---------- */
const COLORES_LUCES = ['#ff3b3b', '#ffd23f', '#3ddc84', '#3d9bff']
// Nieve encima de la carta: sigue el borde de arriba (puntos del contorno con y pequeña), con bultos
const PUNTOS_CONTORNO = CONTORNO.replace(/[MZ]/g, '').trim().split(' L').map((p) => p.split(',').map(Number) as [number, number])
const BORDE_ARRIBA = PUNTOS_CONTORNO.filter(([, y]) => y <= 62).sort((a, b) => a[0] - b[0])
// Capa de nieve: curva suave apoyada en el borde de arriba, más gorda en el centro y fina en las puntas,
// con montoncitos redondeados (sin picos) y algún carámbano pequeño colgando
const yBorde = (x: number) => {
  const p = BORDE_ARRIBA
  for (let i = 0; i < p.length - 1; i++) if (x >= p[i][0] && x <= p[i + 1][0]) {
    const t = (x - p[i][0]) / Math.max(1e-6, p[i + 1][0] - p[i][0]); return p[i][1] + (p[i + 1][1] - p[i][1]) * t
  }
  return x < p[0][0] ? p[0][1] : p[p.length - 1][1]
}
const suave = (pts: [number, number][]) => {
  // Catmull-Rom → curvas de Bézier
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}
// La nieve rellena las muescas del borde (se apoya en la "envolvente" del borde, no en cada pico)
const yEnv = (x: number) => { let m = Infinity; for (let dx = -34; dx <= 34; dx += 2) m = Math.min(m, yBorde(Math.max(0, Math.min(420, x + dx)))); return m }
// Goterones de nieve que caen por la cara de la carta: [x centro, ancho, largo]
const GOTERONES: [number, number, number][] = [[34, 16, 22], [70, 22, 44], [112, 14, 18], [150, 26, 58], [196, 16, 26],
  [238, 20, 40], [282, 14, 16], [318, 24, 50], [360, 16, 28], [392, 12, 14]]
const yBase = (x: number) => Math.max(yBorde(x), yEnv(x))
const NIEVE_ARRIBA = (() => {
  const xs: number[] = []
  for (let x = 6; x <= 414; x += 6) xs.push(x)
  const base = xs.map((x) => yEnv(x))
  const arriba = xs.map((x, i) => {
    const t = (x - 6) / 408, punta = Math.sin(Math.PI * t) ** 0.5
    const pendiente = Math.abs((base[Math.min(i + 1, base.length - 1)] - base[Math.max(i - 1, 0)]) / 12)
    const plano = Math.max(0.25, 1 - pendiente * 1.4)
    const bultos = 0.7 + 0.3 * Math.sin(t * Math.PI * 6 + 0.8)
    return [x, base[i] - (5 + 13 * punta * plano * bultos)] as [number, number]
  })
  const xb: number[] = []
  for (let x = 414; x >= 6; x -= 2) xb.push(x)
  const abajo = xb.map((x) => [x, yBase(x) + 9 * Math.sin(Math.PI * (x - 6) / 408) ** 0.4] as [number, number])
  return suave(arriba) + ' L' + suave(abajo).slice(1) + ' Z'
})()
// Cada goterón es una gota con forma de lágrima alargada; el filtro "gooey" los funde suavemente con la capa
const GOTAS = GOTERONES.map(([c, w, l]) => {
  const r = w * 0.55, y0 = yBase(c) + 4, y1 = y0 + 4 + l * 0.8 - r
  return { d: `M${c - r * 0.8},${y0} C${c - r * 0.8},${y1 - r} ${c - r},${y1 - r * 0.4} ${c - r},${y1} A${r},${r} 0 0 0 ${c + r},${y1} C${c + r},${y1 - r * 0.4} ${c + r * 0.8},${y1 - r} ${c + r * 0.8},${y0} Z`, bx: c - r * 0.35, by: y1 + r * 0.15, br: Math.max(1.6, r * 0.3) }
})
const Acebo = () => (
  <svg viewBox="0 0 80 60" className="efc-acebo" aria-hidden="true">
    {[[-28, '#1e7a3a'], [18, '#239044'], [-4, '#1a6b33']].map(([r, c], i) => (
      <path key={i} transform={`rotate(${r} 40 34)`} fill={c as string} stroke="#0f4a22" strokeWidth="1"
        d="M40 34 C34 30 30 24 18 24 C22 20 20 16 16 12 C22 14 26 12 28 8 C30 14 36 14 40 12 C38 18 42 22 40 34 Z" />
    ))}
    {[[38, 34], [46, 36], [41, 41]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="5" fill="#d62828" /><circle cx={x - 1.5} cy={y - 1.8} r="1.4" fill="#fff" opacity=".8" /></g>)}
  </svg>
)
export function Navidad() {
  const k = useK()
  return <>
    <span className="efc-caja efc-halo efc-halo-navidad" style={mascara('brillo_carta')} />
    <svg className="efc-borde efc-luces" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <path d={CONTORNO} className="cable" />
      {COLORES_LUCES.map((c, i) => (
        <path key={c} d={CONTORNO} pathLength="1000" className="bombilla" stroke={c}
          style={{ strokeDashoffset: -i * 12.5, animationDelay: `-${(i * 0.35).toFixed(2)}s`, ['--c' as any]: c }} />
      ))}
      {COLORES_LUCES.map((c, i) => (
        <path key={'b' + c} d={CONTORNO} pathLength="1000" className="reflejo"
          style={{ strokeDashoffset: -i * 12.5 + 1, animationDelay: `-${(i * 0.35).toFixed(2)}s` }} />
      ))}
    </svg>
    <svg className="efc-borde efc-nieve-arriba" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={k('efc-nieve-g')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#f4f8ff" /><stop offset="1" stopColor="#dfeafa" /></linearGradient>
        <filter id={k('efc-nieve-goo')} x="-5%" y="-20%" width="110%" height="140%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="b" />
          <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="goo" />
          <feGaussianBlur in="goo" stdDeviation=".7" result="suave" />
          <feOffset in="suave" dy="-4" result="arr" />
          <feComposite in="suave" in2="arr" operator="out" result="borde" />
          <feGaussianBlur in="borde" stdDeviation="1.6" result="bordeb" />
          <feFlood floodColor="#9dbbe6" floodOpacity=".8" />
          <feComposite in2="bordeb" operator="in" result="sombra" />
          <feComposite in="sombra" in2="suave" operator="in" result="sombra2" />
          <feMerge><feMergeNode in="suave" /><feMergeNode in="sombra2" /></feMerge>
        </filter>
      </defs>
      <g filter={k.url('efc-nieve-goo')} fill="#f7faff">
        <path d={NIEVE_ARRIBA} />
        {GOTAS.map((g, i) => <path key={i} d={g.d} />)}
      </g>
      {GOTAS.map((g, i) => <ellipse key={i} cx={g.bx} cy={g.by} rx={g.br} ry={g.br * 1.5} fill="#fff" opacity=".9" />)}
    </svg>
    <svg className="efc-gorro" viewBox="0 0 124 70" aria-hidden="true">
      <g stroke="#141414" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <path d="M10 46 C20 22 36 4 56 4 C76 4 92 18 100 30 C104 36 106 40 106 44 C98 42 90 36 80 30 C76 36 73 42 72 48 Z" fill="#f40d0d" />
        <path d="M80 30 C90 33 99 40 107 44 C100 38 92 32 84 28 Z" fill="#b90b12" stroke="none" />
        <path d="M74 22 C80 25 86 28 92 33" fill="none" stroke="#b90b12" strokeWidth="2.2" />
        <path d="M4 50 C6 46 10 45 14 46 L20 42 L24 46 L34 43 L38 46 L48 42 L54 46 L62 44 L66 47 L74 46 C78 50 78 60 74 64 C54 60 30 61 8 68 C3 64 2 56 4 50 Z" fill="#fff" />
        <path d="M8 64 C30 57 54 56 74 60 C73 62 74 63 74 64 C54 60 30 61 8 68 Z" fill="#e4e4e4" stroke="none" />
        <path d="M119.8 50.0 L117.0 52.0 L117.9 54.8 L115.2 55.7 L115.4 59.2 L112.0 58.3 L110.4 60.7 L108.0 59.2 L105.4 61.5 L104.0 58.3 L101.1 58.6 L100.8 55.7 L97.4 55.1 L99.0 52.0 L97.0 50.0 L99.0 48.0 L97.4 44.9 L100.8 44.3 L101.1 41.4 L104.0 41.7 L105.4 38.5 L108.0 40.8 L110.4 39.3 L112.0 41.7 L115.4 40.8 L115.2 44.3 L117.9 45.2 L117.0 48.0 Z" fill="#fff" />
      </g>
      <path d="M101 52 C103 57 108 59 113 57" fill="none" stroke="#d6d6d6" strokeWidth="2" strokeLinecap="round" />
    </svg>
    <span className="efc-acebo-pos"><Acebo /></span>
    {Array.from({ length: 22 }, (_, i) => (
      i % 4 === 0
        ? <span key={i} className="efc-copo navideno" style={{ left: `${-18 + az(i, 71) * 136}%`, animationDelay: `-${(az(i, 72) * 6).toFixed(2)}s`, animationDuration: `${(5 + az(i, 73) * 3).toFixed(2)}s` }}>❄</span>
        : <span key={i} className="efc-nieve" style={{ left: `${-18 + az(i, 71) * 136}%`, animationDelay: `-${(az(i, 72) * 6).toFixed(2)}s`, animationDuration: `${(5 + az(i, 73) * 3).toFixed(2)}s`, width: `${(1 + az(i, 74) * 1.6).toFixed(1)}cqw` }} />
    ))}
  </>
}

/* ---------- Halloween: niebla morada, calabaza que brilla, murciélagos y una araña colgando ---------- */
const Calabaza = () => {
  const k = useK()
  return (
  <svg viewBox="0 0 100 90" className="efc-calabaza" aria-hidden="true">
    <defs>
      <radialGradient id={k('efc-cal-g')} cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#ffb347" /><stop offset=".6" stopColor="#f07812" /><stop offset="1" stopColor="#a8440a" /></radialGradient>
      <radialGradient id={k('efc-cal-luz')} cx="50%" cy="55%" r="50%"><stop offset="0" stopColor="#fff6a0" /><stop offset=".5" stopColor="#ffd23f" /><stop offset="1" stopColor="#ff8a00" /></radialGradient>
    </defs>
    <path d="M48 14 C46 6 50 2 56 1 C55 5 53 9 53 15 Z" fill="#4b6b1f" stroke="#2c4210" strokeWidth="1.5" />
    <g stroke="#7a3008" strokeWidth="1.5" fill={k.url('efc-cal-g')}>
      <ellipse cx="28" cy="52" rx="24" ry="33" /><ellipse cx="72" cy="52" rx="24" ry="33" /><ellipse cx="50" cy="52" rx="26" ry="36" />
    </g>
    <g className="cara" fill={k.url('efc-cal-luz')}>
      <path d="M30 42 L40 30 L46 44 Z" /><path d="M70 42 L60 30 L54 44 Z" /><path d="M47 52 L50 46 L53 52 Z" />
      <path d="M24 60 C34 74 66 74 76 60 L70 62 L66 58 L60 64 L54 60 L50 66 L46 60 L40 64 L34 58 L30 62 Z" />
    </g>
  </svg>
) }
const Murcielago = () => (
  <svg viewBox="-30 -14 60 28" className="efc-murci-svg" aria-hidden="true">
    <path className="ala izq" d="M-3 0 C-10 -10 -20 -12 -29 -6 C-24 -4 -22 0 -24 4 C-20 1 -16 2 -14 6 C-12 2 -8 2 -3 4 Z" />
    <path className="ala der" d="M3 0 C10 -10 20 -12 29 -6 C24 -4 22 0 24 4 C20 1 16 2 14 6 C12 2 8 2 3 4 Z" />
    <path d="M-4 -2 L-4 -7 L-1 -4 L1 -4 L4 -7 L4 -2 C5 3 3 7 0 8 C-3 7 -5 3 -4 -2 Z" />
    <circle cx="-1.6" cy="-2" r=".9" fill="#ff3b3b" /><circle cx="1.6" cy="-2" r=".9" fill="#ff3b3b" />
  </svg>
)
const VUELOS: [number, number, number, number][] = [[0, 8, 7, 0], [1, 30, 9, 2.2], [0, 62, 8, 4.1], [1, 84, 10, 1.3]]   // [sentido, altura %, duración, retraso]
export function Halloween() {
  return <>
    <span className="efc-caja efc-halo efc-halo-halloween" style={mascara('brillo_carta')} />
    <span className="efc-niebla-hw" />
    <span className="efc-niebla-hw n2" />
    {VUELOS.map(([sentido, y, d, r], i) => (
      <span key={i} className={'efc-murci' + (sentido ? ' vuelta' : '')} style={{ top: y + '%', animationDuration: d + 's', animationDelay: `-${r}s`, zIndex: i % 2 ? 3 : -1 }}>
        <span className="sube" style={{ animationDelay: `-${r}s` }}><Murcielago /></span>
      </span>
    ))}
    <span className="efc-arana">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <g stroke="#111" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M14 18 L4 10 L2 2 M14 21 L2 20 L0 26 M15 24 L5 30 L4 38 M17 26 L12 36" />
          <path d="M26 18 L36 10 L38 2 M26 21 L38 20 L40 26 M25 24 L35 30 L36 38 M23 26 L28 36" />
        </g>
        <ellipse cx="20" cy="22" rx="8" ry="9" fill="#151515" /><circle cx="20" cy="12" r="5" fill="#151515" />
        <circle cx="18" cy="11" r="1.2" fill="#ff3b3b" /><circle cx="22" cy="11" r="1.2" fill="#ff3b3b" />
      </svg>
    </span>
    <span className="efc-calabaza-pos"><Calabaza /></span>
  </>
}

/* ---------- Alas: dos alas de ángel detrás de la carta que aletean, plumas que caen y luz ---------- */
// Lienzo .efc-caja (600×750): la carta va de x 142–458 y de y 154–596. Las alas nacen detrás, a la altura de los hombros.
const ALA = (() => {
  // "hueso" del ala: del hombro (detrás de la carta) sube hacia fuera hasta la punta
  const H = [[235, 290], [175, 175], [120, 95], [78, 18]] as const
  const B = (t: number) => {   // Bézier cúbica
    const u = 1 - t
    return [0, 1].map((j) => u * u * u * H[0][j] + 3 * u * u * t * H[1][j] + 3 * u * t * t * H[2][j] + t * t * t * H[3][j]) as [number, number]
  }
  const pluma = (x0: number, y0: number, angDeg: number, L: number, w: number) => {
    const a = angDeg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux
    const P = (p: number, q: number) => `${(x0 + ux * p + nx * q).toFixed(1)} ${(y0 + uy * p + ny * q).toFixed(1)}`
    return `M${P(0, -w * 0.5)} C${P(L * 0.4, -w)} ${P(L * 0.85, -w * 0.6)} ${P(L, 0)} C${P(L * 0.8, w * 0.55)} ${P(L * 0.4, w * 0.75)} ${P(0, w * 0.5)} Z`
  }
  const plumas: { d: string; capa: number }[] = []
  // primarias y secundarias: cuelgan del hueso; cerca de la punta apuntan hacia fuera, cerca del hombro hacia abajo
  const filas = [
    { n: 15, L0: 110, L1: 175, w: 22, capa: 0, a0: 105, a1: 185 },
    { n: 13, L0: 80, L1: 115, w: 22, capa: 1, a0: 112, a1: 180 },
    { n: 11, L0: 45, L1: 65, w: 22, capa: 2, a0: 120, a1: 175 },
  ]
  for (const f of filas) for (let i = 0; i < f.n; i++) {
    const t = 0.04 + 0.94 * (i / (f.n - 1))
    const [x, y] = B(t)
    const L = f.L0 + (f.L1 - f.L0) * Math.pow(t, 1.3)
    plumas.push({ capa: f.capa, d: pluma(x, y, f.a0 + (f.a1 - f.a0) * Math.pow(t, 1.15), L, f.w) })
  }
  const hueso = `M${H[0][0]} ${H[0][1]} C${H[1][0]} ${H[1][1]} ${H[2][0]} ${H[2][1]} ${H[3][0]} ${H[3][1]}`
  return { raiz: H[0] as unknown as [number, number], plumas, hueso }
})()
export function Alas() {
  const k = useK()
  const ala = (lado: 0 | 1) => (
    <g key={lado} transform={lado ? 'translate(600 0) scale(-1 1)' : undefined}>
      <g className="efc-ala" style={{ transformOrigin: `${ALA.raiz[0]}px ${ALA.raiz[1]}px` }}>
        {ALA.plumas.map((p, i) => (
          <path key={i} d={p.d} fill={k.url('efc-pluma-g')} stroke="#a9bddc" strokeWidth="1.1" />
        ))}
        <path d={ALA.hueso} fill="none" stroke="#ffffff" strokeWidth="16" strokeLinecap="round" />
        <path d={ALA.hueso} fill="none" stroke="#e4edfb" strokeWidth="8" strokeLinecap="round" transform="translate(0 4)" />
      </g>
    </g>
  )
  return <>
    <span className="efc-caja efc-halo efc-alas-luz" style={mascara('brillo_carta')} />
    <svg className="efc-caja efc-alas-capa" viewBox="0 0 600 750" aria-hidden="true">
      <defs>
        <linearGradient id={k('efc-pluma-g')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".6" stopColor="#eef4ff" /><stop offset="1" stopColor="#c9d8f2" />
        </linearGradient>
      </defs>
      {ala(0)}{ala(1)}
    </svg>
    {Array.from({ length: 6 }, (_, i) => (
      <svg key={i} className="efc-pluma-cae" viewBox="0 0 20 50" aria-hidden="true"
        style={{ left: `${-8 + az(i, 31) * 116}%`, animationDelay: `-${(az(i, 32) * 6).toFixed(2)}s`, animationDuration: `${(5 + az(i, 33) * 3).toFixed(1)}s` }}>
        <path d="M10 2 C17 14 17 34 10 48 C3 34 3 14 10 2 Z" fill="#fff" stroke="#b8c8e6" strokeWidth="1" />
        <path d="M10 6 L10 48" stroke="#b8c8e6" strokeWidth="1" />
      </svg>
    ))}
  </>
}

/* ---------- Oro líquido: oro fundido que gotea por la carta, con brillo metálico y gotas que caen ---------- */
export function OroLiquido() {
  const k = useK()
  return <>
    <span className="efc-caja efc-halo efc-oro-halo" style={mascara('brillo_carta')} />
    <svg className="efc-borde efc-oroliq-capa" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={k('efc-oro-g')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1a8" /><stop offset=".04" stopColor="#ffd34d" /><stop offset=".09" stopColor="#c98a12" /><stop offset=".14" stopColor="#ffcf4a" /><stop offset=".2" stopColor="#8a5a0a" />
        </linearGradient>
        <filter id={k('efc-oro-f')} x="-5%" y="-20%" width="110%" height="140%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="b" />
          <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="goo" />
          <feGaussianBlur in="goo" stdDeviation=".6" result="suave" />
          <feGaussianBlur in="suave" stdDeviation="3" result="relieve" />
          <feSpecularLighting in="relieve" surfaceScale="6" specularConstant="1.1" specularExponent="22" lightingColor="#fffbe6" result="esp">
            <feDistantLight azimuth="235" elevation="48" />
          </feSpecularLighting>
          <feComposite in="esp" in2="suave" operator="in" result="esp2" />
          <feComposite in="suave" in2="esp2" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" />
        </filter>
      </defs>
      <g filter={k.url('efc-oro-f')} fill={k.url('efc-oro-g')}>
        <path d={NIEVE_ARRIBA} />
        {GOTAS.map((g, i) => <path key={i} d={g.d} />)}
      </g>
    </svg>
    {GOTAS.filter((_, i) => i % 2 === 0).map((g, i) => (
      <span key={i} className="efc-oro-gota" style={{ left: `${(g.bx / 420) * 100 + 1}%`, top: `${(g.by / 588) * 100}%`, animationDelay: `-${(az(i, 41) * 3).toFixed(2)}s`, animationDuration: `${(2.2 + az(i, 42) * 1.6).toFixed(1)}s` }} />
    ))}
  </>
}

/* ---------- Lava: como el oro líquido, pero lava fundida que gotea por la carta, con costra, brillo y brasas ---------- */
export function LavaGotea() {
  const k = useK()
  return <>
    <span className="efc-caja efc-halo efc-lava-halo" style={mascara('brillo_carta')} />
    <svg className="efc-borde efc-lavag-capa" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={k('efc-lava-g')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a0c02" /><stop offset=".03" stopColor="#ff3d00" /><stop offset=".07" stopColor="#ff9a1f" />
          <stop offset=".11" stopColor="#ff4d00" /><stop offset=".16" stopColor="#b8180a" /><stop offset=".2" stopColor="#ff7a12" />
        </linearGradient>
        <filter id={k('efc-lava-f')} x="-5%" y="-20%" width="110%" height="140%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="b" />
          <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="goo" />
          <feGaussianBlur in="goo" stdDeviation=".6" result="suave" />
          {/* costra oscura a manchas por encima de la lava */}
          <feTurbulence type="fractalNoise" baseFrequency=".03 .05" numOctaves="2" seed="7" result="ruido" />
          <feColorMatrix in="ruido" type="matrix" values="0 0 0 0 .22  0 0 0 0 .04  0 0 0 0 .01  0 0 0 -16 6.1" result="costra0" />
          <feComposite in="costra0" in2="suave" operator="in" result="costra" />
          <feGaussianBlur in="suave" stdDeviation="3" result="relieve" />
          <feSpecularLighting in="relieve" surfaceScale="5" specularConstant=".8" specularExponent="18" lightingColor="#ffc070" result="esp">
            <feDistantLight azimuth="235" elevation="50" />
          </feSpecularLighting>
          <feComposite in="esp" in2="suave" operator="in" result="esp2" />
          <feComposite in="suave" in2="esp2" operator="arithmetic" k1="0" k2="1" k3=".7" k4="0" result="brillo" />
          <feMerge><feMergeNode in="brillo" /><feMergeNode in="costra" /></feMerge>
        </filter>
      </defs>
      <g filter={k.url('efc-lava-f')} fill={k.url('efc-lava-g')}>
        <path d={NIEVE_ARRIBA} />
        {GOTAS.map((g, i) => <path key={i} d={g.d} />)}
      </g>
    </svg>
    {GOTAS.filter((_, i) => i % 2 === 1).map((g, i) => (
      <span key={i} className="efc-lava-gota" style={{ left: `${(g.bx / 420) * 100 + 1}%`, top: `${(g.by / 588) * 100}%`, animationDelay: `-${(az(i, 51) * 3).toFixed(2)}s`, animationDuration: `${(2 + az(i, 52) * 1.5).toFixed(1)}s` }} />
    ))}
    {Array.from({ length: 10 }, (_, i) => (
      <span key={'b' + i} className="efc-lava-brasa" style={{ left: `${-6 + az(i, 53) * 112}%`, animationDelay: `-${(az(i, 54) * 4).toFixed(2)}s`, animationDuration: `${(2.6 + az(i, 55) * 2).toFixed(1)}s` }} />
    ))}
  </>
}

/* ---------- Neón: el borde de la carta como un tubo de neón (rosa y cian) que se enciende y parpadea ---------- */
export function Neon() {
  return <>
    <span className="efc-caja efc-halo efc-neon-halo" style={mascara('brillo_carta')} />
    <svg className="efc-borde efc-neon-capa" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <path className="tubo rosa" d={CONTORNO} pathLength="1000" />
      <path className="tubo cian" d={CONTORNO} pathLength="1000" transform="translate(210 294) scale(.93 .95) translate(-210 -294)" />
    </svg>
  </>
}

/* ---------- Matrix: código verde cayendo por detrás ---------- */
const SIMBOLOS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789GUMMI'
export function Matrix() {
  return <>
    <span className="efc-caja efc-halo efc-halo-matrix" style={mascara('brillo_carta')} />
    {Array.from({ length: 14 }, (_, i) => {
      const txt = Array.from({ length: 22 }, (_, k) => SIMBOLOS[Math.floor(az(i * 31 + k, 81) * SIMBOLOS.length)]).join('')
      return <span key={i} className="efc-codigo" style={{ left: `${-30 + i * 11.5}%`, animationDelay: `-${(az(i, 82) * 3).toFixed(2)}s`, animationDuration: `${(2.2 + az(i, 83) * 2).toFixed(2)}s`, opacity: 0.55 + az(i, 84) * 0.45 }}>{txt}</span>
    })}
  </>
}

/* ---------- Rico: monedas de Gummi girando y billetes cayendo ---------- */
const Moneda = () => {
  const k = useK()
  return (
  <svg viewBox="0 0 40 40" className="efc-moneda-svg" aria-hidden="true">
    <defs><radialGradient id={k('efc-mon-g')} cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff3b0" /><stop offset=".55" stopColor="#f2c14e" /><stop offset="1" stopColor="#a86b12" /></radialGradient></defs>
    <circle cx="20" cy="20" r="18.5" fill={k.url('efc-mon-g')} stroke="#8a5a0e" strokeWidth="1.5" />
    <circle cx="20" cy="20" r="14" fill="none" stroke="#fff3b0" strokeWidth="1" opacity=".7" />
    <text x="20" y="26.5" textAnchor="middle" fontSize="18" fontWeight="900" fill="#8a5a0e" fontFamily="Arial, sans-serif">G</text>
  </svg>
) }
export function Rico() {
  return <>
    <span className="efc-caja efc-halo efc-halo-oro" style={mascara('brillo_carta')} />
    {Array.from({ length: 12 }, (_, i) => (
      <span key={i} className={'efc-dinero' + (i % 3 === 0 ? ' billete' : '')} style={{ left: `${-16 + az(i, 91) * 132}%`, animationDelay: `-${(az(i, 92) * 5).toFixed(2)}s`, animationDuration: `${(3.6 + az(i, 93) * 2.4).toFixed(2)}s` }}>
        {i % 3 === 0 ? <span className="efc-billete">💵</span> : <Moneda />}
      </span>
    ))}
  </>
}

/* ---------- Rey: corona real flotando, capa roja detrás y brillos dorados ---------- */
// Corona real heráldica dibujada aquí (aro con piedras, arcos con perlas, gorro rojo y cruz)
const Corona = () => {
  const k = useK()
  return (
  <svg viewBox="0 0 120 100" className="efc-corona-svg" aria-hidden="true">
    <defs>
      <linearGradient id={k('efc-cor-o')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1a8" /><stop offset=".5" stopColor="#f2b705" /><stop offset="1" stopColor="#b77a06" /></linearGradient>
      <linearGradient id={k('efc-cor-r')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff4d5e" /><stop offset="1" stopColor="#a80f22" /></linearGradient>
    </defs>
    <path d="M22 70 C18 40 40 26 60 26 C80 26 102 40 98 70 Z" fill={k.url('efc-cor-r')} />
    <g fill="none" stroke={k.url('efc-cor-o')} strokeWidth="5" strokeLinecap="round">
      <path d="M20 72 C14 44 34 28 60 26 C86 28 106 44 100 72" />
      <path d="M40 72 C36 48 46 32 60 26 C74 32 84 48 80 72" />
      <path d="M60 26 V72" />
    </g>
    {[[17, 62], [17, 48], [24, 36], [36, 29], [48, 26], [72, 26], [84, 29], [96, 36], [103, 48], [103, 62], [39, 60], [38, 46], [45, 35], [81, 60], [82, 46], [75, 35], [60, 38], [60, 52], [60, 64]].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="3.4" fill="#fffaf0" stroke="#c99a2e" strokeWidth=".8" />
    ))}
    <path d="M60 4 V22 M53 11 H67" stroke={k.url('efc-cor-o')} strokeWidth="5" strokeLinecap="round" />
    <circle cx="60" cy="24" r="4.5" fill={k.url('efc-cor-o')} />
    <rect x="14" y="70" width="92" height="17" rx="4" fill={k.url('efc-cor-o')} stroke="#8a5a0e" strokeWidth="1" />
    <path d="M34 78.5 l6 -5 6 5 -6 5z M74 78.5 l6 -5 6 5 -6 5z" fill="#1f4fbf" />
    <path d="M54 78.5 l6 -6 6 6 -6 6z" fill="#d62839" />
    {[24, 50, 70, 96].map((x) => <circle key={x} cx={x} cy="78.5" r="2.8" fill="#fffaf0" />)}
  </svg>
) }
export function Rey() {
  const k = useK()
  return <>
    <svg className="efc-capa" viewBox="0 0 200 240" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={k('efc-capa-g')} x1="0" x2="1"><stop offset="0" stopColor="#5a0010" /><stop offset=".5" stopColor="#b3122e" /><stop offset="1" stopColor="#5a0010" /></linearGradient></defs>
      <path d="M40 0 H160 C175 70 190 150 200 240 C170 225 150 238 130 228 C110 240 90 240 70 228 C50 238 30 225 0 240 C10 150 25 70 40 0Z" fill={k.url('efc-capa-g')} />
      <path d="M0 240 C30 225 50 238 70 228 C90 240 110 240 130 228 C150 238 170 225 200 240" fill="none" stroke="#f2c14e" strokeWidth="6" />
      <path d="M40 0 C25 70 10 150 0 240 M160 0 C175 70 190 150 200 240" fill="none" stroke="#f2c14e" strokeWidth="4" />
    </svg>
    <span className="efc-corona"><Corona /></span>
    <Diamante />
  </>
}

/* ---------- Glitch: la carta se "rompe" en rojo y azul de vez en cuando ---------- */
export function Glitch() {
  return <>
    <span className="efc-scan" style={mascara('mascara_carta')} />
    <span className="efc-corte uno" /><span className="efc-corte dos" />
  </>
}
