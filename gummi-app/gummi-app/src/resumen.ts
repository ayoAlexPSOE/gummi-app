// Cartel con el resumen de un partido para mandarlo al grupo: marcador, goles, MVP, once ideal y rachas.
// Se dibuja en el móvil con <canvas>. El alto depende de lo que haya que contar.
import fondoUrl from './estrellas.svg'
import logoUrl from './logo.webp'
import { camiseta } from './imagen'

export type JugadorR = { nombre: string; foto?: string | null }
export type GolR = JugadorR & { g: number; a: number; pp: number }
export type DatosResumen = {
  fecha: string
  lugar?: string | null
  foto?: string | null // foto del equipo ganador
  a: { nombre: string; hex: string; goles: number; lista: GolR[] }
  b: { nombre: string; hex: string; goles: number; lista: GolR[] }
  mvp: (JugadorR & { votos: number })[]
  once: (JugadorR & { g: number; a: number; mvp: boolean })[][] // líneas, de delante a atrás
  rachas: { emoji: string; nombre: string; frase: string }[]
}

const W = 1080
const M = 64
const TIT = '"Barlow Condensed", "Arial Narrow", Inter, sans-serif'
const TXT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const BLANCO = '#f4f6ff', GRIS = '#a9b5e2', ORO = '#ffd15c'

const cargar = (src: string, externa = false): Promise<HTMLImageElement | null> => new Promise((ok) => {
  const i = new Image()
  if (externa) i.crossOrigin = 'anonymous' // si no, el lienzo no se puede guardar
  i.onload = () => ok(i); i.onerror = () => ok(null)
  setTimeout(() => ok(null), 8000)
  i.src = src
})

