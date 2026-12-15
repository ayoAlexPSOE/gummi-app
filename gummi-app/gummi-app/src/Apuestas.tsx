// Apuestas con monedas de la app (nada de dinero real).
// Peña: apuestas a los partidos con equipos hechos, con cuotas automáticas (script 35).
// Liga: quiniela de 1ª División (llegará más adelante).
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase'
import { perfilesActivos } from './datos'
import { nombreEquipo, color } from './equipos'
import { horario } from './util'
import { aviso } from './dialogos'
import Avatar from './Avatar'
import QuinielaLiga from './QuinielaLiga'
import Leyenda from './Leyenda'
import Carta from './Carta'
import { pedirInclinacion, BANDERAS } from './EfectosExtra'
import EfectoCarta, { EFECTOS, COLORES_AURA, VARIANTES_FUEGO, type Efecto, type VarianteFuego } from './EfectoCarta'
import { medias } from './datos'

type Cuota = { mercado: string; opcion: string; etiqueta: string | null; cuota: number }
type Sel = Cuota & { partido: number; texto: string }

const num = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const monedas = (n: number) => n.toLocaleString('es-ES')
const MERCADO: Record<string, string> = { ganador: 'Quién gana', mas: 'Goles', menos: 'Goles', marca: 'Marca', mvp: 'MVP' }

