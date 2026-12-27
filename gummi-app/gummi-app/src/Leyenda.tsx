// "Adivina la leyenda": juego diario tipo Wordle (script 38).
// Escribes un futbolista y cada casilla te dice si coincide con la leyenda del día:
// verde = igual, amarillo = cerca (mismo continente, ±3 años, jugó en ese club pero no es el suyo principal), gris = no.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { aviso } from './dialogos'

const BANDERA: Record<string, string> = {
  ESP: '🇪🇸', ARG: '🇦🇷', BRA: '🇧🇷', FRA: '🇫🇷', POR: '🇵🇹', ITA: '🇮🇹', GER: '🇩🇪', ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', NED: '🇳🇱', SWE: '🇸🇪', CRO: '🇭🇷', POL: '🇵🇱',
  UKR: '🇺🇦', CZE: '🇨🇿', BUL: '🇧🇬', ROU: '🇷🇴', BEL: '🇧🇪', NOR: '🇳🇴', DEN: '🇩🇰', WAL: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', HUN: '🇭🇺', RUS: '🇷🇺', SVN: '🇸🇮', SRB: '🇷🇸',
  URU: '🇺🇾', COL: '🇨🇴', MEX: '🇲🇽', CHI: '🇨🇱', EGY: '🇪🇬', CIV: '🇨🇮', CMR: '🇨🇲', LBR: '🇱🇷', SEN: '🇸🇳', MAR: '🇲🇦', ALG: '🇩🇿', NGA: '🇳🇬', KOR: '🇰🇷',
}
const COLS: [string, string][] = [['c_pais', 'País'], ['c_posicion', 'Pos.'], ['c_liga', 'Liga'], ['c_club', 'Club'], ['c_nacimiento', 'Año'], ['c_mundial', 'Mundial']]
const CUADRO: Record<string, string> = { verde: '🟩', amarillo: '🟨', gris: '⬛' }
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function valor(i: any, c: string) {
  if (c === 'c_pais') return <span className="ly-bandera" title={i.pais}>{BANDERA[i.pais] || i.pais}</span>
  if (c === 'c_posicion') return i.posicion
  if (c === 'c_liga') return i.liga
  if (c === 'c_club') return i.club
  if (c === 'c_nacimiento') return <>{i.nacimiento}{i.flecha === 'arriba' ? ' ↑' : i.flecha === 'abajo' ? ' ↓' : ''}</>
  return i.mundial ? 'Sí' : 'No'
}

// Gummis según el intento en que aciertas (script 55)
const PREMIOS = [50, 43, 35, 30, 25, 20, 15, 10]

export default function Leyenda({ onMonedas }: { onMonedas?: () => void }) {
  const [lista, setLista] = useState<any[]>([])
  const [estado, setEstado] = useState<any>(null)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [falta, setFalta] = useState(false)

  useEffect(() => {
    supabase.rpc('leyenda_hoy').then((r) => { if (r.error) setFalta(true); else setEstado(r.data) })
    supabase.from('leyendas').select('id,nombre,pais').order('nombre').then((r) => setLista(r.data || []))
  }, [])

  const probados = new Set((estado?.intentos || []).map((i: any) => i.id))
  const sugerencias = useMemo(() => {
    const t = sinTildes(texto.trim())
    if (t.length < 2) return []
    return lista.filter((l) => !probados.has(l.id) && (sinTildes(l.nombre).startsWith(t) || sinTildes(l.nombre).split(/[\s-]+/).some((p) => p.startsWith(t)))).slice(0, 6)
  }, [texto, lista, estado])

  const probar = async (id: number) => {
    setEnviando(true); setTexto('')
    const r = await supabase.rpc('leyenda_intentar', { p_leyenda: id })
    setEnviando(false)
    if (r.error) return aviso(r.error.message, 'error')
    setEstado(r.data)
    if ((r.data as any).acertado) onMonedas?.()
  }

  const compartir = async () => {
    const e = estado
    const filas = e.intentos.map((i: any) => COLS.map(([c]) => CUADRO[i[c]]).join('')).join('\n')
    const txt = `Gummi · Adivina la leyenda #${e.numero} ${e.acertado ? e.intentos.length : 'X'}/${e.max}\n${filas}`
    try {
      if (navigator.share) await navigator.share({ text: txt })
      else { await navigator.clipboard.writeText(txt); aviso('Copiado: pégalo en el grupo', 'ok') }
    } catch { /* cancelado */ }
  }

  if (falta) return <div className="card mut">No se ha podido cargar. Cierra la app y vuelve a abrirla; si sigue igual, díselo al admin.</div>
  if (!estado) return <div className="card mut">Cargando…</div>

  const quedan = estado.max - estado.intentos.length
  const premio = PREMIOS[estado.intentos.length] ?? 0

  return (
    <div className="leyenda">
      <div className="card ly-cab">
        <div>
          <b>Adivina la leyenda #{estado.numero}</b>
          <div className="mut">{estado.terminado ? 'Vuelve mañana a las 00:00' : `${quedan === 1 ? 'Último intento' : quedan + ' intentos'} · ahora vale ${premio} 🪙`}</div>
        </div>
        {estado.racha > 0 && <div className="ly-racha">🔥 {estado.racha}</div>}
      </div>

      {!estado.terminado && (
        <div className="ly-buscar">
          <input placeholder="Escribe un futbolista…" value={texto} disabled={enviando} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
          {sugerencias.length > 0 && (
            <div className="ly-sug">
              {sugerencias.map((s) => (
                <button key={s.id} onClick={() => probar(s.id)}><span>{BANDERA[s.pais] || ''}</span>{s.nombre}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {!estado.terminado && (
        <div className="ly-pistas">
          {(estado.pistas || []).map((t: string, i: number) => <div key={i} className="ly-pista">💡 {t}</div>)}
          {(estado.pistas || []).length < 2 && (
            <div className="mut ly-pista-sig">
              {(() => { const f = estado.intentos.length; const falta = f < 3 ? 3 - f : 5 - f; return `💡 Pista en ${falta} ${falta === 1 ? 'fallo' : 'fallos'} más` })()}
            </div>
          )}
        </div>
      )}

      {estado.terminado && estado.solucion && (
        <div className={'card ly-fin' + (estado.acertado ? ' bien' : '')}>
          <div className="mut">{estado.acertado ? `¡Acertado en ${estado.intentos.length}! +${PREMIOS[estado.intentos.length - 1]} 🪙` : 'Era…'}</div>
          <b>{BANDERA[estado.solucion.pais] || ''} {estado.solucion.nombre}</b>
          <button className="sec" onClick={compartir}>Compartir en el grupo</button>
        </div>
      )}

      <div className="ly-tabla">
        <div className="ly-fila ly-titulos">{COLS.map(([c, t]) => <span key={c}>{t}</span>)}</div>
        {[...estado.intentos].reverse().map((i: any) => (
          <div key={i.id} className="ly-intento">
            <div className="ly-nombre">{i.nombre}</div>
            <div className="ly-fila">
              {COLS.map(([c]) => <span key={c} className={'ly-c ' + i[c]}>{valor(i, c)}</span>)}
            </div>
          </div>
        ))}
        {!estado.intentos.length && <div className="mut ly-ayuda">🟩 coincide · 🟨 cerca (mismo continente, ±3 años o jugó en ese club, pero no es el principal) · ⬛ no. Las flechas del año dicen si la leyenda nació antes ↓ o después ↑.</div>}
      </div>
    </div>
  )
}
