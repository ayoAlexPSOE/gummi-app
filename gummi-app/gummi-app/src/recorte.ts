// Recorta la persona de una foto (quita el fondo) para ponerla en la carta, como en el FIFA.
// Usa el modelo "selfie segmentation" de MediaPipe, que va dentro de la web (public/mp/),
// así que funciona sin servicios externos. Se carga solo la primera vez que hace falta,
// y cada recorte se guarda en el móvil para no repetirlo.
const BASE = import.meta.env.BASE_URL + 'mp/'
const CLAVE = 'gummi-recorte-v5:'
const memoria = new Map<string, Promise<string | null>>()

// Al cambiar la versión del recorte, los guardados viejos sobran: se borran para no llenar
// el almacenamiento del móvil (si se llena, no se guardan los nuevos y se recortaría cada vez)
try {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i)
    if (k && k.startsWith('gummi-recorte-') && !k.startsWith(CLAVE)) localStorage.removeItem(k)
  }
} catch { /* sin almacenamiento */ }

function guardar(url: string, dato: string) {
  try { localStorage.setItem(CLAVE + url, dato) } catch {
    // Lleno: se hace sitio quitando otros recortes y se intenta otra vez
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i)
        if (k && k.startsWith('gummi-recorte-')) localStorage.removeItem(k)
      }
      localStorage.setItem(CLAVE + url, dato)
    } catch { /* sigue sin caber: se recortará de nuevo la próxima vez */ }
  }
}
let motor: Promise<any> | null = null
let cola: Promise<unknown> = Promise.resolve()

function cargarMotor(): Promise<any> {
  if (motor) return motor
  motor = new Promise((ok, mal) => {
    const s = document.createElement('script')
    s.src = BASE + 'selfie_segmentation.js'
    s.onload = async () => {
      try {
        const SS = (window as any).SelfieSegmentation
        const seg = new SS({ locateFile: (f: string) => BASE + f })
        seg.setOptions({ modelSelection: 0 })
        await seg.initialize()
        ok(seg)
      } catch (e) { mal(e) }
    }
    s.onerror = mal
    document.head.appendChild(s)
  })
  return motor
}

