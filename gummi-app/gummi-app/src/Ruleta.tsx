// La ruleta (script 68). Tapete de verdad: se toca un número para el pleno, una raya para el caballo, un cruce para el
// cuadro y el borde de fuera para la calle o la seisena. El número lo saca el servidor antes de que se mueva la bola.
import { useEffect, useRef, useState, type MouseEvent as Toque } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase'
import { perfilesActivos } from './datos'
import { aviso, confirmar } from './dialogos'
import { compartir, useAMedias, useAtras, vibra } from './movil'
import { miles } from './util'
import { BETA } from './version'
import { quitarLimiteRuleta, reiniciarPruebas } from './pruebas'
import Avatar from './Avatar'
import Rueda, { type RuedaRef } from './RuletaRueda'
import { MAX_TIRADA, TIRADAS_DIA, apuestaEn, color, maximo, nombreApuesta, paga, sitio, total, type Mesa } from './reglasRuleta'

const FICHAS = [5, 10, 25, 50, 100]
const signo = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + miles(Math.abs(n))
const Bola = ({ n, grande }: { n: number; grande?: boolean }) => <span className={`rl-n ${color(n)}${grande ? ' grande' : ''}`}>{n}</span>
const Ficha = ({ v, cls = '', style }: { v: number; cls?: string; style?: any }) => (
  <span className={`rl-ficha f${[...FICHAS].reverse().find((f) => v >= f) || 5} ${cls}`} style={style}><b>{v}</b></span>
)

export default function Ruleta({ yo, saldo, onSaldo }: { yo: any; saldo: number | null; onSaldo: () => void }) {
  const [estado, setEstado] = useState<{ quedan: number; ultimos: number[] } | null>(null)
  const [rk, setRk] = useState<any[]>([])
  const [perfiles, setPerfiles] = useState<any[]>([])
  const [falta, setFalta] = useState(false)
  const [jugando, setJugando] = useState(false)

  const cargar = async () => {
    const [e, r, p] = await Promise.all([supabase.rpc('ruleta_estado'), supabase.rpc('ruleta_ranking'), perfilesActivos()])
    if (e.error) { setFalta(true); return }
    setFalta(false); setEstado(e.data as any); setRk((r.data as any[]) || []); setPerfiles(p.data || [])
  }
  useEffect(() => { cargar() }, [])

  if (falta) return <div className="card vacio"><span>🎰</span><b>La ruleta aún no está lista</b><div className="mut">Falta un paso en la base de datos. Díselo al admin.</div></div>
  if (!estado) return <div className="card mut">Cargando…</div>
  const de = (id: string) => (id === yo.id ? yo : perfiles.find((p) => p.id === id))
  const tabla = rk.filter((r) => de(r.jugador_id)).sort((a, b) => b.balance - a.balance)

  return (
    <div className="ruleta">
      <div className="card rl-portada">
        <div className="rl-portada-rueda"><Rueda reposo /></div>
        <div className="rl-portada-txt">
          <b className="pn-t">Ruleta</b>
          <p className="m0">Hasta {MAX_TIRADA} Gummis por tirada. Un número solo paga 35 a 1.</p>
          <button className="rl-oro" disabled={estado.quedan < 1} onClick={() => setJugando(true)}>{estado.quedan < 1 ? 'Vuelve mañana' : 'Jugar'}</button>
          <span className="rl-fino">{estado.quedan < 1 ? `Ya has gastado tus ${TIRADAS_DIA} tiradas de hoy.` : `Hoy te ${estado.quedan === 1 ? 'queda 1 tirada' : `quedan ${estado.quedan} tiradas`} de ${TIRADAS_DIA}.`}</span>
        </div>
      </div>

      {estado.ultimos.length > 0 && <>
        <h2>Últimos números</h2>
        <div className="card rl-ultimos">{estado.ultimos.map((n, i) => <Bola key={i} n={n} />)}</div>
      </>}

      {tabla.length > 0 && <>
        <h2>Quién va ganando</h2>
        <div className="card">
          <div className="pn-rk rl-rk pn-rk-t mut"><span /><span /><span>Tiradas</span><span>Mejor</span><span>Balance</span></div>
          {tabla.map((r, i) => (
            <div key={r.jugador_id} className={'pn-rk rl-rk' + (r.jugador_id === yo.id ? ' yo' : '')}>
              <span className="mut">{i + 1}</span><span className="pn-rk-n"><Avatar p={de(r.jugador_id)} size={26} /><b>{de(r.jugador_id).apodo || de(r.jugador_id).nombre}</b></span>
              <span>{r.tiradas}</span><span>{r.mejor > 0 ? signo(r.mejor) : '–'}</span><b className={r.balance > 0 ? 'rl-mas' : r.balance < 0 ? 'rl-menos' : ''}>{signo(r.balance)}</b>
            </div>
          ))}
        </div>
      </>}

      <details className="card rl-reglas">
        <summary>Cómo se apuesta y cuánto paga</summary>
        <p className="mut">Elige una ficha y toca el tapete. En el centro de un número apuestas a ese número; en la raya entre dos, a los dos; en el cruce de cuatro, a los cuatro; y en el borde de fuera, a toda la fila.</p>
        {[['Pleno (1 número)', '35 a 1', 50], ['Caballo (2)', '17 a 1', 100], ['Calle (3)', '11 a 1', 150], ['Cuadro (4)', '8 a 1', 200], ['Seisena (6)', '5 a 1', 200], ['Docena o columna (12)', '2 a 1', 200], ['Rojo o negro, par o impar, 1-18 o 19-36', '1 a 1', 200]].map(([a, b, c]) => (
          <div key={a} className="rl-regla"><span>{a}</span><b>{b}</b><span className="mut">máx. {c}</span></div>
        ))}
        <p className="mut m0">Si sale el 0, solo gana quien haya apostado al 0.</p>
      </details>

      {BETA && yo.rol === 'admin' && <>
        <h2>Pruebas</h2>
        <div className="card pn-pruebas">
          <p className="mut m0">Los Gummis de esta versión son aparte: los tuyos de verdad no se mueven.</p>
          <div className="pn-dos">
            <button className="sec" onClick={() => { quitarLimiteRuleta(); cargar(); aviso(`Otra vez ${TIRADAS_DIA} tiradas`, 'ok') }}>🔓 Quitar el límite</button>
            <button className="sec" onClick={async () => { if (await confirmar('¿Empezar de cero las pruebas? Se borra lo jugado aquí y vuelves a tener 10.000 Gummis de prueba.', { si: 'Empezar de cero' })) { reiniciarPruebas(); onSaldo(); cargar() } }}>↻ De cero</button>
          </div>
        </div>
      </>}

      {jugando && <MesaRuleta saldo={saldo ?? 0} estado={estado} onCerrar={() => { setJugando(false); onSaldo(); cargar() }} />}
    </div>
  )
}

