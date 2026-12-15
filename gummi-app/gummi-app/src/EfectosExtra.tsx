// Más efectos de carta (en pruebas): holográfico, hielo, estrellas, electricidad, arcoíris,
// galaxia, campeón, focos, balones, diamante y sombra.
// Igual que los demás: capas por detrás o por delante de la carta, sin filtros sobre ella.
// Geometría común de las texturas: lienzo 600×750 con la carta en 142,154–457,595 (.efc-caja).
import { useEffect, useRef, type CSSProperties } from 'react'

const url = (f: string) => `${import.meta.env.BASE_URL}efectos/${f}.webp`
const mascara = (f: string): CSSProperties => ({ WebkitMaskImage: `url(${url(f)})`, maskImage: `url(${url(f)})` })

// Borde de la carta (todas las cartas tienen el mismo marco), en un lienzo de 420×588
const CONTORNO = 'M2,59 L2,508 L4,519 L11,535 L21,544 L43,553 L72,559 L110,561 L142,567 L176,577 L198,587 L220,587 L248,575 L291,564 L364,556 L388,549 L402,541 L412,527 L417,505 L417,60 L403,58 L385,52 L321,16 L302,7 L281,0 L257,0 L249,9 L243,12 L233,12 L224,7 L217,0 L201,0 L194,7 L184,12 L174,12 L168,9 L160,0 L136,0 L115,7 L91,19 L53,42 L29,54 L11,59 Z'

// Números "aleatorios" fijos (así cada vez se ve igual)
const az = (i: number, s = 1) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x) }

/* ---------- Holográfico: reflejo arcoíris que barre la carta; con el móvil, sigue la inclinación ---------- */
export function Holo() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const mover = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      const x = Math.max(0, Math.min(100, 50 + e.gamma * 1.6))
      const y = Math.max(0, Math.min(100, 50 + (e.beta - 45) * 1.2))
      el.classList.add('inclinado')
      el.style.setProperty('--hx', x + '%')
      el.style.setProperty('--hy', y + '%')
    }
    window.addEventListener('deviceorientation', mover)
    return () => window.removeEventListener('deviceorientation', mover)
  }, [])
  return <>
    <span ref={ref} className="efc-holo-capa" style={mascara('mascara_carta')} />
    <span className="efc-holo-brillo" style={mascara('mascara_carta')} />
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
function Orbita({ n, periodo, clase, estela = 4, retraso = 0.05, children }: {
  n: number; periodo: number; clase: string; estela?: number; retraso?: number; children: (i: number) => any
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
          <span className="efc-orb-y" style={{ animationDuration: `${periodo / 2}s`, animationDelay: `${-(d + periodo / 4)}s` }}>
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
export const Estrellas = () => <>
  <span className="efc-orb-anillo" />
  <Orbita n={8} periodo={9} clase="estrella" estela={5} retraso={0.06}>{() => <Estrella />}</Orbita>
</>
export const Balones = () => <>
  <span className="efc-orb-anillo verde" />
  <Orbita n={3} periodo={5} clase="balon" estela={5} retraso={0.045}>{() => <span className="efc-balon"><span>⚽</span></span>}</Orbita>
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
    {[2, 5, 7, 4].map((n, i) => (
      <img key={n} className="efc-elec-rayo" src={url('rayo' + n)} alt="" aria-hidden="true" style={{ animationDelay: `-${i * 0.65}s` }} />
    ))}
  </>
}

/* ---------- Arcoíris: un borde de luz que cambia de color dando la vuelta ---------- */
export function Arcoiris() {
  return <>
    <span className="efc-arco-halo" />
    <svg className="efc-borde efc-arco" viewBox="0 0 420 588" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="efc-arco-g" x1="0" y1="0" x2="1" y2="1">
          {['#ff3b6b', '#ffb03b', '#fff23b', '#3bff8a', '#3bd5ff', '#7a5cff', '#ff3bd5', '#ff3b6b'].map((c, i) => <stop key={i} offset={i / 7} stopColor={c} />)}
          <animateTransform attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur="4s" repeatCount="indefinite" />
        </linearGradient>
        <filter id="efc-arco-f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" /></filter>
      </defs>
      <path d={CONTORNO} stroke="url(#efc-arco-g)" strokeWidth="22" fill="none" filter="url(#efc-arco-f)" opacity=".9" />
      <path d={CONTORNO} stroke="url(#efc-arco-g)" strokeWidth="5" fill="none" />
      <path d={CONTORNO} className="luz" pathLength="1000" />
      <path d={CONTORNO} className="luz dos" pathLength="1000" />
    </svg>
    {Array.from({ length: 10 }, (_, i) => (
      <svg key={i} className="efc-destello4 arco" viewBox="0 0 24 24" aria-hidden="true"
        style={{ left: `${-12 + az(i, 21) * 124}%`, top: `${-8 + az(i, 22) * 116}%`, animationDelay: `-${(az(i, 23) * 3).toFixed(2)}s`, width: `${10 + Math.round(az(i, 24) * 10)}px`, ['--tono' as any]: `${Math.round(az(i, 25) * 360)}deg` }}>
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
export function Campeon() {
  return <>
    <span className="efc-oro" />
    {Array.from({ length: 22 }, (_, i) => (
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
    {PUNTOS.map(([x, y], i) => (
      <svg key={i} className="efc-destello4" viewBox="0 0 24 24" aria-hidden="true"
        style={{ left: x + '%', top: y + '%', animationDelay: `-${(az(i, 11) * 3).toFixed(2)}s`, width: `${14 + Math.round(az(i, 12) * 14)}px` }}>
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