export async function dibujarResumen(d: DatosResumen): Promise<Blob> {
  const fuentes: any = (document as any).fonts
  try { await Promise.race([Promise.all([fuentes.load(`800 90px ${TIT}`), fuentes.load(`600 30px ${TXT}`), fuentes.load(`800 30px ${TXT}`)]), new Promise((ok) => setTimeout(ok, 3000))]) } catch { /* con la letra del móvil */ }
  const urls = [...new Set([...d.mvp, ...d.once.flat()].map((j) => j.foto).filter(Boolean))] as string[]
  const [fondo, logo, foto, ...caras] = await Promise.all([cargar(fondoUrl), cargar(logoUrl), d.foto ? cargar(d.foto, true) : null, ...urls.map((u) => cargar(u, true))])
  const cara = (j: JugadorR) => (j.foto ? caras[urls.indexOf(j.foto)] : null)

  // ---------- medidas ----------
  const altoFoto = foto ? Math.round(Math.min(600, (W * foto.height) / foto.width)) : 0
  const yMarcador = foto ? altoFoto - 60 : 190
  const filasGol = (l: GolR[]) => l.filter((j) => j.g || j.a || j.pp)
  const ga = filasGol(d.a.lista), gb = filasGol(d.b.lista)
  const nGol = Math.max(ga.length, gb.length)
  const yGoles = yMarcador + 400
  const yMvp = yGoles + (nGol ? nGol * 52 + 34 : 0)
  const yOnce = yMvp + (d.mvp.length ? 196 : 0)
  const altoOnce = d.once.length ? 92 + d.once.length * 198 : 0
  const yRachas = yOnce + (altoOnce ? altoOnce + 40 : 0)
  const altoRachas = d.rachas.length ? d.rachas.length * 58 + 20 : 0
  const H = Math.max(1080, yRachas + altoRachas + 84)

  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d') as CanvasRenderingContext2D
  const t = (s: string, px: number, py: number, tam: number, o: { peso?: number; color?: string; al?: CanvasTextAlign; max?: number; tit?: boolean } = {}) => {
    x.textAlign = o.al || 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = o.color || BLANCO
    const f = o.tit ? TIT : TXT
    let k = tam
    x.font = `${o.peso || 700} ${k}px ${f}`
    // primero se encoge un poco; si aun así no cabe, se corta
    while (o.max && k > tam * 0.72 && x.measureText(s).width > o.max) { k -= 1; x.font = `${o.peso || 700} ${k}px ${f}` }
    let v = s
    while (o.max && v.length > 2 && x.measureText(v).width > o.max) v = v.slice(0, -2).trimEnd() + '…'
    x.fillText(v, px, py)
    return x.measureText(v).width
  }
  const caja = (px: number, py: number, w: number, h: number, r: number) => {
    x.beginPath()
    if ((x as any).roundRect) (x as any).roundRect(px, py, w, h, r); else x.rect(px, py, w, h)
  }
  const avatar = (j: JugadorR, cx: number, cy: number, r: number, borde: string) => {
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip()
    x.fillStyle = '#1b2a78'; x.fillRect(cx - r, cy - r, 2 * r, 2 * r)
    const i = cara(j)
    if (i) { const e = Math.max((2 * r) / i.width, (2 * r) / i.height); x.drawImage(i, cx - (i.width * e) / 2, cy - (i.height * e) / 2, i.width * e, i.height * e) }
    else t(j.nombre.slice(0, 2).toUpperCase(), cx, cy + r * 0.34, r * 0.95, { tit: true, peso: 800, al: 'center' })
    x.restore()
    x.beginPath(); x.arc(cx, cy, r, 0, 7); x.lineWidth = 5; x.strokeStyle = borde; x.stroke()
  }

  // ---------- fondo ----------
  x.fillStyle = '#050a2e'; x.fillRect(0, 0, W, H)
  if (fondo) { const e = Math.max(W / fondo.width, H / fondo.height); x.globalAlpha = 0.5; x.drawImage(fondo, (W - fondo.width * e) / 2, (H - fondo.height * e) / 2, fondo.width * e, fondo.height * e); x.globalAlpha = 1 }
  const velo = x.createLinearGradient(0, 0, 0, H)
  velo.addColorStop(0, 'rgba(5,10,46,.25)'); velo.addColorStop(0.35, 'rgba(5,10,46,.78)'); velo.addColorStop(1, 'rgba(5,10,46,.92)')
  x.fillStyle = velo; x.fillRect(0, 0, W, H)
  if (foto) {
    const e = Math.max(W / foto.width, altoFoto / foto.height)
    x.save(); x.beginPath(); x.rect(0, 0, W, altoFoto); x.clip()
    x.drawImage(foto, (W - foto.width * e) / 2, (altoFoto - foto.height * e) / 2, foto.width * e, foto.height * e); x.restore()
    const g = x.createLinearGradient(0, 0, 0, altoFoto)
    g.addColorStop(0, 'rgba(5,10,46,.62)'); g.addColorStop(0.24, 'rgba(5,10,46,0)'); g.addColorStop(0.62, 'rgba(5,10,46,0)'); g.addColorStop(1, 'rgba(5,10,46,1)')
    x.fillStyle = g; x.fillRect(0, 0, W, altoFoto + 1)
    const s = x.createLinearGradient(0, altoFoto, 0, altoFoto + 340) // que no se note dónde acaba la foto
    s.addColorStop(0, 'rgba(5,10,46,1)'); s.addColorStop(1, 'rgba(5,10,46,0)')
    x.fillStyle = s; x.fillRect(0, altoFoto, W, 340)
  }

  // ---------- cabecera ----------
  if (logo) { const h = 112; x.drawImage(logo, M - 8, 34, (h * logo.width) / logo.height, h) }
  t(d.fecha, W - M, 82, 46, { tit: true, peso: 700, al: 'right', max: 700 })
  if (d.lugar) t(d.lugar, W - M, 124, 27, { peso: 600, color: foto ? BLANCO : GRIS, al: 'right', max: 640 })

  // ---------- marcador ----------
  const gana = d.a.goles > d.b.goles ? 'a' : d.b.goles > d.a.goles ? 'b' : ''
  const lado = (e: 'a' | 'b', cx: number, al: CanvasTextAlign, borde: number) => {
    const q = d[e], pierde = gana && gana !== e
    x.globalAlpha = pierde ? 0.6 : 1
    camiseta(x, cx, yMarcador + 120, 128, q.hex)
    t(String(q.goles), borde, yMarcador + 232, q.goles > 9 || d[e === 'a' ? 'b' : 'a'].goles > 9 ? 230 : 290, { tit: true, peso: 800, al })
    t(q.nombre, cx, yMarcador + 250, 54, { tit: true, peso: 800, al: 'center', max: 250 })
    x.globalAlpha = 1
    if (gana === e) t('Ganadores', cx, yMarcador + 292, 29, { peso: 700, color: ORO, al: 'center' })
  }
  lado('a', M + 116, 'right', W / 2 - 38)
  lado('b', W - M - 116, 'left', W / 2 + 38)
  x.fillStyle = GRIS; x.fillRect(W / 2 - 20, yMarcador + 128, 40, 12)
  if (!gana) t('Empate', W / 2, yMarcador + 292, 29, { peso: 700, color: ORO, al: 'center' })

  // ---------- goles ----------
  const goles = (l: GolR[], px: number, al: CanvasTextAlign) => l.forEach((j, i) => {
    const y = yGoles + i * 52
    const n = (e: string, k: number) => (k ? `${e}${k > 1 ? ' ' + k : ''}` : '')
    const marca = [n('⚽', j.g), n('🅰️', j.a), j.pp ? `${j.pp > 1 ? j.pp + ' ' : ''}en propia` : ''].filter(Boolean).join('  ')
    x.font = `600 30px ${TXT}`
    const w = x.measureText(marca).width
    const nom = { peso: 700, max: 430 - w, al } as const
    if (al === 'left') { const a = t(j.nombre, px, y, 34, nom); t(marca, px + a + 16, y, 30, { peso: 600, color: GRIS }) }
    else { const a = t(j.nombre, px, y, 34, nom); t(marca, px - a - 16, y, 30, { peso: 600, color: GRIS, al: 'right' }) }
  })
  if (nGol) {
    goles(ga, M, 'left'); goles(gb, W - M, 'right')
    x.fillStyle = 'rgba(169,181,226,.28)'; x.fillRect(W / 2 - 1, yGoles - 34, 2, nGol * 52 - 4)
  }

  // ---------- MVP ----------
  if (d.mvp.length) {
    const g = x.createLinearGradient(M, 0, W - M, 0)
    g.addColorStop(0, '#ffd86b'); g.addColorStop(1, '#f2a91e')
    x.fillStyle = g; caja(M, yMvp, W - 2 * M, 148, 30); x.fill()
    const v = d.mvp.slice(0, 3)
    v.forEach((j, i) => avatar(j, M + 92 + i * 96, yMvp + 74, 54, '#3a2600'))
    const px = M + 172 + (v.length - 1) * 96
    t(v.length > 1 ? 'MVP compartido' : 'MVP del partido', px, yMvp + 54, 30, { peso: 700, color: '#4a3200' })
    t(d.mvp.map((j) => j.nombre).join(' y '), px, yMvp + 116, 68, { tit: true, peso: 800, color: '#1c1200', max: W - M - px - 190 })
    t(String(d.mvp[0].votos), W - M - 40, yMvp + 86, 78, { tit: true, peso: 800, color: '#1c1200', al: 'right' })
    t(d.mvp[0].votos === 1 ? 'voto' : 'votos', W - M - 40, yMvp + 122, 27, { peso: 700, color: '#4a3200', al: 'right' })
  }

  // ---------- once ideal ----------
  if (d.once.length) {
    const h = altoOnce
    x.save(); caja(M, yOnce, W - 2 * M, h, 30); x.clip()
    const franja = 86
    for (let i = 0; i * franja < h; i++) { x.fillStyle = i % 2 ? '#0f6b45' : '#0d6040'; x.fillRect(M, yOnce + i * franja, W - 2 * M, franja + 1) }
    x.strokeStyle = 'rgba(255,255,255,.26)'; x.lineWidth = 4
    x.strokeRect(W / 2 - 190, yOnce - 10, 380, 92)                    // área de arriba
    x.beginPath(); x.arc(W / 2, yOnce + h, 150, Math.PI, 0); x.stroke() // círculo central
    x.restore()
    t('Once ideal', M + 32, yOnce + 60, 46, { tit: true, peso: 800 })
    d.once.forEach((l, k) => {
      const y = yOnce + 142 + k * 198
      l.forEach((j, i) => {
        const cx = M + ((W - 2 * M) * (i + 1)) / (l.length + 1)
        const ancho = (W - 2 * M) / (l.length + 1) - 14
        avatar(j, cx, y, 58, j.mvp ? ORO : '#ffffff')
        if (j.mvp) { x.font = `44px ${TXT}`; x.textAlign = 'center'; x.fillText('👑', cx, y - 50) }
        t(j.nombre, cx, y + 98, 34, { tit: true, peso: 700, al: 'center', max: Math.max(ancho, 190) })
        const s = [j.g ? `⚽${j.g > 1 ? ' ' + j.g : ''}` : '', j.a ? `🅰️${j.a > 1 ? ' ' + j.a : ''}` : ''].filter(Boolean).join('  ')
        if (s) t(s, cx, y + 132, 25, { peso: 600, al: 'center' })
      })
    })
  }

  // ---------- rachas ----------
  d.rachas.forEach((r, i) => {
    const y = yRachas + 34 + i * 58
    t(r.emoji, M, y, 36)
    const a = t(r.nombre, M + 62, y, 34, { peso: 800, max: 380 })
    t(r.frase, M + 62 + a + 14, y, 32, { peso: 500, color: GRIS, max: W - 2 * M - 76 - a })
  })

  t('Gummi, la app de la peña', W / 2, H - 34, 25, { peso: 500, color: GRIS, al: 'center' })
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('No se pudo crear la imagen'))), 'image/jpeg', 0.92))
}
