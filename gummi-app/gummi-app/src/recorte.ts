// Recorta la persona de una foto (quita el fondo) para ponerla en la carta, como en el FIFA.
// Usa el modelo "selfie segmentation" de MediaPipe, que va dentro de la web (public/mp/),
// así que funciona sin servicios externos. Se carga solo la primera vez que hace falta,
// y cada recorte se guarda en el móvil para no repetirlo.
const BASE = import.meta.env.BASE_URL + 'mp/'
const CLAVE = 'gummi-recorte-v1:'
const memoria = new Map<string, Promise<string | null>>()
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
  const esc = Math.min(1, 320 / Math.max(img.width, img.height))
  const w = Math.round(img.width * esc), h = Math.round(img.height * esc)
  const base = document.createElement('canvas'); base.width = w; base.height = h
  base.getContext('2d')!.drawImage(img, 0, 0, w, h)
  const seg = await cargarMotor()
  const r: any = await new Promise((ok) => { seg.onResults(ok); seg.send({ image: base }) })
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d')!
  x.drawImage(r.segmentationMask, 0, 0, w, h)
  x.globalCompositeOperation = 'source-in'
  x.drawImage(base, 0, 0)
  return c.toDataURL('image/png')
}

export function recortar(url: string): Promise<string | null> {
  // Foto ya sin fondo (PNG subido con transparencia): se usa tal cual
  if (/\/avatar\.png(\?|$)/.test(url)) return Promise.resolve(url)
  const m = memoria.get(url)
  if (m) return m
  let guardado: string | null = null
  try { guardado = localStorage.getItem(CLAVE + url) } catch { /* sin almacenamiento */ }
  if (guardado) { const p = Promise.resolve(guardado); memoria.set(url, p); return p }
  // De uno en uno (el modelo no admite varias fotos a la vez)
  const p = (cola = cola.then(() => procesar(url)).catch(() => null)) as Promise<string | null>
  p.then((d) => { if (d) try { localStorage.setItem(CLAVE + url, d) } catch { /* lleno */ } })
  memoria.set(url, p)
  return p
}
