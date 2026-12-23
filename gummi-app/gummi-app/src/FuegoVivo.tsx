// Fuego hecho desde cero y dibujado en directo (WebGL): no es una imagen, así que nunca se ve cortado.
// Cómo funciona: una textura guarda a qué distancia del borde de la carta está cada punto
// (se calcula con la silueta de la carta del jugador; mismo lienzo 600×750 que .efc-caja). En cada fotograma,
// un ruido que sube con el tiempo decide hasta dónde llegan las llamas desde el borde:
// más altas por arriba, más bajas por abajo. El lienzo va DETRÁS de la carta: el fuego sale de debajo
// de ella, así que el borde de la carta siempre queda limpio, sea cual sea su forma.
// Si el móvil no tiene WebGL, se queda un brillo naranja quieto.
import { useEffect, useRef, useState } from 'react'

const VERT = `attribute vec2 a; varying vec2 v; void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`
const FRAG_FUEGO = `precision mediump float;
varying vec2 v; uniform sampler2D uD; uniform float uT;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
float D(vec2 q){ return texture2D(uD, q).r*255. - 128.; }   // px (lienzo 600 de ancho); >0 fuera de la carta
void main(){
  vec2 p = v*vec2(6.,7.5);
  float n  = fbm(vec2(p.x*2.3, p.y*1.2 + uT*1.7));
  float n2 = fbm(vec2(p.x*3.4+4., p.y*2.6 + uT*2.7));
  // las llamas suben: se mira la distancia un poco más abajo según el ruido (las estira hacia arriba y las ondula)
  vec2 q = v + vec2((n2-.5)*.022, .11*n*n);
  float d = D(q) + 8.;                               // el fuego nace por debajo de la carta (8 px hacia dentro)
  float arriba = smoothstep(.34, .17, v.y);          // cerca del borde de arriba de la carta
  float abajo  = smoothstep(.70, .84, v.y);          // por debajo de la carta casi no sube fuego
  float alt = mix(mix(66., 100., arriba), 22., abajo);
  float h = alt*(.12 + 2.2*pow(n*n2, 1.35));
  float f = clamp(1. - d/h, 0., 1.);
  float calor = pow(f, 1.5)*(.55 + .7*n2);
  vec3 c = mix(vec3(.45,.03,0.), vec3(.95,.25,.02), smoothstep(0.,.3,calor));
  c = mix(c, vec3(1.,.58,.08), smoothstep(.25,.55,calor));
  c = mix(c, vec3(1.,.86,.38), smoothstep(.5,.8,calor));
  c = mix(c, vec3(1.,.98,.85), smoothstep(.8,1.05,calor));
  float a = smoothstep(.03,.32,calor);
  float brillo = .22*clamp(1.-d/70.,0.,1.)*(1.-abajo*.6);   // resplandor suave alrededor
  vec3 col = c*a + vec3(1.,.42,.06)*brillo*(1.-a);
  gl_FragColor = vec4(col, max(a, brillo));
}`

// Aura de poder: el mismo truco que el fuego, pero con hebras de energía finas y verticales (estilo anime),
// núcleo blanco pegado a la carta, el color elegido por fuera, un latido y chispas que suben.
const FRAG_AURA = `precision mediump float;
varying vec2 v; uniform sampler2D uD; uniform float uT; uniform vec3 uC;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
float D(vec2 q){ return texture2D(uD, q).r*255. - 128.; }
void main(){
  vec2 p = v*vec2(6.,7.5);
  float n  = fbm(vec2(p.x*4.2, p.y*.8 + uT*2.4));          // hebras largas y verticales
  float n2 = fbm(vec2(p.x*8.5+3., p.y*1.5 + uT*3.8));
  vec2 q = v + vec2((n2-.5)*.012, .17*n*n);
  float d = D(q) + 6.;
  float arriba = smoothstep(.40, .15, v.y);
  float abajo  = smoothstep(.72, .86, v.y);
  float alt = mix(mix(50., 100., arriba), 18., abajo);
  float h = alt*(.16 + 2.5*pow(n*n2, 1.2));
  float f = clamp(1. - d/h, 0., 1.);
  float e = pow(f, 1.3)*(.6 + .6*n2);
  float pulso = .82 + .18*sin(uT*3.1);
  vec3 col = mix(uC*.55, uC, smoothstep(0., .3, e));
  col = mix(col, mix(uC, vec3(1.), .55), smoothstep(.3, .6, e));
  col = mix(col, vec3(1.), smoothstep(.6, .9, e));
  float a = smoothstep(.02, .3, e)*pulso;
  // chispas que suben alrededor de la carta
  vec2 g = vec2(v.x*34., v.y*26. + uT*5.);
  vec2 id = floor(g), fr = fract(g) - .5;
  float dv = D(v);
  float sp = step(.94, hash(id))*smoothstep(.16, 0., length(fr*vec2(1.6, .7)));
  sp *= clamp(1. - dv/100., 0., 1.)*step(4., dv)*(1. - abajo);
  // filo de luz pegado al borde de la carta
  float filo = smoothstep(10., 0., abs(dv - 1.))*(.55 + .45*n2)*(1. - abajo*.4);
  a = max(a, filo*pulso); col = mix(col, mix(uC, vec3(1.), .8), filo);
  float brillo = .32*clamp(1. - d/95., 0., 1.)*(1. - abajo*.5)*pulso;
  vec3 rgb = col*a + uC*brillo*(1. - a);
  rgb = rgb*(1. - sp) + mix(uC, vec3(1.), .65)*sp;
  gl_FragColor = vec4(rgb, max(max(a, brillo), sp));
}`

