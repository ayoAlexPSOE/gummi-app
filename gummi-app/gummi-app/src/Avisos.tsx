import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { confirmar } from './dialogos'
import { Cargando } from './movil'
import { hace } from './util'

// «🏆 MVP del partido» -> ['🏆', 'MVP del partido']: el emoji del título hace de icono y no sale dos veces
const partirTitulo = (t: string): [string, string] => {
  const m = t.match(/^(\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}\p{Emoji_Modifier}]*)\s+(.+)$/u)
  return m ? [m[1], m[2]] : ['', t]
}

export default function Avisos({ onIr, onCambio }: { onIr: (destino: string | null, ref: number | null) => void; onCambio: () => void }) {
  const [lista, setLista] = useState<any[] | null>(null)
  const [fallo, setFallo] = useState(false)

  const cargar = async () => {
    const { data, error } = await supabase
      .from('notificaciones').select('*').order('created_at', { ascending: false }).limit(50)
    if (error) { setFallo(true); return }
    setLista(data || [])
  }
  useEffect(() => { cargar() }, [])

  const abrir = async (n: any) => {
    if (!n.leida) {
      // Se marca como leída por detrás para que el salto sea inmediato
      supabase.from('notificaciones').update({ leida: true }).eq('id', n.id).then(() => onCambio())
    }
    onIr(n.destino, n.ref)
  }
  const todasLeidas = async () => {
    await supabase.from('notificaciones').update({ leida: true }).eq('leida', false)
    await cargar()
    onCambio()
  }
  const borrarTodas = async () => {
    if (!(await confirmar('¿Borrar todos los avisos?', { si: 'Borrar', peligro: true }))) return
    await supabase.from('notificaciones').delete().gte('id', 0)
    await cargar()
    onCambio()
  }

  if (fallo) return <p className="mut">No se ha podido cargar. Cierra la app y vuelve a abrirla; si sigue igual, díselo al admin.</p>
  if (!lista) return <Cargando />

  return (
    <>
      <h2>Avisos</h2>
      {lista.length === 0 && <div className="vacio"><span>🔔</span><b>Sin avisos</b><div className="mut">Aquí te llegarán las convocatorias, los equipos, las votaciones y tus logros.</div></div>}
      {lista.map((n) => (
        <div key={n.id} className={'card clic ' + (n.leida ? '' : ' unread')} onClick={() => abrir(n)}>
          <div className="row nowrap arriba">
            <span className="aviso-ic">{partirTitulo(n.titulo)[0] || (n.destino === 'votar' ? '🗳️' : n.destino === 'logros' ? '🏅' : n.destino === 'sobre' ? '🎁' : n.destino === 'cartas' ? '🃏' : n.destino === 'apuestas' ? '🪙' : n.destino === 'quiniela' ? '🏟️' : '⚽')}</span>
            <span className="f1 min0">
              <b>{partirTitulo(n.titulo)[1]}</b>
              {n.cuerpo && <div className="mut">{n.cuerpo}</div>}
            </span>
            <span className="mut" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{hace(n.created_at)}</span>
          </div>
        </div>
      ))}
      {lista.length > 0 && (
        <div className="row mt14">
          {lista.some((n) => !n.leida) && <button className="sec f1" onClick={todasLeidas}>✓ Marcar leídas</button>}
          <button className="sec f1" onClick={borrarTodas}>🗑️ Borrar todas</button>
        </div>
      )}
    </>
  )
}
