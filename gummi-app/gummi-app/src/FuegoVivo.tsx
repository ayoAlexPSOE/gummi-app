// Fuego hecho desde cero y dibujado en directo (WebGL): no es una imagen, así que nunca se ve cortado.
// Cómo funciona: una textura guarda a qué distancia del borde de la carta está cada punto
// (public/efectos/distancia_carta.png, mismo lienzo 600×750 que .efc-caja). En cada fotograma,
// un ruido que sube con el tiempo decide hasta dónde llegan las llamas desde el borde:
// más altas por arriba, más bajas por abajo, y por dentro solo lamen una franja fina.
// Si el móvil no tiene WebGL, se queda un brillo naranja quieto.
import { useEffect, useRef, useState } from 'react'

const VERT = `attribute vec2 a; varying vec2 v; void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`
const FRAG = `precision mediump float;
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
  float d = D(q);
  float arriba = smoothstep(.34, .17, v.y);          // cerca del borde de arriba de la carta
  float abajo  = smoothstep(.70, .84, v.y);          // por debajo de la carta casi no sube fuego
  float alt = mix(mix(48., 95., arriba), 16., abajo);
  float h = alt*(.12 + 2.2*pow(n*n2, 1.35));
  float f = clamp(1. - d/h, 0., 1.);
  f *= clamp(1. + d/12., 0., 1.);                    // por dentro: solo una franja de ~12 px
  float calor = pow(f, 1.5)*(.55 + .7*n2);
  vec3 c = mix(vec3(.45,.03,0.), vec3(.95,.25,.02), smoothstep(0.,.3,calor));
  c = mix(c, vec3(1.,.58,.08), smoothstep(.25,.55,calor));
  c = mix(c, vec3(1.,.86,.38), smoothstep(.5,.8,calor));
  c = mix(c, vec3(1.,.98,.85), smoothstep(.8,1.05,calor));
  float a = smoothstep(.03,.32,calor);
  float brillo = .22*clamp(1.-d/70.,0.,1.)*step(-2.,d)*(1.-abajo*.6);   // resplandor suave alrededor
  vec3 col = c*a + vec3(1.,.42,.06)*brillo*(1.-a);
  gl_FragColor = vec4(col, max(a, brillo));
}`

let distancia: Promise<HTMLImageElement> | null = null
const cargarDistancia = () => distancia || (distancia = new Promise((ok, mal) => {
  const im = new Image(); im.onload = () => ok(im); im.onerror = mal
  im.src = `${import.meta.env.BASE_URL}efectos/distancia_carta.png?v=1`
}))

export default function FuegoVivo() {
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
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { setSinGL(true); return }
    gl.useProgram(pr)
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uT = gl.getUniformLocation(pr, 'uT')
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
    cargarDistancia().then((im) => {
      if (!vivo) return
      const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, im)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      const pinta = (ahora: number) => {
        if (!vivo) return
        raf = requestAnimationFrame(pinta)
        if (!visible || document.hidden || ahora - ultimo < 33) return   // ~30 fps y solo si se ve
        ultimo = ahora
        gl.uniform1f(uT, quieto ? 3 : (ahora - t0) / 1000)
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      raf = requestAnimationFrame(pinta)
    }, () => setSinGL(true))
    return () => { vivo = false; cancelAnimationFrame(raf); io.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext() }
  }, [])
  if (sinGL) return <span className="efc-calor efc-calor-brasas" />
  return <canvas ref={ref} className="efc-caja efc-fuego-vivo" aria-hidden="true" />
}