// Estrellas ("superestrella"): polvo de estrellas dorado y blanco pegado a la carta, que parpadea,
// destellos grandes de cuatro puntas que se encienden y apagan, y una estrella fugaz que da la vuelta.
const FRAG_ESTRELLAS = `precision mediump float;
varying vec2 v; uniform sampler2D uD; uniform float uT; uniform vec3 uC;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x), f.y); }
float D(vec2 q){ return texture2D(uD, q).r*255. - 128.; }
// capa de estrellitas: celdas con una estrella como mucho, que parpadea a su ritmo
vec3 capa(vec2 uv, float esc, float dens, float t){
  vec2 g = uv*esc; vec2 id = floor(g); vec2 fr = fract(g) - .5;
  float h = hash(id);
  if (h < dens) return vec3(0.);
  vec2 o = vec2(hash(id+3.1), hash(id+7.7)) - .5;
  vec2 r = (fr - o*.6)*vec2(1., 1.25);
  float tw = .5 + .5*sin(t*(1.5 + 3.*hash(id+1.3)) + h*40.);
  tw = pow(tw, 3.);
  float nucleo = smoothstep(.13, 0., length(r)) + .35*smoothstep(.3, 0., length(r));
  float cruz = (smoothstep(.035, 0., abs(r.x))*smoothstep(.42, 0., abs(r.y)) + smoothstep(.035, 0., abs(r.y))*smoothstep(.42, 0., abs(r.x)));
  float b = (nucleo + cruz*.9*step(.93, h))*tw;
  vec3 c = mix(vec3(1., .86, .45), vec3(1.), hash(id+9.));
  return c*b;
}
void main(){
  vec2 uv = v*vec2(1., 1.25);
  float d = D(v);
  float cerca = clamp(1. - d/140., 0., 1.);                 // cuanto más cerca de la carta, más estrellas
  float fuera = smoothstep(-2., 6., d);
  float nube = noise(uv*5. + vec2(0., -uT*.25));
  // resplandor dorado suave pegado al borde
  float brillo = pow(cerca, 1.8)*(.5 + .3*nube)*(.85 + .15*sin(uT*2.));
  vec3 col = mix(vec3(.95,.65,.15), vec3(1.,.9,.6), pow(cerca, 4.))*brillo;
  float a = brillo;
  vec3 s1 = capa(uv + vec2(0., uT*.012), 52., .55, uT);
  vec3 s2 = capa(uv + vec2(3., uT*.02), 24., .78, uT*1.3);
  vec3 st = (s1*1.3*smoothstep(0., .4, cerca) + s2*1.6*smoothstep(0., .25, cerca))*fuera;
  // estrella fugaz que rodea la carta
  float ang = uT*1.4;
  vec2 c0 = vec2(.5, .53*1.25);
  vec2 pr = uv - c0;
  float th = atan(pr.y, pr.x);
  float rad = length(pr*vec2(1., .82));
  float dth = mod(ang - th, 6.2832);
  float R = .37 + .01*sin(th*3.);
  // estela: se estrecha y se apaga hacia atrás
  float ancho = max(.001, .011*(1. - dth/1.1));
  float estela = step(dth, 1.1)*(1. - smoothstep(0., ancho, abs(rad - R)))*pow(max(0., 1. - dth/1.1), 1.6);
  // cabeza: estrella de cinco puntas que gira, con su brillo
  float ha = mod(ang, 6.2832);
  vec2 dir = vec2(cos(ha), sin(ha));
  float Rh = .37 + .01*sin(ha*3.);
  vec2 cab = c0 + dir*Rh/length(dir*vec2(1., .82));
  vec2 e = uv - cab;
  float re = length(e), ae = atan(e.y, e.x) + uT*3.;
  float forma = .03*(.55 + .45*pow(abs(cos(ae*2.5)), 3.));     // radio de la estrella según el ángulo
  float estrella = smoothstep(forma + .004, forma - .002, re);
  float halo = .7*smoothstep(.06, 0., re);
  vec3 fug = vec3(1., .9, .6)*estela*.9 + vec3(1., .97, .85)*estrella + vec3(1., .8, .4)*halo*(1. - estrella);
  vec3 rgb = col + st + fug;
  float al = clamp(max(a, max(max(st.r, st.g), max(fug.r, fug.g))), 0., 1.);
  gl_FragColor = vec4(min(rgb, vec3(al)), al);
}`

