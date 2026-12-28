// Penaltis entre jugadores (script 67). Cada uno elige 5 tiros y 5 paradas: izquierda, centro o derecha,
// siempre según se ve en la pantalla. Es gol si el portero no va a ese lado. Si empatan tras los 5, no gana nadie. Máximo 200 Gummis y 5 tandas al día.
// Lo que ha elegido el otro no llega al móvil hasta que la tanda se ha jugado.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase'
import { perfilesActivos } from './datos'
import { aviso, confirmar } from './dialogos'
import { compartir, useAMedias, useAtras, vibra } from './movil'
import { miles } from './util'
import { BETA } from './version'
import { quitarLimitePruebas, reiniciarPruebas, retoDePrueba } from './pruebas'
import Avatar from './Avatar'
import Escena, { CARRERA, COLOR_A, COLOR_B, LADOS, esGol, flecha, type EscenaRef, type Lado } from './PenaltisEscena'

const MAQUINA = 'maquina'
const APUESTAS = [0, 25, 50, 100, 150, 200]
const AL_DIA = 5
const azar = () => LADOS[Math.floor(Math.random() * 3)][0]
const azar5 = () => Array.from({ length: 5 }, azar).join('')
const golesDe = (t: string, p: string) => [...t].filter((x, i) => esGol(x, p[i])).length

// Tanda contra la máquina: igual que la del servidor, pero aquí y sin Gummis
function tandaMaquina(yo: string, tiros: string, paradas: string, importe = 0) {
  const d: any = { id: 'm' + Date.now(), retador: yo, rival: MAQUINA, importe, estado: 'jugado', visto: true,
    tiros_a: tiros, paradas_a: paradas, tiros_b: azar5(), paradas_b: azar5() }
  const a = golesDe(d.tiros_a, d.paradas_b), b = golesDe(d.tiros_b, d.paradas_a)
  return { ...d, goles_a: a, goles_b: b, ganador: a > b ? yo : b > a ? MAQUINA : null }
}

// Pruebas del admin: busca una tanda que acabe como se pide
function tandaDePrueba(yo: string, como: 'gana' | 'pierde' | 'empate') {
  for (;;) {
    const d = tandaMaquina(yo, azar5(), azar5(), 100)
    if ((d.ganador === yo ? 'gana' : d.ganador ? 'pierde' : 'empate') === como) return d
  }
}

type Duelo = { modo: 'retar' | 'responder' | 'maquina'; rival: string; importe: number; id?: number }

