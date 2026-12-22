// Foto del equipo ganador de un partido ya jugado. La ve todo el mundo; solo el admin la sube.
import { useRef, useState } from 'react'
import { supabase } from './supabase'
import { aviso, confirmar } from './dialogos'
import { nombreEquipo } from './equipos'
import { useAtras, vibra } from './movil'

// Reduce la foto (lado largo 1600 px, JPEG) para que suba rápido y ocupe poco
async function preparar(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const esc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * esc); c.height = Math.round(bmp.height * esc)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('No se pudo procesar la foto'))), 'image/jpeg', 0.85))
}

export default function FotoPartido({ p, admin, onCambio }: { p: any; admin: boolean; onCambio: () => void }) {
  const [busy, setBusy] = useState(false)
  const [grande, setGrande] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useAtras(grande, () => setGrande(false))
  if (!p.foto_url && !admin) return null

  const hayRes = p.goles_a != null && p.goles_b != null
  const ganador = !hayRes ? null : p.goles_a > p.goles_b ? nombreEquipo('A', p.color_a) : p.goles_b > p.goles_a ? nombreEquipo('B', p.color_b) : null
  const titulo = !hayRes ? 'Foto del partido' : ganador ? `🏆 Ganadores: ${ganador}` : '🤝 Empate'

  const subir = async (e: any) => {
    const f: File | undefined = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setBusy(true)
    try {
      const blob = await preparar(f)
      const ruta = `${p.id}/foto.jpg`
      const up = await supabase.storage.from('partidos').upload(ruta, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' })
      if (up.error) throw up.error
      const url = supabase.storage.from('partidos').getPublicUrl(ruta).data.publicUrl + '?v=' + Date.now()
      const { error } = await supabase.from('partidos').update({ foto_url: url }).eq('id', p.id)
      if (error) throw error
      vibra(20)
      onCambio()
    } catch (err: any) {
      const m = String(err?.message || err)
      aviso(/bucket|foto_url|not found/i.test(m) ? 'No se pudo subir la foto. Inténtalo otra vez; si sigue igual, díselo al admin.' : 'No se pudo subir la foto: ' + m, 'error')
    }
    setBusy(false)
  }

  const quitar = async () => {
    if (!(await confirmar('¿Quitar la foto de este partido?', { si: 'Quitar' }))) return
    setBusy(true)
    await supabase.storage.from('partidos').remove([`${p.id}/foto.jpg`])
    const { error } = await supabase.from('partidos').update({ foto_url: null }).eq('id', p.id)
    setBusy(false)
    if (error) return aviso(error.message, 'error')
    onCambio()
  }

  return (
    <div className="card foto-partido mt14">
      <b>{titulo}</b>
      {p.foto_url ? (
        <button type="button" className="foto-partido-img" onClick={() => setGrande(true)} aria-label="Ver la foto en grande">
          <img src={p.foto_url} alt={titulo} loading="lazy" />
        </button>
      ) : (
        <div className="mut fs12 mt6">Sube la foto del equipo ganador y la verá todo el mundo en este partido.</div>
      )}
      {admin && (
        <div className="row mt8" style={{ gap: 8 }}>
          <button className="sec mini f1" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Subiendo…' : p.foto_url ? '📸 Cambiar foto' : '📸 Subir foto'}</button>
          {p.foto_url && <button className="sec mini" disabled={busy} onClick={quitar}>Quitar</button>}
          <input ref={input} type="file" accept="image/*" hidden onChange={subir} />
        </div>
      )}
      {grande && p.foto_url && (
        <div className="foto-grande" onClick={() => setGrande(false)} role="dialog" aria-label="Foto del partido">
          <img src={p.foto_url} alt={titulo} />
        </div>
      )}
    </div>
  )
}