// Distancia al borde calculada con la silueta real de la carta que lleva el jugador
// (cada diseño tiene el marco un poco distinto). Rejilla de 200×250 = lienzo 600×750 a 1/3.
const RW = 200, RH = 250, ESC = 3
const cache = new Map<string, Promise<Uint8Array>>()
function distanciaDe(src: string): Promise<Uint8Array> {
  if (!cache.has(src)) cache.set(src, new Promise((ok, mal) => {
    const im = new Image()
    im.onload = () => {
      const cv = document.createElement('canvas'); cv.width = RW; cv.height = RH
      const cx = cv.getContext('2d', { willReadFrequently: true })!
      // la imagen trae un margen alrededor del marco (510×714 para un marco de 420×588)
      const mx = 315 * 45 / 420, my = 441 * 63 / 588
      cx.drawImage(im, (142.5 - mx) / ESC, (154.5 - my) / ESC, (315 + 2 * mx) / ESC, (441 + 2 * my) / ESC)
      const px = cx.getImageData(0, 0, RW, RH).data
      const N = RW * RH, INF = 1e9
      const fuera = new Float32Array(N), dentro = new Float32Array(N)
      for (let i = 0; i < N; i++) { const en = px[i * 4 + 3] > 128; fuera[i] = en ? 0 : INF; dentro[i] = en ? INF : 0 }
      // distancia "chaflán" en dos pasadas (suficiente: el fuego es difuso)
      const pasar = (d: Float32Array) => {
        const D2 = Math.SQRT2
        for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
          const i = y * RW + x; let v = d[i]
          if (x > 0) v = Math.min(v, d[i - 1] + 1)
          if (y > 0) { v = Math.min(v, d[i - RW] + 1); if (x > 0) v = Math.min(v, d[i - RW - 1] + D2); if (x < RW - 1) v = Math.min(v, d[i - RW + 1] + D2) }
          d[i] = v
        }
        for (let y = RH - 1; y >= 0; y--) for (let x = RW - 1; x >= 0; x--) {
          const i = y * RW + x; let v = d[i]
          if (x < RW - 1) v = Math.min(v, d[i + 1] + 1)
          if (y < RH - 1) { v = Math.min(v, d[i + RW] + 1); if (x < RW - 1) v = Math.min(v, d[i + RW + 1] + D2); if (x > 0) v = Math.min(v, d[i + RW - 1] + D2) }
          d[i] = v
        }
      }
      pasar(fuera); pasar(dentro)
      const out = new Uint8Array(N)
      for (let i = 0; i < N; i++) { const dd = (fuera[i] > 0 ? fuera[i] : -dentro[i]) * ESC; out[i] = Math.max(0, Math.min(255, Math.round(128 + dd))) }
      ok(out)
    }
    im.onerror = mal
    im.src = src
  }))
  return cache.get(src)!
}
const MARCO_POR_DEFECTO = `${import.meta.env.BASE_URL}cartas/elite.webp?v=2`

const aRGB = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1], 16) : 0x3d8bff
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