export default function Penaltis({ yo, saldo, onSaldo }: { yo: any; saldo: number | null; onSaldo: () => void }) {
  const [perfiles, setPerfiles] = useState<any[]>([])
  const [duelos, setDuelos] = useState<any[] | null>(null)
  const [rk, setRk] = useState<any[]>([])
  const [quedanHoy, setQuedanHoy] = useState(AL_DIA)
  const [falta, setFalta] = useState(false)
  const [eligiendo, setEligiendo] = useState<{ rival?: string; importe?: number } | null>(null) // ventana de rival y Gummis
  const [duelo, setDuelo] = useState<Duelo | null>(null) // eligiendo tiros y paradas
  const [tanda, setTanda] = useState<any>(null) // viendo una tanda
  const [busy, setBusy] = useState(false)
  const [suerte] = useState(Math.random) // qué compañero sale de portero en la portada
  const [todas, setTodas] = useState(false)
  const [retoPrueba, setRetoPrueba] = useState(false) // solo admin: la máquina te reta, de mentira

  const cargar = async () => {
    const [m, r, p, q] = await Promise.all([supabase.rpc('penaltis_mios'), supabase.rpc('penaltis_ranking'), perfilesActivos(), supabase.rpc('penaltis_quedan')])
    if (m.error || q.error) { setFalta(true); return }
    setQuedanHoy(Number(q.data))
    setFalta(false)
    setDuelos((m.data as any[]) || []); setRk((r.data as any[]) || []); setPerfiles(p.data || [])
  }
  useEffect(() => { cargar() }, [])

  const de = (id: string) => (id === MAQUINA ? { id: MAQUINA, apodo: 'La máquina' } : id === yo.id ? yo : perfiles.find((p) => p.id === id)) || { nombre: 'Jugador' }
  const nom = (id: string) => { const p: any = de(id); return p.apodo || p.nombre }
  const rivales = perfiles.filter((p) => p.id !== yo.id && p.user_id && !p.es_externo)

  const enviar = async (tiros: string, paradas: string) => {
    if (!duelo || busy) return
    if (duelo.modo === 'maquina') { setDuelo(null); setRetoPrueba(false); setTanda(tandaMaquina(yo.id, tiros, paradas, duelo.importe)); return }
    setBusy(true)
    const r = duelo.modo === 'retar'
      ? await supabase.rpc('penalti_retar', { p_rival: duelo.rival, p_importe: duelo.importe, p_tiros: tiros, p_paradas: paradas })
      : await supabase.rpc('penalti_responder', { p_id: duelo.id, p_tiros: tiros, p_paradas: paradas })
    setBusy(false)
    if (r.error) { aviso(r.error.message, 'error'); cargar(); return }
    setDuelo(null)
    if (duelo.modo === 'retar') { aviso(BETA ? `🥅 ${nom(duelo.rival)} ya ha respondido` : `🥅 Reto enviado a ${nom(duelo.rival)}. Tiene 48 horas`, 'ok'); onSaldo() }
    else setTanda(r.data) // el saldo se pone al día al acabar, para no destripar el resultado
    cargar()
  }
  const quitar = async (d: any) => {
    if (d.prueba) { setRetoPrueba(false); return }
    const mio = d.retador === yo.id
    if (!(await confirmar(mio ? `¿Cancelar el reto a ${nom(d.rival)}?` : `¿Rechazar el reto de ${nom(d.retador)}?`, { si: mio ? 'Cancelar reto' : 'Rechazar', no: 'Volver', peligro: true }))) return
    const r = await supabase.rpc('penalti_rechazar', { p_id: d.id })
    if (r.error) aviso(r.error.message, 'error')
    onSaldo(); cargar()
  }
  const finTanda = async (revancha?: boolean) => {
    const d = tanda
    setTanda(null)
    if (d.id > 0 && !d.visto) await supabase.rpc('penalti_visto', { p_id: d.id })
    onSaldo(); cargar()
    if (!revancha) return
    const otro = d.retador === yo.id ? d.rival : d.retador
    if (otro === MAQUINA) setDuelo({ modo: 'maquina', rival: MAQUINA, importe: d.importe })
    else desafiar({ rival: otro, importe: d.importe })
  }
  const SIN_TANDAS = `Ya has jugado tus ${AL_DIA} tandas de hoy. Mañana tienes otras ${AL_DIA}`
  const desafiar = (x: { rival?: string; importe?: number }) => (quedanHoy > 0 ? setEligiendo(x) : aviso(SIN_TANDAS, 'error'))
  const responder = (d: any) => {
    if (d.prueba) { setDuelo({ modo: 'maquina', rival: MAQUINA, importe: d.importe }); return }
    if (quedanHoy < 1) return aviso(SIN_TANDAS, 'error')
    if (d.importe > 0 && saldo != null && saldo < d.importe) return aviso(`Necesitas ${miles(d.importe)} Gummis para aceptar`, 'error')
    setDuelo({ modo: 'responder', rival: d.retador, importe: d.importe, id: d.id })
  }

  if (falta) return <div className="card vacio"><span>🥅</span><b>Los penaltis aún no están listos</b><div className="mut">Falta un paso en la base de datos. Díselo al admin.</div></div>
  if (!duelos) return <div className="card mut">Cargando…</div>

  const meRetan = duelos.filter((d) => d.estado === 'pendiente' && d.rival === yo.id)
  if (retoPrueba) meRetan.unshift({ id: 'prueba', prueba: true, retador: MAQUINA, rival: yo.id, importe: 100, caduca: new Date(Date.now() + 48 * 3600000 - 1000).toISOString() })
  const espero = duelos.filter((d) => d.estado === 'pendiente' && d.retador === yo.id)
  const porVer = duelos.filter((d) => d.estado === 'jugado' && !d.visto)
  const vistas = duelos.filter((d) => d.estado === 'jugado' && d.visto)
  const tabla = [...rk].filter((r) => perfiles.some((p) => p.id === r.jugador_id))
    .sort((a, b) => b.ganados - a.ganados || b.ganados / b.jugados - a.ganados / a.jugados || b.goles - a.goles)
  const quedan = (d: any) => { const h = Math.floor((new Date(d.caduca).getTime() - Date.now()) / 3600000); return h < 1 ? 'menos de 1 h' : `${h} h` }
  const bote = (d: any) => (d.importe > 0 ? `${miles(d.importe)} 🪙 cada uno` : 'Amistoso')

  return (
    <div className="penaltis">
      <div className="card pn-portada">
        <div className="pn-portada-img"><Escena portero={{ p: rivales[Math.floor(suerte * rivales.length)] || de(MAQUINA), color: COLOR_B }} tirador={{ p: yo, color: COLOR_A }} /></div>
        <b className="pn-t">Tanda de penaltis</b>
        <p className="mut m0">Reta a cualquiera de la peña. Cada uno elige 5 tiros y 5 paradas: es gol si el portero no va a ese lado.</p>
        <div className="pn-dos">
          <button onClick={() => desafiar({})}>🥅 Desafiar</button>
          <button className="sec" onClick={() => setDuelo({ modo: 'maquina', rival: MAQUINA, importe: 0 })}>🤖 Entrenar</button>
        </div>
        <p className="mut m0 fs12 pn-hoy">{quedanHoy > 0 ? `Hoy te ${quedanHoy === 1 ? 'queda 1 tanda' : `quedan ${quedanHoy} tandas`} de ${AL_DIA}.` : `Ya has jugado tus ${AL_DIA} tandas de hoy.`} Entrenar no gasta.</p>
      </div>

      {porVer.map((d) => (
        <button key={d.id} className="pn-aviso" onClick={() => setTanda(d)}>
          <Avatar p={de(d.rival)} size={40} />
          <span><b>{nom(d.rival)} ha tirado</b><i>{bote(d)} · toca para ver cómo ha quedado</i></span><em>▶</em>
        </button>
      ))}
      {meRetan.map((d) => (
        <div key={d.id} className="card pn-reto">
          <Avatar p={de(d.retador)} size={40} />
          <div className="f1 min0"><b>{nom(d.retador)} te reta</b><div className="mut">{bote(d)} · te quedan {quedan(d)}</div></div>
          <div className="pn-dos"><button className="sec" onClick={() => quitar(d)}>Rechazar</button><button onClick={() => responder(d)}>Aceptar</button></div>
        </div>
      ))}

      {espero.length > 0 && <>
        <h2>Esperando respuesta</h2>
        <div className="card">
          {espero.map((d) => (
            <div key={d.id} className="fila pn-fila"><Avatar p={de(d.rival)} size={30} /><span className="f1 min0"><b>{nom(d.rival)}</b><div className="mut fs12">{bote(d)} · caduca en {quedan(d)}</div></span><button className="sec mini" onClick={() => quitar(d)}>Cancelar</button></div>
          ))}
        </div>
      </>}

      {vistas.length > 0 && <>
        <h2>Tus tandas</h2>
        <div className="card">
          {vistas.slice(0, todas ? 30 : 5).map((d) => {
            const soyA = d.retador === yo.id, otro = soyA ? d.rival : d.retador, gano = d.ganador === yo.id, empate = !d.ganador
            return (
              <button key={d.id} className="fila pn-fila pn-vista" onClick={() => setTanda(d)}>
                <span className={'chip ' + (empate ? 'E' : gano ? 'V' : 'D')}>{empate ? 'E' : gano ? 'V' : 'D'}</span><Avatar p={de(otro)} size={30} />
                <span className="f1 min0"><b>{nom(otro)}</b><div className="mut fs12">{!d.importe ? 'Amistoso' : empate ? 'Empate, Gummis devueltos' : `${gano ? '+' : '−'}${miles(d.importe)} 🪙`}</div></span>
                <b className="pn-res">{soyA ? d.goles_a : d.goles_b}–{soyA ? d.goles_b : d.goles_a}</b>
              </button>
            )
          })}
          {vistas.length > 5 && !todas && <button className="sec pn-mas" onClick={() => setTodas(true)}>Ver más</button>}
        </div>
      </>}

      {tabla.length > 0 && <>
        <h2>Clasificación</h2>
        <div className="card">
          <div className="pn-rk pn-rk-t mut"><span /><span /><span>V-E-D</span><span>Goles</span><span>Paradas</span></div>
          {tabla.map((r, i) => (
            <div key={r.jugador_id} className={'pn-rk' + (r.jugador_id === yo.id ? ' yo' : '')}>
              <span className="mut">{i + 1}</span><span className="pn-rk-n"><Avatar p={de(r.jugador_id)} size={26} /><b>{nom(r.jugador_id)}</b></span>
              <b>{r.ganados}-{r.empates}-{r.jugados - r.ganados - r.empates}</b><span>{r.goles}</span><span>{r.paradas}</span>
            </div>
          ))}
        </div>
      </>}

      {yo.rol === 'admin' && <>
        <h2>Pruebas</h2>
        <div className="card pn-pruebas">
          <p className="mut m0">Solo lo ves tú. Contra la máquina: no cambia tu saldo, no avisa a nadie y no cuenta para la clasificación.</p>
          <div className="pn-dos">
            <button className="sec" onClick={() => { setRetoPrueba(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>📨 Que me rete la máquina</button>
            <button className="sec" onClick={() => setDuelo({ modo: 'maquina', rival: MAQUINA, importe: 100 })}>🪙 Jugar con 100</button>
            <button className="sec" onClick={() => setTanda(tandaDePrueba(yo.id, 'gana'))}>🏆 Ver ganar</button>
            <button className="sec" onClick={() => setTanda(tandaDePrueba(yo.id, 'pierde'))}>😭 Ver perder</button>
            <button className="sec" onClick={() => setTanda(tandaDePrueba(yo.id, 'empate'))}>🤝 Ver empate</button>
          </div>
          {BETA && <>
            <p className="mut m0">Los Gummis de esta versión son aparte: gastes lo que gastes aquí, los tuyos de verdad no se mueven. Si desafías a alguien, responde solo, al azar, y a él no le llega nada.</p>
            <div className="pn-dos">
              <button className="sec" onClick={() => { const x = rivales[Math.floor(Math.random() * rivales.length)]; if (x) { retoDePrueba(x.id, APUESTAS[Math.floor(Math.random() * APUESTAS.length)]); cargar(); window.scrollTo({ top: 0, behavior: 'smooth' }) } }}>📨 Que me rete alguien</button>
              <button className="sec" onClick={() => { quitarLimitePruebas(); cargar(); aviso('Otra vez 5 tandas', 'ok') }}>🔓 Quitar el límite</button>
              <button className="sec" onClick={async () => { if (await confirmar('¿Empezar de cero las pruebas? Se borran los duelos de prueba y vuelves a tener 10.000 Gummis de prueba.', { si: 'Empezar de cero' })) { reiniciarPruebas(); onSaldo(); cargar() } }}>↻ De cero</button>
            </div>
          </>}
        </div>
      </>}

      {eligiendo && <ElegirRival rivales={rivales} rk={rk} saldo={saldo} inicial={eligiendo} ocupados={espero.map((d) => d.rival)}
        onCerrar={() => setEligiendo(null)} onListo={(rival, importe) => { setEligiendo(null); setDuelo({ modo: 'retar', rival, importe }) }} />}
      {duelo && <Elegir key={duelo.modo + (duelo.id ?? duelo.rival)} yo={yo} duelo={duelo} rival={de(duelo.rival)} datos={rk.find((r) => r.jugador_id === duelo.rival)} busy={busy} onCerrar={() => setDuelo(null)} onListo={enviar} />}
      {tanda && <Tanda key={tanda.id} d={tanda} yo={yo.id} de={de} nom={nom} onFin={finTanda} />}
    </div>
  )
}

// ---------- 1. A quién y cuánto ----------
function ElegirRival({ rivales, rk, saldo, inicial, ocupados, onCerrar, onListo }: { rivales: any[]; rk: any[]; saldo: number | null; inicial: { rival?: string; importe?: number }; ocupados: string[]; onCerrar: () => void; onListo: (r: string, imp: number) => void }) {
  const [rival, setRival] = useState(inicial.rival && !ocupados.includes(inicial.rival) ? inicial.rival : '')
  const [importe, setImporte] = useState(saldo != null && (inicial.importe || 0) > saldo ? 0 : inicial.importe || 0)
  useAtras(true, onCerrar)
  const h = rk.find((r) => r.jugador_id === rival)
  const nombre = (id: string) => { const p = rivales.find((x) => x.id === id); return p?.apodo || p?.nombre }
  return createPortal(
    <div className="modal-fondo pn-modal" onClick={onCerrar}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Retar a penaltis" onClick={(e) => e.stopPropagation()}>
        <b className="pn-t">¿A quién retas?</b>
        <div className="pn-rivales">
          {rivales.map((p) => (
            <button key={p.id} className={'sec' + (rival === p.id ? ' on2' : '')} disabled={ocupados.includes(p.id)} aria-pressed={rival === p.id} onClick={() => { vibra(8); setRival(p.id) }}>
              <Avatar p={p} size={36} /><span>{p.apodo || p.nombre}</span>{ocupados.includes(p.id) && <i>Ya retado</i>}
            </button>
          ))}
          {!rivales.length && <p className="mut">Todavía no hay nadie más con cuenta.</p>}
        </div>
        {h && h.le_ganas + h.te_gana > 0 && <p className="mut m0">Contra {nombre(rival)}: has ganado {h.le_ganas} y has perdido {h.te_gana}.</p>}
        <b>¿Cuántos Gummis pone cada uno?</b>
        <div className="pn-importes">
          {APUESTAS.map((n) => <button key={n} className={'sec' + (importe === n ? ' on2' : '')} disabled={n > 0 && saldo != null && n > saldo} aria-pressed={importe === n} onClick={() => { vibra(8); setImporte(n) }}>{n ? miles(n) : 'Nada'}</button>)}
        </div>
        <p className="mut m0">{importe ? `El que gane se lleva ${miles(importe * 2)} 🪙. Si empatáis o no responde en 48 horas, te los devolvemos.` : 'Amistoso: cuenta para la clasificación, pero no os jugáis Gummis.'}</p>
        {BETA && <p className="pn-ojo">🧪 Versión de pruebas: responde solo, al azar, y a él no le llega nada.</p>}
        <div className="modal-botones"><button className="sec" onClick={onCerrar}>Cancelar</button><button disabled={!rival} onClick={() => onListo(rival, importe)}>Elegir tiros</button></div>
      </div>
    </div>, document.body)
}

// Marcas de lo elegido: ← ↑ →
const Huecos = ({ v, n = 5 }: { v: string; n?: number }) => (
  <div className="pn-huecos">{Array.from({ length: n }, (_, i) => <span key={i} className={v[i] ? 'puesto' : i === v.length ? 'toca' : ''}>{flecha(v[i]) || i + 1}</span>)}</div>
)

// ---------- 2. Elegir 5 tiros y 5 paradas ----------
function Elegir({ yo, duelo, rival, datos, busy, onCerrar, onListo }: { yo: any; duelo: Duelo; rival: any; datos: any; busy: boolean; onCerrar: () => void; onListo: (t: string, p: string) => void }) {
  const [fase, setFase] = useState<'tiros' | 'paradas'>('tiros')
  const [tiros, setTiros] = useState('')
  const [paradas, setParadas] = useState('')
  const escena = useRef<EscenaRef>(null)
  const tirando = fase === 'tiros'
  const v = tirando ? tiros : paradas
  const set = tirando ? setTiros : setParadas
  const nombre = rival.apodo || rival.nombre
  const miColor = duelo.modo === 'responder' ? COLOR_B : COLOR_A // el que reta va de azul
  useAMedias(true)
  useAtras(true, onCerrar)

  const elegir = (l: Lado) => {
    if (v.length >= 5) return
    vibra(10)
    set(v + l)
    if (tirando) escena.current?.apuntar(l); else escena.current?.estirarse(l)
  }
  const cambiarFase = (f: 'tiros' | 'paradas') => { escena.current?.colocar(); setFase(f) }

  // Por dónde suele ir el rival (a partir de 2 tandas): para elegir tiros importa por dónde para, y al revés
  const cuenta: number[] | null = datos && datos.jugados >= 2 ? (tirando ? [datos.para_i, datos.para_c, datos.para_d] : [datos.tira_i, datos.tira_c, datos.tira_d]) : null
  const suma = cuenta?.reduce((a, b) => a + b, 0) || 1

  return createPortal(
    <div className="pn-pantalla" role="dialog" aria-modal="true" aria-label={tirando ? 'Elige tus tiros' : 'Elige tus paradas'}>
      <div className="pn-cab"><button className="sec mini" onClick={onCerrar}>✕ Salir</button><span className="mut">Contra <b>{nombre}</b>{duelo.importe > 0 ? ` · ${miles(duelo.importe)} 🪙` : ''}</span></div>
      <div className="pn-centro">
        <div className="pn-titular"><b className="pn-t">{tirando ? '⚽ ¿Dónde la pones?' : '🧤 ¿Hacia dónde te tiras?'}</b><span className="mut">{v.length < 5 ? `${tirando ? 'Tiro' : 'Parada'} ${v.length + 1} de 5 · toca la portería` : tirando ? 'Tus 5 tiros están listos' : 'Todo listo'}</span></div>
        <Escena ref={escena} key={fase} tenue={tirando} sinBalon={!tirando} portero={tirando ? { p: rival, color: miColor === COLOR_A ? COLOR_B : COLOR_A } : { p: yo, color: miColor }} tirador={tirando ? { p: yo, color: miColor } : null}>
          <div className="pn-zonas">
            {LADOS.map(([l, t, f]) => <button key={l} disabled={v.length >= 5} onClick={() => elegir(l)} aria-label={`${t}`}><span>{f}</span>{t}</button>)}
          </div>
        </Escena>
        <Huecos v={v} />
        <div className="pn-util">
          <button className="sec mini" disabled={!v} onClick={() => { set(v.slice(0, -1)); escena.current?.colocar() }}>↩ Borrar último</button>
          <button className="sec mini" onClick={() => { vibra(10); set(v.length < 5 ? v + azar5().slice(v.length) : azar5()); escena.current?.colocar() }}>🎲 Al azar</button>
        </div>
        {cuenta && (
          <div className="pn-espia">
            <span className="mut">🔎 {nombre} suele {tirando ? 'tirarse a' : 'chutar a'}:</span>
            <div>{LADOS.map(([l, t], i) => <span key={l}><i style={{ height: `${Math.round((cuenta[i] / suma) * 100)}%` }} /><b>{Math.round((cuenta[i] / suma) * 100)} %</b><small>{t}</small></span>)}</div>
          </div>
        )}
      </div>
      <div className="pn-pie">
        {!tirando && <button className="sec" onClick={() => cambiarFase('tiros')}>← Tiros</button>}
        <button disabled={v.length < 5 || busy} onClick={() => (tirando ? cambiarFase('paradas') : onListo(tiros, paradas))}>
          {tirando ? 'Ahora, las paradas →' : busy ? 'Enviando…' : duelo.modo === 'retar' ? '🥅 Enviar reto' : '▶ Jugar la tanda'}
        </button>
      </div>
    </div>, document.body)
}

// ---------- 3. Ver la tanda ----------
function Tanda({ d, yo, de, nom, onFin }: { d: any; yo: string; de: (id: string) => any; nom: (id: string) => string; onFin: (revancha?: boolean) => void }) {
  const tA: string = d.tiros_a, pA: string = d.paradas_a, tB: string = d.tiros_b, pB: string = d.paradas_b
  const total = tA.length * 2
  const [n, setN] = useState(0)          // penaltis ya resueltos
  const [cartel, setCartel] = useState<'gol' | 'parada' | null>(null)
  const [rapido, setRapido] = useState(false)
  const [vuelta, setVuelta] = useState(0) // "ver otra vez"
  const vel = useRef(1); vel.current = rapido ? 2.2 : 1
  const escena = useRef<EscenaRef>(null)
  const termina = n >= total
  const cortar = useRef(() => {})
  useAtras(true, () => onFin())
  useAMedias(true)

  useEffect(() => {
    let vivo = true
    cortar.current = () => { vivo = false }
    const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms / vel.current))
    ;(async () => {
      await espera(700)
      for (let k = 0; k < total && vivo; k++) {
        const i = k >> 1, a = k % 2 === 0
        escena.current?.colocar()
        await espera(450)
        if (!vivo) return
        const tiro = (a ? tA : tB)[i] as Lado, parada = (a ? pB : pA)[i] as Lado
        const v = vel.current
        escena.current?.disparo(tiro, parada, (k * 7 + (Number(d.goles_a) || 0)) % 3 !== 0, v)
        await espera(CARRERA + 480)
        if (!vivo) return
        const gol = esGol(tiro, parada)
        setCartel(gol ? 'gol' : 'parada'); setN(k + 1); vibra(gol ? 25 : 60)
        await espera(1250)
        if (!vivo) return
        if (k + 1 < total) setCartel(null)
      }
    })()
    return () => { vivo = false }
  }, [vuelta])

  const saltar = () => { cortar.current(); escena.current?.colocar(); setCartel(null); setN(total) }

  const hechosA = Math.ceil(n / 2), hechosB = Math.floor(n / 2)
  const gA = golesDe(tA.slice(0, hechosA), pB), gB = golesDe(tB.slice(0, hechosB), pA)
  const tiraA = (cartel || termina ? n - 1 : n) % 2 === 0 // mientras sale el cartel, sigue el que acaba de tirar
  const quien = { a: { p: de(d.retador), color: COLOR_A }, b: { p: de(d.rival), color: COLOR_B } }
  const soyParte = yo === d.retador || yo === d.rival
  const gano = d.ganador === yo
  const empate = !d.ganador
  const fila = (t: string, p: string, h: number) => [...t].slice(0, h).map((x, i) => (esGol(x, p[i]) ? '⚽' : '🧤')).join('')

  const Marcador = ({ id, t, p, h, g, toca }: { id: string; t: string; p: string; h: number; g: number; toca: boolean }) => {
    return (
      <div className={'pn-marca' + (toca && !termina ? ' toca' : '')} style={{ ['--k' as any]: id === d.retador ? COLOR_A : COLOR_B }}>
        <Avatar p={de(id)} size={30} /><b className="pn-marca-n">{nom(id)}</b>
        <span className="pn-bolas">{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < h ? (esGol(t[i], p[i]) ? 'gol' : 'fallo') : ''} />)}</span>
        <b className="pn-marca-g">{g}</b>
      </div>
    )
  }

  return createPortal(
    <div className="pn-pantalla" role="dialog" aria-modal="true" aria-label="Tanda de penaltis">
      <div className="pn-cab"><button className="sec mini" onClick={() => onFin()}>✕ Cerrar</button><span className="mut">{d.importe > 0 ? <>Bote: <b>{miles(d.importe * 2)} 🪙</b></> : d.rival === MAQUINA ? 'Entrenamiento' : 'Amistoso'}</span></div>
      <div className="pn-centro">
        <div className="pn-marcador" aria-live="polite">
          <Marcador id={d.retador} t={tA} p={pB} h={hechosA} g={gA} toca={tiraA} />
          <Marcador id={d.rival} t={tB} p={pA} h={hechosB} g={gB} toca={!tiraA} />
        </div>
        <div className="pn-turno">{termina ? 'Final' : <>Tira <b>{nom(tiraA ? d.retador : d.rival)}</b></>}</div>
        <Escena ref={escena} portero={tiraA ? quien.b : quien.a} tirador={tiraA ? quien.a : quien.b}>
          {cartel && !termina && <div className={'pn-cartel ' + cartel} key={n}>{cartel === 'gol' ? '¡GOL!' : '¡PARADÓN!'}</div>}
          {termina && (
            <div className={'pn-final' + (gano ? ' gano' : '')}>
              {gano && <Confeti />}
              <b>{empate ? '¡Empate!' : gano ? '¡Has ganado!' : `Gana ${nom(d.ganador)}`}</b>
              <span>{!d.importe || !soyParte ? `${gA}–${gB}` : empate ? 'Gummis devueltos' : `${gano ? '+' : '−'}${miles(d.importe)} 🪙`}</span>
            </div>
          )}
        </Escena>
      </div>
      <div className="pn-pie">
        {termina ? <>
          <button className="sec" onClick={() => { setN(0); setCartel(null); setVuelta((v) => v + 1) }}>↻ Repetir</button>
          {d.rival !== MAQUINA && <button className="sec" onClick={() => compartir(`🥅 Penaltis en Gummi\n${nom(d.retador)} ${d.goles_a}–${d.goles_b} ${nom(d.rival)}\n${fila(tA, pB, 99)}\n${fila(tB, pA, 99)}`)}>Compartir</button>}
          <button onClick={() => onFin(true)}>{d.rival === MAQUINA ? 'Otra más' : 'Revancha'}</button>
        </> : <>
          <button className={'sec' + (rapido ? ' on2' : '')} aria-pressed={rapido} onClick={() => setRapido(!rapido)}>⏩ Rápido</button>
          <button className="sec" onClick={saltar}>Saltar al final</button>
        </>}
      </div>
    </div>, document.body)
}

function Confeti() {
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const h = caja.current?.clientHeight || 300
    ;[...(caja.current?.children || [])].forEach((e, i) => e.animate?.([
      { transform: 'translateY(-20px) rotate(0)', opacity: 1 },
      { transform: `translate(${((i * 37) % 60) - 30}px, ${h + 10}px) rotate(${300 + i * 40}deg)`, opacity: 1 },
    ], { duration: 1600 + ((i * 131) % 1300), delay: (i * 53) % 700, easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'both' }))
  }, [])
  return <div className="pn-confeti" ref={caja} aria-hidden>{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ left: `${(i * 29) % 100}%`, background: ['#ffd23f', '#3ddcff', '#ff6fe0', '#2ee59d', '#fff'][i % 5] }} />)}</div>
}