// ---------- La mesa ----------
function MesaRuleta({ saldo: s0, estado, onCerrar }: { saldo: number; estado: { quedan: number; ultimos: number[] }; onCerrar: () => void }) {
  const [saldo, setSaldo] = useState(s0)
  const [quedan, setQuedan] = useState(estado.quedan)
  const [ultimos, setUltimos] = useState(estado.ultimos)
  const [ficha, setFicha] = useState(10)
  const [jugadas, setJugadas] = useState<[string, number][]>([]) // en orden, para poder deshacer
  const [anterior, setAnterior] = useState<[string, number][]>([])
  const [dicho, setDicho] = useState('Elige una ficha y toca el tapete')
  const [fase, setFase] = useState<'mesa' | 'gira' | 'fin'>('mesa')
  const [res, setRes] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const rueda = useRef<RuedaRef>(null)
  useAMedias(true)
  useAtras(true, () => { if (fase !== 'gira') onCerrar() })

  const mesa: Mesa = {}
  for (const [k, v] of jugadas) mesa[k] = (mesa[k] || 0) + v
  const puesto = total(mesa)

  // Devuelve por qué no se puede, o ''
  const pega = (m: Mesa, k: string, v: number) => {
    if ((m[k] || 0) + v > maximo(k)) return `${nombreApuesta(k)}: máximo ${maximo(k)}`
    if (total(m) + v > MAX_TIRADA) return `Máximo ${MAX_TIRADA} por tirada`
    if (total(m) + v > saldo) return 'No te quedan más Gummis'
    return ''
  }
  const poner = (k: string) => {
    const no = pega(mesa, k, ficha)
    if (no) { setDicho(no); vibra(40); return }
    vibra(10)
    setJugadas([...jugadas, [k, ficha]])
    setDicho(`${nombreApuesta(k)} · paga ${paga(k)} a 1`)
  }
  // Según dónde se toca dentro de la casilla. En PC el tapete está tumbado
  const tocar = (n: number, e: Toque) => {
    const c = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - c.left) / c.width) * 2 - 1, y = ((e.clientY - c.top) / c.height) * 2 - 1
    const tumbado = matchMedia('(min-width:900px)').matches
    const [a, b] = tumbado ? [-y, x] : [x, y]
    const borde = (v: number, t: number) => (v > t ? 1 : v < -t ? -1 : 0)
    poner(apuestaEn(n, borde(a, tumbado ? 0.6 : 0.68), borde(b, 0.6)))
  }
  const cargarJugada = (l: [string, number][]) => {
    const m: Mesa = {}
    for (const [k, v] of l) { const no = pega(m, k, v); if (no) { setDicho(no); vibra(40); return } m[k] = (m[k] || 0) + v }
    vibra(15); setJugadas(l); setDicho(`${miles(total(m))} Gummis en la mesa`)
  }

  const girar = async () => {
    if (busy || !puesto) return
    setBusy(true)
    const r = await supabase.rpc('ruleta_girar', { p_apuestas: mesa })
    if (r.error) { setBusy(false); aviso(r.error.message, 'error'); return }
    const d = r.data as any
    vibra(20)
    setRes(d); setFase('gira'); setSaldo(saldo - puesto); setAnterior(jugadas)
    requestAnimationFrame(() => requestAnimationFrame(async () => {
      await rueda.current?.girar(d.numero)
      vibra(d.premio > 0 ? 80 : 20)
      setFase('fin'); setSaldo(d.saldo); setQuedan(d.quedan); setUltimos((u) => [d.numero, ...u].slice(0, 20)); setBusy(false)
    }))
  }
  const otra = (repite: boolean) => {
    setFase('mesa'); setRes(null); setJugadas([]); setDicho('Hagan juego')
    if (repite) cargarJugada(anterior)
  }

  const neto = res ? res.premio - res.apostado : 0
  const n = res?.numero as number
  const fichasEn = (num: number) => Object.entries(mesa).filter(([k]) => /^[pckqs]\d/.test(k) && sitio(k)[0] === num)
  const Fuera = ({ k, cls, children }: { k: string; cls?: string; children: any }) => (
    <button className={`rl-c fuera ${cls || k}`} onClick={() => poner(k)} aria-label={`${nombreApuesta(k)}${mesa[k] ? `, ${mesa[k]} puestos` : ''}`}>{children}{mesa[k] && <Ficha v={mesa[k]} cls="en" />}</button>
  )

  return createPortal(
    <div className="rl-sala" role="dialog" aria-modal="true" aria-label="Mesa de ruleta">
      <div className="rl-cab">
        <button className="sec mini" disabled={fase === 'gira'} onClick={onCerrar}>✕ Salir</button>
        <div className="rl-tira" aria-label="Últimos números">{ultimos.slice(0, 12).map((x, i) => <Bola key={ultimos.length - i + '-' + x} n={x} />)}</div>
        <span className="rl-saldo">🪙 {miles(saldo - (fase === 'mesa' ? puesto : 0))}</span>
      </div>

      <div className="rl-centro">
        <div className="rl-tapete">
          <button className="rl-c verde cero" onClick={() => poner('p0')} aria-label="Pleno al 0">0{mesa.p0 && <Ficha v={mesa.p0} cls="en" />}</button>
          {Array.from({ length: 36 }, (_, i) => i + 1).map((x) => (
            <button key={x} className={`rl-c num ${color(x)}`} style={{ ['--f' as any]: Math.floor((x - 1) / 3) + 2, ['--c' as any]: ((x - 1) % 3) + 3, ['--v' as any]: 3 - ((x - 1) % 3) }}
              onClick={(e) => (e.detail === 0 ? poner('p' + x) : tocar(x, e))} aria-label={`Pleno al ${x}`}>
              <span>{x}</span>
              {fichasEn(x).map(([k, v]) => { const [, a, b] = sitio(k); return <Ficha key={k} v={v} cls="en" style={{ ['--a' as any]: a, ['--b' as any]: b }} /> })}
            </button>
          ))}
          <Fuera k="d1">1.ª 12</Fuera><Fuera k="d2">2.ª 12</Fuera><Fuera k="d3">3.ª 12</Fuera>
          <Fuera k="falta">1-18</Fuera><Fuera k="par">Par</Fuera><Fuera k="rojo"><i className="rl-rombo rojo" /></Fuera>
          <Fuera k="negro"><i className="rl-rombo negro" /></Fuera><Fuera k="impar">Impar</Fuera><Fuera k="pasa">19-36</Fuera>
          <Fuera k="l1">2 a 1</Fuera><Fuera k="l2">2 a 1</Fuera><Fuera k="l3">2 a 1</Fuera>
        </div>
      </div>

      <div className="rl-pie">
        <div className="rl-dicho" aria-live="polite">{dicho}</div>
        <div className="rl-bandeja">
          {FICHAS.map((f) => <button key={f} className={'rl-elige' + (ficha === f ? ' on' : '')} aria-pressed={ficha === f} aria-label={`Ficha de ${f}`} onClick={() => { vibra(8); setFicha(f) }}><Ficha v={f} /></button>)}
        </div>
        <div className="rl-botones">
          <button className="sec" disabled={!jugadas.length} onClick={() => { vibra(8); setJugadas(jugadas.slice(0, -1)) }}>↩ Quitar</button>
          <button className="sec" disabled={!jugadas.length} onClick={() => { vibra(8); setJugadas([]); setDicho('Mesa limpia') }}>Limpiar</button>
          {jugadas.length || !anterior.length
            ? <button className="sec" disabled={!jugadas.length} onClick={() => cargarJugada([...jugadas, ...jugadas])}>Doblar</button>
            : <button className="sec" onClick={() => cargarJugada(anterior)}>Repetir</button>}
        </div>
        <button className="rl-oro rl-girar" disabled={!puesto || busy || quedan < 1} onClick={girar}>{quedan < 1 ? 'Vuelve mañana' : puesto ? `Girar · ${miles(puesto)} 🪙` : 'Pon tus fichas'}</button>
        <div className="rl-fino">{quedan < 1 ? 'Ya has gastado tus tiradas de hoy' : `Te ${quedan === 1 ? 'queda 1 tirada' : `quedan ${quedan} tiradas`} hoy`}</div>
      </div>

      {fase !== 'mesa' && (
        <div className={'rl-giro ' + fase}>
          <div className="rl-giro-rueda"><Rueda ref={rueda} /></div>
          <div className="rl-marcador" aria-live="assertive">
            {fase === 'gira' ? <><b className="rl-novamas">No va más</b><span className="rl-fino">{miles(res.apostado)} 🪙 en juego</span></> : <>
              <Bola n={n} grande />
              <span className="rl-canta">{n === 0 ? 'Cero' : `${color(n) === 'rojo' ? 'Rojo' : 'Negro'}, ${n % 2 ? 'impar' : 'par'}, ${n < 19 ? '1 a 18' : '19 a 36'}`}</span>
              <b className={'rl-neto ' + (neto > 0 ? 'mas' : neto < 0 ? 'menos' : '')}>{neto === 0 ? 'Ni ganas ni pierdes' : `${signo(neto)} 🪙`}</b>
              {res.ganadoras.length > 0 ? <span className="rl-fino">Acertaste {res.ganadoras.map(nombreApuesta).join(', ')}</span> : <span className="rl-fino">Esta vez no ha caído</span>}
            </>}
          </div>
          {neto > 0 && fase === 'fin' && <Lluvia />}
          <div className="rl-botones rl-giro-pie">
            {fase === 'gira' ? <button className="sec" onClick={() => rueda.current?.saltar()}>Saltar</button> : <>
              {neto >= 500 && <button className="sec" onClick={() => compartir(`🎰 Ruleta de Gummi\nHa salido el ${n} ${color(n) === 'rojo' ? '🔴' : n ? '⚫' : '🟢'} y me llevo ${signo(neto)} Gummis`)}>Compartir</button>}
              {quedan > 0 && <button className="sec" onClick={() => otra(true)}>Repetir apuesta</button>}
              <button className="rl-oro" onClick={() => (quedan > 0 ? otra(false) : onCerrar())}>{quedan > 0 ? 'Volver a la mesa' : 'Salir'}</button>
            </>}
          </div>
        </div>
      )}
    </div>, document.body)
}

// Fichas doradas cayendo cuando ganas
function Lluvia() {
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const h = caja.current?.clientHeight || 700
    ;[...(caja.current?.children || [])].forEach((e, i) => e.animate?.([
      { transform: 'translateY(-40px) rotateY(0) rotate(0)', opacity: 1 }, { transform: `translateY(${h + 40}px) rotateY(${720 + i * 50}deg) rotate(${i * 25}deg)`, opacity: 1 },
    ], { duration: 1700 + ((i * 173) % 1500), delay: (i * 67) % 900, easing: 'cubic-bezier(.4,.1,.7,1)', fill: 'both' }))
  }, [])
  return <div className="rl-lluvia" ref={caja} aria-hidden>{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 97}%` }} />)}</div>
}