// Los móviles (sobre todo iPhone) solo aguantan unos 16 lienzos WebGL a la vez. Para que una plantilla llena
// de efectos no se quede sin ninguno: el lienzo solo existe mientras la carta está en pantalla (o cerca), y
// como mucho hay MAX_GL a la vez; si se pasa, esa carta enseña un brillo sencillo hasta que haya hueco.
const MAX_GL = 10
let activos = 0
const esperando = new Set<() => void>()
const liberar = () => { activos--; const f = esperando.values().next().value; if (f) { esperando.delete(f); f() } }

type Props = { modo?: 'fuego' | 'aura' | 'estrellas'; color?: string }
export default function FuegoVivo(props: Props) {
  const ref = useRef<HTMLSpanElement>(null)
  const [cerca, setCerca] = useState(false)
  const [plaza, setPlaza] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let quitar: ReturnType<typeof setTimeout> | undefined
    const io = new IntersectionObserver((e) => {
      clearTimeout(quitar)
      if (e[0].isIntersecting) setCerca(true)
      else quitar = setTimeout(() => setCerca(false), 1500)   // al salir de pantalla se libera el lienzo
    }, { rootMargin: '250px' })
    io.observe(el)
    return () => { clearTimeout(quitar); io.disconnect() }
  }, [])
  useEffect(() => {
    if (!cerca) return
    let mia = false
    const coger = () => { activos++; mia = true; setPlaza(true) }
    if (activos < MAX_GL) coger(); else esperando.add(coger)
    return () => { esperando.delete(coger); if (mia) { setPlaza(false); liberar() } }
  }, [cerca])
  return (
    <span ref={ref} className="efc-caja efc-fuego-sitio" aria-hidden="true">
      {cerca && plaza ? <FuegoVivoGL {...props} /> : <span className={'efc-fuego-reposo m-' + (props.modo || 'fuego')} style={{ ['--c' as any]: props.color }} />}
    </span>
  )
}

function FuegoVivoGL({ modo = 'fuego', color = '#3d8bff' }: Props) {
  const colorRef = useRef(color)
  colorRef.current = color
  const ref = useRef<HTMLCanvasElement>(null)
  const [sinGL, setSinGL] = useState(false)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
    if (!gl) { setSinGL(true); return }
    let vivo = true, raf = 0, visible = true
    const sh = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
    const pr = gl.createProgram()!
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, ({ aura: FRAG_AURA, estrellas: FRAG_ESTRELLAS } as Record<string, string>)[modo] || FRAG_FUEGO)); gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { setSinGL(true); return }
    gl.useProgram(pr)
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uT = gl.getUniformLocation(pr, 'uT'), uC = gl.getUniformLocation(pr, 'uC')
    // tamaño del lienzo: el de pantalla, sin pasarse (el fuego es borroso, no necesita mucha resolución)
    const ajustar = () => {
      const r = cv.getBoundingClientRect()
      const k = Math.min(window.devicePixelRatio || 1, 2) * 0.75
      cv.width = Math.max(60, Math.min(520, Math.round(r.width * k)))
      cv.height = Math.round(cv.width * 750 / 600)
      gl.viewport(0, 0, cv.width, cv.height)
    }
    ajustar()
    const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting })
    io.observe(cv)
    const t0 = performance.now()
    let ultimo = 0
    // la carta que hay en esta misma tarjeta (su imagen de fondo es el marco)
    const carta = cv.parentElement?.querySelector('.carta') as HTMLElement | null
    const fondo = carta ? getComputedStyle(carta).backgroundImage : ''
    const m = /url\(["']?(.*?)["']?\)/.exec(fondo || '')
    distanciaDe(m ? m[1] : MARCO_POR_DEFECTO).catch(() => distanciaDe(MARCO_POR_DEFECTO)).then((datos) => {
      if (!vivo) return
      const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, RW, RH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, datos)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      const pinta = (ahora: number) => {
        if (!vivo) return
        raf = requestAnimationFrame(pinta)
        if (!visible || document.hidden || ahora - ultimo < 33) return   // ~30 fps y solo si se ve
        ultimo = ahora
        gl.uniform1f(uT, quieto ? 3 : (ahora - t0) / 1000)
        if (uC) gl.uniform3fv(uC, aRGB(colorRef.current))
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      raf = requestAnimationFrame(pinta)
    }, () => setSinGL(true))
    return () => { vivo = false; cancelAnimationFrame(raf); io.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext() }
  }, [modo])
  if (sinGL) return modo === 'aura' ? <span className="efc-au-brillo" /> : <span className="efc-calor efc-calor-brasas" />
  return <canvas ref={ref} className="efc-caja efc-fuego-vivo" aria-hidden="true" />
}