async function procesar(url: string): Promise<string | null> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = url
  await img.decode()
  // Se trabaja a tamaño pequeño: va rápido y ocupa poco
  const esc = Math.min(1, 280 / Math.max(img.width, img.height))
  const w = Math.round(img.width * esc), h = Math.round(img.height * esc)
  const base = document.createElement('canvas'); base.width = w; base.height = h
  base.getContext('2d')!.drawImage(img, 0, 0, w, h)
  const seg = await cargarMotor()
  // Máscara (persona sí/no) al tamaño de la foto, con el modelo indicado (0 general, 1 apaisado)
  const mascara = async (modelo: number) => {
    seg.setOptions({ modelSelection: modelo })
    const r: any = await new Promise((ok) => { seg.onResults(ok); seg.send({ image: base }) })
    const mc = document.createElement('canvas'); mc.width = w; mc.height = h
    const mx = mc.getContext('2d')!
    mx.drawImage(r.segmentationMask, 0, 0, w, h)
    const md = mx.getImageData(0, 0, w, h).data
    const on = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) on[i] = Math.max(md[i * 4], md[i * 4 + 3]) > 127 ? 1 : 0
    return on
  }
  // Recorte fallido: casi toda la foto marcada, o las esquinas de arriba llenas (ahí nunca hay persona)
  const malo = (on: Uint8Array) => {
    let tot = 0
    for (let i = 0; i < on.length; i++) tot += on[i]
    if (tot / on.length > 0.72) return true
    const esquina = (x0: number) => {
      let s = 0, n = 0
      for (let y = 0; y < Math.round(h * 0.12); y++) for (let x = x0; x < x0 + Math.round(w * 0.15); x++) { s += on[y * w + x]; n++ }
      return s / n > 0.4
    }
    return esquina(0) || esquina(w - Math.round(w * 0.15))
  }
  let on = await mascara(0)
  if (malo(on)) {
    on = await mascara(1)
    seg.setOptions({ modelSelection: 0 })
    if (malo(on)) return null // mejor la foto normal difuminada que un recorte con fondo
  }

  // Solo se queda la mancha más grande (la persona): fuera trozos sueltos del fondo,
  // como luces o esquinas que el modelo confunde con persona
  const lab = new Int32Array(w * h).fill(-1)
  let mejor = -1, mejorN = 0, n = 0
  const pila: number[] = []
  for (let i = 0; i < w * h; i++) {
    if (!on[i] || lab[i] >= 0) continue
    let cnt = 0
    lab[i] = n; pila.push(i)
    while (pila.length) {
      const j = pila.pop()!; cnt++
      const y = (j / w) | 0, xx = j - y * w
      if (xx > 0 && on[j - 1] && lab[j - 1] < 0) { lab[j - 1] = n; pila.push(j - 1) }
      if (xx < w - 1 && on[j + 1] && lab[j + 1] < 0) { lab[j + 1] = n; pila.push(j + 1) }
      if (y > 0 && on[j - w] && lab[j - w] < 0) { lab[j - w] = n; pila.push(j - w) }
      if (y < h - 1 && on[j + w] && lab[j + w] < 0) { lab[j + w] = n; pila.push(j + w) }
    }
    if (cnt > mejorN) { mejorN = cnt; mejor = n }
    n++
  }
  if (mejorN === 0) return null

  // Ajuste fino del borde. Se calcula a cuántos píxeles está cada punto del contorno:
  //   - los 2 primeros píxeles se quitan (ahí queda el halo del fondo),
  //   - los 3 siguientes van de transparente a opaco (borde suave),
  //   - y en esa franja, lo que sea casi blanco y sin color (restos de fondo claro) se apaga.
  const PROF = 6
  const dist = new Uint8Array(w * h)
  let capa = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) capa[i] = lab[i] === mejor ? 1 : 0
  for (let nivel = 1; nivel <= PROF; nivel++) {
    const sig = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const k = y * w + xx
      if (!capa[k]) continue
      dist[k] = nivel
      // El borde de abajo de la foto cuenta como "dentro" (la persona sigue por debajo)
      const arriba = y > 0 ? capa[k - w] : 0
      const abajo = y < h - 1 ? capa[k + w] : 1
      const izq = xx > 0 ? capa[k - 1] : 0
      const der = xx < w - 1 ? capa[k + 1] : 0
      sig[k] = arriba & abajo & izq & der
    }
    capa = sig
  }
  for (let i = 0; i < w * h; i++) if (capa[i]) dist[i] = PROF + 1

  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d')!
  x.drawImage(base, 0, 0)
  const d = x.getImageData(0, 0, w, h)
  // Si la persona llega al borde de la foto (hombros cortados por el encuadre), ese corte
  // recto se difumina hacia los lados en vez de verse como una línea
  const lado = Math.max(1, Math.round(w * 0.1))
  for (let i = 0; i < w * h; i++) {
    const t = dist[i]
    if (t <= 2) { d.data[i * 4 + 3] = 0; continue }
    const xx = i % w
    const fl = Math.min(1, Math.min(xx, w - 1 - xx) / lado)
    const fade = fl * fl * (3 - 2 * fl)
    if (t >= 6) { d.data[i * 4 + 3] = Math.round(255 * fade); continue }
    let a = (t - 2) / 4 // 0,25 · 0,5 · 0,75
    a = a * a * (3 - 2 * a)
    const r = d.data[i * 4], g = d.data[i * 4 + 1], b = d.data[i * 4 + 2]
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
    if (mn > 190 && mx - mn < 40) a *= 0.25 // casi blanco/gris claro: resto de fondo
    d.data[i * 4 + 3] = Math.round(255 * a * fade)
  }
  x.putImageData(d, 0, 0)
  return c.toDataURL('image/png')
}

export function recortar(url: string): Promise<string | null> {
  // Foto ya sin fondo (PNG subido con transparencia): se usa tal cual
  if (/\/avatar\.png(\?|$)/.test(url)) return Promise.resolve(url)
  const m = memoria.get(url)
  if (m) return m
  let guardado: string | null = null
  try { guardado = localStorage.getItem(CLAVE + url) } catch { /* sin almacenamiento */ }
  if (guardado) { const p = Promise.resolve(guardado === 'x' ? null : guardado); memoria.set(url, p); return p }
  // De uno en uno (el modelo no admite varias fotos a la vez)
  const p = (cola = cola.then(() => procesar(url)).catch(() => null)) as Promise<string | null>
  // También se apunta cuando no se pudo recortar, para no repetirlo en cada visita
  p.then((d) => guardar(url, d || 'x'))
  memoria.set(url, p)
  return p
}
