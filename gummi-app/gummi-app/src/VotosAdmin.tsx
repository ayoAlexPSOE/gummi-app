// Panel del admin para ver quién ha votado qué a quién (solo si el ajuste está activado).
// Se elige una votación (la inicial o un partido) y se ve cada jugador con su nota media;
// al tocarlo se despliegan los votos que ha recibido o, en modo "emitidos", los que ha dado.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { horario } from './util'
import Avatar from './Avatar'

type Voto = { votante_id: string; votado_id: string; nota: number; partido_id: number | null }

export default function VotosAdmin({ perfiles }: { perfiles: any[] }) {
  const [votos, setVotos] = useState<Voto[] | null>(null)
  const [mvps, setMvps] = useState<any[]>([])
  const [partidos, setPartidos] = useState<any[]>([])
  const [todos, setTodos] = useState<any[]>(perfiles)
  const [sel, setSel] = useState<string>('ini')
  const [modo, setModo] = useState<'recibidos' | 'emitidos'>('recibidos')
  const [abierto, setAbierto] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const [a, b, c] = await Promise.all([
        supabase.from('votos').select('votante_id,votado_id,nota,partido_id').limit(5000),
        supabase.from('votos_mvp').select('votante_id,votado_id,partido_id').limit(5000),
        supabase.from('perfiles').select('id,nombre,apodo,foto_url,es_externo'),
      ])
      const vs: Voto[] = a.data || []
      setVotos(vs)
      setMvps(b.data || [])
      if (c.data) setTodos(c.data)
      const ids = [...new Set(vs.map((v) => v.partido_id).filter((x): x is number => x != null))]
      if (ids.length) {
        const p = await supabase.from('partidos').select('id,fecha,fecha_fin').in('id', ids).order('fecha', { ascending: false })
        setPartidos(p.data || [])
        // Si no hay votación inicial, se abre el partido más reciente
        if (!vs.some((v) => v.partido_id == null) && p.data?.length) setSel(String(p.data[0].id))
      }
    })()
  }, [])

  const nombre = (id: string) => { const p = todos.find((x) => x.id === id); return p ? p.apodo || p.nombre : '—' }
  const perfil = (id: string) => todos.find((x) => x.id === id) || { id, nombre: '?' }

  const deEsta = useMemo(
    () => (votos || []).filter((v) => (sel === 'ini' ? v.partido_id == null : v.partido_id === Number(sel))),
    [votos, sel]
  )

  // Una fila por jugador: recibidos (nota media que le han puesto) o emitidos (media que ha puesto)
  const filas = useMemo(() => {
    const m = new Map<string, Voto[]>()
    for (const v of deEsta) {
      const k = modo === 'recibidos' ? v.votado_id : v.votante_id
      m.set(k, [...(m.get(k) || []), v])
    }
    return [...m.entries()]
      .map(([id, vs]) => ({ id, vs: [...vs].sort((a, b) => Number(b.nota) - Number(a.nota)), media: vs.reduce((s, v) => s + Number(v.nota), 0) / vs.length }))
      .sort((a, b) => b.media - a.media)
  }, [deEsta, modo])

  const votantes = new Set(deEsta.map((v) => v.votante_id)).size
  const mvpEsta = sel === 'ini' ? [] : mvps.filter((m) => m.partido_id === Number(sel))
  const mvpCuenta = [...mvpEsta.reduce((m, x) => m.set(x.votado_id, (m.get(x.votado_id) || 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])

  if (!votos) return <p className="mut">Cargando votos…</p>
  if (votos.length === 0) return <p className="mut">Todavía no hay votos.</p>

  const hayIni = votos.some((v) => v.partido_id == null)

  return (
    <div className="va">
      <select value={sel} onChange={(e) => { setSel(e.target.value); setAbierto(null) }}>
        {hayIni && <option value="ini">Votación inicial</option>}
        {partidos.map((p) => <option key={p.id} value={p.id}>Partido · {horario(p)}</option>)}
      </select>

      <div className="grid2 mt8">
        <button className={'sec mini' + (modo === 'recibidos' ? ' on2' : '')} onClick={() => { setModo('recibidos'); setAbierto(null) }}>Votos recibidos</button>
        <button className={'sec mini' + (modo === 'emitidos' ? ' on2' : '')} onClick={() => { setModo('emitidos'); setAbierto(null) }}>Votos emitidos</button>
      </div>

      <div className="mut fs12 mt8">{votantes} {votantes === 1 ? 'persona ha votado' : 'personas han votado'} · {deEsta.length} votos</div>

      {mvpCuenta.length > 0 && (
        <div className="va-mvp">
          <b>👑 MVP</b>
          {mvpCuenta.map(([id, n]) => <span key={id} className="tag">{nombre(id)} · {n}</span>)}
        </div>
      )}

      <div className="va-lista">
        {filas.map((f) => {
          const open = abierto === f.id
          return (
            <div key={f.id} className={'va-fila' + (open ? ' open' : '')}>
              <button className="va-cab" onClick={() => setAbierto(open ? null : f.id)}>
                <Avatar p={perfil(f.id)} size={28} />
                <span className="f1 min0 va-nom">{nombre(f.id)}</span>
                <span className="mut fs12">{f.vs.length} {modo === 'recibidos' ? (f.vs.length === 1 ? 'voto' : 'votos') : (f.vs.length === 1 ? 'dado' : 'dados')}</span>
                <b className="va-media">{f.media.toFixed(1)}</b>
                <span className="va-flecha">{open ? '▴' : '▾'}</span>
              </button>
              {open && (
                <div className="va-votos">
                  {f.vs.map((v, i) => (
                    <div key={i} className="va-voto">
                      <span className="min0">{nombre(modo === 'recibidos' ? v.votante_id : v.votado_id)}</span>
                      <b className={'nota-' + (Number(v.nota) >= 7 ? 'alta' : Number(v.nota) >= 5 ? 'media' : 'baja')}>{Number(v.nota)}</b>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
