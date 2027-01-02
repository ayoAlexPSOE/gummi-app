// Ventana con el resumen de un partido ya jugado, lista para mandarla a WhatsApp.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase'
import { perfilesActivos } from './datos'
import { color, nombreEquipo } from './equipos'
import { mandarImagen } from './imagen'
import { useAtras, vibra } from './movil'
import { enLineas } from './OnceIdeal'
import { defRacha, listaRachas, traerRachas } from './rachas'
import { dibujarResumen, type DatosResumen, type GolR } from './resumen'
import { horario } from './util'

async function reunir(id: number): Promise<DatosResumen & { abierta: boolean }> {
  const [pp, pr, pa, ev, gp, mv, on] = await Promise.all([
    supabase.from('partidos').select('*').eq('id', id).single(),
    perfilesActivos(),
    supabase.from('participaciones').select('*').eq('partido_id', id),
    supabase.from('eventos').select('jugador_id,tipo').eq('partido_id', id),
    supabase.from('goles_propia').select('jugador_id').eq('partido_id', id),
    supabase.rpc('mvp_resultado', { p_partido: id }),
    supabase.rpc('once_ideal', { p_partido: id }),
  ])
  if (pp.error || pa.error || ev.error) throw new Error('No se ha podido cargar el partido')
  const p: any = pp.data
  const abierta = !!p.votacion_hasta && new Date(p.votacion_hasta).getTime() > Date.now()
  const perfil = (j: string) => (pr.data || []).find((x: any) => x.id === j)
  const ficha = (j: string) => ({ nombre: (perfil(j)?.apodo || perfil(j)?.nombre || 'Invitado') as string, foto: (perfil(j)?.foto_url || null) as string | null })
  const cuenta = (l: any[] | null, j: string, tipo?: string) => (l || []).filter((e) => e.jugador_id === j && (!tipo || e.tipo === tipo)).length
  const equipo = (e: 'A' | 'B') => {
    const col = e === 'A' ? p.color_a : p.color_b
    const lista: GolR[] = (pa.data || []).filter((x: any) => x.equipo === e)
      .map((x: any) => ({ ...ficha(x.jugador_id), g: cuenta(ev.data, x.jugador_id, 'gol'), a: cuenta(ev.data, x.jugador_id, 'asistencia'), pp: cuenta(gp.data, x.jugador_id) }))
      .sort((m: GolR, n: GolR) => n.g - m.g || n.a - m.a || m.nombre.localeCompare(n.nombre, 'es'))
    return { nombre: nombreEquipo(e, col), hex: color(col)?.hex || (e === 'A' ? '#3ddcff' : '#ff6fe0'), goles: p.goles_a == null ? 0 : e === 'A' ? p.goles_a : p.goles_b, lista }
  }
  const votos: any[] = abierta ? [] : mv.data || []
  const max = Math.max(0, ...votos.map((v) => v.num_votos))
  const jugaron = new Set((pa.data || []).map((x: any) => x.jugador_id))
  // Si las rachas fallan, el resumen sale sin ellas
  const rachas = await traerRachas(id).then((r) => listaRachas(r, (j) => jugaron.has(j) && !!perfil(j) && !perfil(j).es_externo), () => [])
  const [dia, hora] = horario(p, true).split(' · ')
  return {
    abierta,
    fecha: `${dia.replace(/^./, (c) => c.toUpperCase())}, ${hora.split('\u2060')[0]}`,
    lugar: p.lugar, foto: p.foto_url,
    a: equipo('A'), b: equipo('B'),
    mvp: max ? votos.filter((v) => v.num_votos === max).map((v) => ({ ...ficha(v.jugador_id), votos: v.num_votos })) : [],
    once: abierta ? [] : enLineas(on.data || []).map((l) => l.map((r: any) => ({ ...ficha(r.jugador_id), g: r.goles, a: r.asistencias, mvp: r.es_mvp }))),
    rachas: rachas.filter((x) => x.rachas[0].tipo !== 'viene').slice(0, 3)
      .map((x) => ({ emoji: defRacha(x.rachas[0].tipo).emoji, nombre: ficha(x.id).nombre, frase: defRacha(x.rachas[0].tipo).frase(x.rachas[0].n) })),
  }
}

export default function ResumenPartido({ id, onCerrar }: { id: number; onCerrar: () => void }) {
  const [d, setD] = useState<(DatosResumen & { abierta: boolean }) | null>(null)
  const [conFoto, setConFoto] = useState(true)
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null)
  const [fallo, setFallo] = useState('')
  const url = useRef('')
  useAtras(true, onCerrar)
  useEffect(() => { reunir(id).then(setD, (e) => setFallo(e?.message || 'No se ha podido hacer el resumen')) }, [id])
  useEffect(() => {
    if (!d) return
    let vivo = true
    setImg(null)
    dibujarResumen(conFoto ? d : { ...d, foto: null }).then((blob) => {
      if (!vivo) return
      URL.revokeObjectURL(url.current)
      url.current = URL.createObjectURL(blob)
      setImg({ url: url.current, blob })
    }, (e) => vivo && setFallo(e?.message || 'No se ha podido hacer el resumen'))
    return () => { vivo = false }
  }, [d, conFoto])
  useEffect(() => () => URL.revokeObjectURL(url.current), [])
  return createPortal(
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal resumen" role="dialog" aria-modal="true" aria-label="Resumen del partido" onClick={(e) => e.stopPropagation()}>
        <div className="resumen-ver">
          {fallo ? <p className="mut">{fallo}</p> : img ? <img src={img.url} alt="Resumen del partido" /> : <p className="mut">Haciendo el resumen…</p>}
        </div>
        {d?.abierta && <p className="mut">La votación sigue abierta. El MVP y el once ideal saldrán aquí cuando acabe.</p>}
        {d?.foto && <label className="resumen-foto"><input type="checkbox" checked={conFoto} onChange={(e) => setConFoto(e.target.checked)} /> Con la foto de los ganadores</label>}
        <div className="modal-botones">
          <button className="sec" onClick={onCerrar}>Cerrar</button>
          <button disabled={!img} onClick={() => { vibra(15); mandarImagen(img!.blob, `gummi-resumen-${id}.jpg`) }}>Compartir</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