export default function Apuestas({ yo }: { yo: any }) {
  const [vista, setVista] = useState<'pena' | 'liga' | 'leyenda'>('pena')
  const [saldo, setSaldo] = useState<number | null>(null)
  const [partidos, setPartidos] = useState<any[]>([])
  const [cuotas, setCuotas] = useState<Record<number, Cuota[]>>({})
  const [part, setPart] = useState<any[]>([])
  const [perfiles, setPerfiles] = useState<Map<string, any>>(new Map())
  const [mias, setMias] = useState<any[]>([])
  const [ranking, setRanking] = useState<any[]>([])
  const [boleto, setBoleto] = useState<Sel[]>([])
  const [importe, setImporte] = useState('50')
  const [enviando, setEnviando] = useState(false)
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({})
  const [falta, setFalta] = useState(false) // el script 35 aún no está
  // zona de prueba de efectos de carta (solo admin)
  const [efecto, setEfecto] = useState<Efecto | null>('fuego')
  const [colorAura, setColorAura] = useState(COLORES_AURA[0])
  const [varFuego, setVarFuego] = useState<VarianteFuego>('llamaradas')
  const [verPlantilla, setVerPlantilla] = useState(false)
  const [bandera, setBandera] = useState('es')
  const [miMedia, setMiMedia] = useState<number | null>(null)
  useEffect(() => { medias().then((m: any) => setMiMedia((m?.data || m || {})[yo.id] ?? null)).catch(() => {}) }, [yo.id])

  const cargar = async () => {
    const s = await supabase.rpc('mi_saldo')
    if (s.error) { setFalta(true); return }
    setSaldo(s.data as number)
    const [pr, per, ma, rk] = await Promise.all([
      supabase.from('partidos').select('*').eq('estado', 'equipos').gt('fecha', new Date().toISOString()).order('fecha'),
      perfilesActivos(),
      supabase.rpc('mis_apuestas'),
      supabase.rpc('ranking_monedas'),
    ])
    const ps = pr.data || []
    setPartidos(ps)
    setPerfiles(new Map((per.data || []).map((p: any) => [p.id, p])))
    setMias((ma.data as any[]) || [])
    setRanking((rk.data as any[]) || [])
    if (ps.length) {
      const ids = ps.map((p: any) => p.id)
      const [pa, ...cs] = await Promise.all([
        supabase.from('participaciones').select('partido_id,jugador_id,equipo').in('partido_id', ids),
        ...ids.map((id: number) => supabase.rpc('cuotas_partido', { p_partido: id })),
      ])
      setPart(pa.data || [])
      const m: Record<number, Cuota[]> = {}
      ids.forEach((id: number, i: number) => { m[id] = ((cs[i] as any).data || []).map((c: any) => ({ ...c, cuota: Number(c.cuota) })) })
      setCuotas(m)
    }
  }
  useEffect(() => { cargar() }, [])

  const nombre = (id: string) => { const p = perfiles.get(id); return p?.apodo || p?.nombre || '—' }
  const total = useMemo(() => boleto.reduce((a, s) => a * s.cuota, 1), [boleto])
  const imp = Math.max(0, Math.floor(Number(importe) || 0))

  const elegir = (p: any, c: Cuota, texto: string) => {
    setBoleto((b) => {
      const otros = b[0] && b[0].partido !== p.id ? [] : b // un boleto = un partido
      const ya = otros.find((s) => s.mercado === c.mercado && s.opcion === c.opcion)
      if (ya) return otros.filter((s) => s !== ya)
      // en ganador, goles (más/menos) y MVP solo una opción
      const grupo = (m: string) => (m === 'mas' || m === 'menos' ? 'goles' : m)
      const sinGrupo = ['ganador', 'goles', 'mvp'].includes(grupo(c.mercado)) ? otros.filter((s) => grupo(s.mercado) !== grupo(c.mercado)) : otros
      if (sinGrupo.length >= 6) { aviso('Como mucho 6 selecciones por apuesta', 'error'); return otros }
      return [...sinGrupo, { ...c, partido: p.id, texto }]
    })
  }

  const apostar = async () => {
    if (!boleto.length) return
    if (imp < 10) return aviso('La apuesta mínima es de 10 monedas', 'error')
    if (saldo != null && imp > saldo) return aviso('No tienes monedas suficientes', 'error')
    setEnviando(true)
    const r = await supabase.rpc('apostar', { p_partido: boleto[0].partido, p_importe: imp, p_sels: boleto.map((s) => ({ mercado: s.mercado, opcion: s.opcion })) })
    setEnviando(false)
    if (r.error) return aviso(r.error.message, 'error')
    aviso('¡Apuesta hecha! Suerte 🍀', 'ok')
    setBoleto([])
    cargar()
  }

  if (falta) return (
    <div className="page"><h2>Apuestas</h2><div className="card mut">Falta ejecutar el script 35 en Supabase.</div></div>
  )

  return (
    <div className="page apuestas">
      <div className="card ap-saldo">
        <div>
          <div className="mut">Tus monedas</div>
          <b>🪙 {saldo == null ? '…' : monedas(saldo)}</b>
        </div>
        <div className="mut ap-saldo-nota">Jugar un partido +50 · MVP +100<br />Nada de dinero real</div>
      </div>

      <div className="ap-seg">
        <button className={'sec' + (vista === 'pena' ? ' on2' : '')} onClick={() => setVista('pena')}>⚽ Peña</button>
        <button className={'sec' + (vista === 'liga' ? ' on2' : '')} onClick={() => setVista('liga')}>🏟️ Liga</button>
        <button className={'sec' + (vista === 'leyenda' ? ' on2' : '')} onClick={() => setVista('leyenda')}>🧩 Leyenda</button>
      </div>

      {yo.rol === 'admin' && (
        <>
          <h2>🧪 Efectos de carta (prueba)</h2>
          <div className="card efc-prueba">
            <div className="efc-prueba-carta">
              <EfectoCarta efecto={efecto} color={efecto === 'bandera' ? bandera : colorAura} fuego={varFuego}><Carta p={yo} nota={miMedia} skin={yo.carta} /></EfectoCarta>
            </div>
            <button className="sec mini" onClick={() => setVerPlantilla(!verPlantilla)}>{verPlantilla ? 'Ocultar plantilla' : '👀 Ver cómo queda en la plantilla'}</button>
            {verPlantilla && (
              <div className="efc-mini-grid">
                {['trofeo', 'oro', 'rayo', 'mvp', 'cristal', 'bronce'].map((sk, i) => (
                  <EfectoCarta key={sk} efecto={i % 2 === 0 ? efecto : null} color={efecto === 'bandera' ? bandera : colorAura} fuego={varFuego}><Carta p={yo} nota={miMedia} skin={sk} /></EfectoCarta>
                ))}
              </div>
            )}
            <div className="efc-prueba-botones">
              <button className={'sec' + (!efecto ? ' on2' : '')} onClick={() => setEfecto(null)}>Sin</button>
              {EFECTOS.map((e) => <button key={e.id} className={'sec' + (efecto === e.id ? ' on2' : '')} onClick={() => setEfecto(e.id)}>{e.nombre}</button>)}
            </div>
            {efecto === 'holo' && (
              <button className="sec mini" onClick={() => pedirInclinacion()}>📱 Que se mueva al inclinar el móvil</button>
            )}
            {(efecto === 'aura' || efecto === 'bengalas') && (
              <div className="efc-prueba-colores">
                {COLORES_AURA.map((c) => <button key={c} aria-label={'Color ' + c} className={c === colorAura ? 'on' : ''} style={{ background: c }} onClick={() => setColorAura(c)} />)}
              </div>
            )}
            {efecto === 'bandera' && (
              <div className="efc-prueba-variantes" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                {BANDERAS.map((b) => <button key={b.id} className={'sec mini' + (bandera === b.id ? ' on2' : '')} onClick={() => setBandera(b.id)}>{b.nombre}</button>)}
              </div>
            )}
            <div className="mut" style={{ fontSize: 12, textAlign: 'center' }}>Solo lo ves tú. Así se vería tu carta con cada efecto.</div>
          </div>
        </>
      )}

      {vista === 'leyenda' && <Leyenda onMonedas={() => supabase.rpc('mi_saldo').then((r) => r.data != null && setSaldo(r.data as number))} />}
      {vista === 'liga' && <QuinielaLiga yo={yo.id} onMonedas={() => supabase.rpc('mi_saldo').then((r) => r.data != null && setSaldo(r.data as number))} />}

      {vista === 'pena' && (
        <>
          {!partidos.length && <div className="card vacio"><span>🎲</span>No hay partidos abiertos. Las apuestas se abren cuando se hacen los equipos y se cierran a la hora del partido.</div>}

          {partidos.map((p) => {
            const cs = cuotas[p.id] || []
            const mio = part.find((x) => x.partido_id === p.id && x.jugador_id === yo.id)?.equipo as 'A' | 'B' | undefined
            const eq = (l: 'A' | 'B') => nombreEquipo(l, l === 'A' ? p.color_a : p.color_b)
            const enBoleto = (c: Cuota) => boleto.some((s) => s.partido === p.id && s.mercado === c.mercado && s.opcion === c.opcion)
            const boton = (c: Cuota, texto: string, corto = texto, bloq = false) => (
              <button key={c.mercado + c.opcion} className={'ap-cuota' + (enBoleto(c) ? ' sel' : '')} disabled={bloq} onClick={() => elegir(p, c, texto)}>
                <span>{corto}</span><b>{num(c.cuota)}</b>
              </button>
            )
            const lista = (m: 'marca' | 'mvp') => {
              const xs = cs.filter((c) => c.mercado === m).sort((a, b) => a.cuota - b.cuota)
              const clave = p.id + m
              const ver = abiertos[clave] ? xs : xs.slice(0, 6)
              return (
                <div className="ap-mercado">
                  <div className="ap-mercado-t">{m === 'marca' ? '⚽ Marca gol' : '⭐ MVP del partido'}</div>
                  <div className="ap-jugadores">
                    {ver.map((c) => (
                      <button key={c.opcion} className={'ap-jug' + (enBoleto(c) ? ' sel' : '')} onClick={() => elegir(p, c, (m === 'marca' ? 'Marca ' : 'MVP: ') + nombre(c.opcion))}>
                        <Avatar p={perfiles.get(c.opcion)} size={22} /><span className="ap-jug-n">{nombre(c.opcion)}</span><b>{num(c.cuota)}</b>
                      </button>
                    ))}
                  </div>
                  {xs.length > 6 && <button className="sec mini ap-mas" onClick={() => setAbiertos((a) => ({ ...a, [clave]: !a[clave] }))}>{abiertos[clave] ? 'Ver menos' : `Ver los ${xs.length}`}</button>}
                </div>
              )
            }
            const g = (o: string) => cs.find((c) => c.mercado === 'ganador' && c.opcion === o)
            const mas = cs.find((c) => c.mercado === 'mas'), menos = cs.find((c) => c.mercado === 'menos')
            return (
              <div className="card ap-partido" key={p.id}>
                <div className="ap-cab">
                  <b>{horario(p)}</b>
                  <span className="mut">{p.lugar || ''}</span>
                </div>
                <div className="ap-mercado">
                  <div className="ap-mercado-t">🏆 Quién gana</div>
                  <div className="ap-fila3">
                    {g('A') && boton(g('A')!, 'Ganan los ' + eq('A'), (color(p.color_a)?.emoji || '') + ' ' + eq('A'), !!mio && mio !== 'A')}
                    {g('X') && boton(g('X')!, 'Empate', 'Empate', !!mio)}
                    {g('B') && boton(g('B')!, 'Ganan los ' + eq('B'), (color(p.color_b)?.emoji || '') + ' ' + eq('B'), !!mio && mio !== 'B')}
                  </div>
                  {mio && <div className="mut ap-nota">Juegas este partido: en "quién gana" solo puedes ir con tu equipo.</div>}
                </div>
                {mas && menos && (
                  <div className="ap-mercado">
                    <div className="ap-mercado-t">🥅 Goles en total</div>
                    <div className="ap-fila2">{boton(mas, mas.etiqueta!)}{boton(menos, menos.etiqueta!)}</div>
                  </div>
                )}
                {lista('marca')}
                {lista('mvp')}
              </div>
            )
          })}

          <h2>Mis apuestas</h2>
          {!mias.length && <div className="card mut">Todavía no has apostado.</div>}
          {mias.length > 0 && (
            <div className="card ap-mias">
              {mias.map((a) => (
                <div key={a.id} className={'ap-mia ' + a.estado}>
                  <div className="ap-mia-sels">
                    {(a.selecciones || []).map((s: any, i: number) => (
                      <div key={i}>
                        <span className={'ap-res ' + (s.resultado || '')}>{s.resultado === 'ganada' ? '✓' : s.resultado === 'perdida' ? '✗' : s.resultado === 'anulada' ? '–' : '·'}</span>{' '}
                        {s.mercado === 'ganador' ? (s.opcion === 'X' ? 'Empate' : 'Gana equipo ' + s.opcion)
                          : s.mercado === 'mas' ? 'Más de ' + String(s.opcion).replace('.', ',') + ' goles'
                          : s.mercado === 'menos' ? 'Menos de ' + String(s.opcion).replace('.', ',') + ' goles'
                          : (MERCADO[s.mercado] + ': ' + nombre(s.opcion))}
                        <span className="mut"> · {num(Number(s.cuota))}</span>
                      </div>
                    ))}
                  </div>
                  <div className="ap-mia-der">
                    <b>{a.estado === 'ganada' ? '+' + monedas(a.pago) : a.estado === 'perdida' ? '−' + monedas(a.importe) : a.estado === 'anulada' ? 'Devuelta' : monedas(a.importe)}</b>
                    <span className="mut">{a.estado === 'pendiente' ? `paga ${monedas(Math.floor(a.importe * Number(a.cuota)))}` : 'cuota ' + num(Number(a.cuota))}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h2>Los más ricos</h2>
          <div className="card">
            {ranking.slice(0, 10).map((r, i) => (
              <div key={r.jugador_id} className={'ap-rico' + (r.jugador_id === yo.id ? ' yo' : '')}>
                <span className="ap-pos">{i + 1}</span><Avatar p={perfiles.get(r.jugador_id)} size={26} />
                <span className="ap-jug-n">{nombre(r.jugador_id)}</span><b>🪙 {monedas(r.saldo)}</b>
              </div>
            ))}
            {!ranking.length && <div className="mut">Aún nadie tiene monedas: se reparten al entrar aquí por primera vez.</div>}
          </div>
        </>
      )}

      {boleto.length > 0 && createPortal(
        <div className="ap-boleto">
          <div className="ap-boleto-sels">
            {boleto.map((s) => (
              <div key={s.mercado + s.opcion} className="ap-boleto-sel">
                <span>{s.texto}</span><b>{num(s.cuota)}</b>
                <button className="ap-quitar" aria-label="Quitar" onClick={() => setBoleto((b) => b.filter((x) => x !== s))}>✕</button>
              </div>
            ))}
          </div>
          <div className="ap-boleto-pie">
            <div className="ap-imp">
              <input inputMode="numeric" value={importe} onChange={(e) => setImporte(e.target.value.replace(/\D/g, ''))} aria-label="Monedas a apostar" />
              {[10, 50, 100].map((n) => <button key={n} className="sec mini" onClick={() => setImporte(String(n))}>{n}</button>)}
            </div>
            <div className="ap-total">
              <span className="mut">{boleto.length > 1 ? 'Combinada' : 'Cuota'} {num(total)}</span>
              <b>Ganas 🪙 {monedas(Math.floor(imp * total))}</b>
            </div>
          </div>
          <button className="ap-apostar" disabled={enviando} onClick={apostar}>{enviando ? 'Apostando…' : `Apostar ${monedas(imp)} 🪙`}</button>
        </div>,
        document.body,
      )}
    </div>
  )
}
