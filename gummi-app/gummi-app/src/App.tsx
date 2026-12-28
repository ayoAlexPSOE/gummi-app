import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import { invalidar } from './datos'
import { Dialogos, confirmar } from './dialogos'
import Bienvenida from './Bienvenida'
import Jugadores from './Jugadores'
import Partidos, { olvidarPartido } from './Partidos'
import Votar from './Votar'
import Apuestas from './Apuestas'
import Tienda from './Tienda'
import PruebaEfectos from './PruebaEfectos'
import Gummis from './Gummis'
import Novedades, { novedadesVistas } from './Novedades'
import Ranking from './Ranking'
import Avisos from './Avisos'
import Inicio from './Inicio'
import Perfil from './Perfil'
import Admin from './Admin'
import Avatar from './Avatar'
import { Cargando, hayAMedias, useAtras } from './movil'
import { GuiaInstalar, refrescarSuscripcion } from './push'
import { BETA, ENTORNO } from './version'
import { sobresPendientes, marcarAbierto } from './sobres'
import SobreCarta from './SobreCarta'
import { elegirCarta } from './cartas'
import { medias as cargarMedias } from './datos'
import { FIRMA } from './version'
import logo from './logo.webp'
import logoCab from './logo-cab.webp'

function Login() {
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [intento, setIntento] = useState(0) // cambia solo al pulsar Entrar (el aviso de error no se re-anima al escribir)
  const [busy, setBusy] = useState(false)
  const [ver, setVer] = useState(false)

  const entrar = async (e: any) => {
    e.preventDefault()
    const usuario = email.trim().toLowerCase()
    if (!usuario || !pass) { setIntento((n) => n + 1); return setErr('Escribe tu usuario y contraseña') }
    const correo = usuario.includes('@') ? usuario : `${usuario}@gummi.app`
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: correo, password: pass })
    setBusy(false)
    if (error) { setIntento((n) => n + 1); setErr(/fetch|network/i.test(error.message) ? 'Sin conexión. Inténtalo de nuevo.' : 'Usuario o contraseña incorrectos') }
  }

  return (
    <div className="login">
      <div className="login-cab">
        <img className="login-logo" src={logo} alt="Gummi" width={625} height={492} />
        <p className="login-lema">La app de la peña</p>
      </div>
      <form className="login-form" onSubmit={entrar} noValidate>
        <label className="login-campo">
          <span className="login-ic" aria-hidden>👤</span>
          <input placeholder="Usuario" aria-label="Usuario" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" name="username" enterKeyHint="next" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="login-campo">
          <span className="login-ic" aria-hidden>🔒</span>
          <input type={ver ? 'text' : 'password'} placeholder="Contraseña" aria-label="Contraseña" autoComplete="current-password" name="password" enterKeyHint="go" value={pass} onChange={(e) => setPass(e.target.value)} />
          <button type="button" className="login-ver" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'}>{ver ? '🙈' : '👁️'}</button>
        </label>
        <div className="login-err-hueco" aria-live="polite">{err && <div className="err login-err" key={intento}>{err}</div>}</div>
        <button type="submit" className="login-entrar" disabled={busy}>{busy ? <span className="login-cargando">⚽</span> : 'Entrar'}</button>
      </form>
      <p className="login-pie">¿No tienes cuenta? Pídesela al admin de la peña.</p>
      <GuiaInstalar />
      <p className="firma">{FIRMA}</p>
      <Dialogos />
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState<any>(undefined)
  const [yoReal, setYo] = useState<any>(null)
  // Vista de jugador: el admin ve la app como la ve cualquiera (solo cambia lo que se enseña)
  const [vistaJugador, setVistaJugadorEstado] = useState(() => { try { return localStorage.getItem('gummi-vista-jugador') === '1' } catch { return false } })
  const esAdminReal = yoReal?.rol === 'admin'
  const yo = useMemo(() => (yoReal && esAdminReal && vistaJugador ? { ...yoReal, rol: 'jugador' } : yoReal), [yoReal, esAdminReal, vistaJugador])
  const [tab, setTab] = useState('inicio')
  const [vistaApuestas, setVistaApuestas] = useState<'pena' | 'liga' | 'penaltis'>('pena') // qué parte de Juegos abre un aviso
  const [saltoJuegos, setSaltoJuegos] = useState(0) // para que el aviso la abra aunque ya estés en Juegos
  const [sinLeer, setSinLeer] = useState(0)
  const [irPartido, setIrPartido] = useState<number | null>(null)
  const [vistaRanking, setVistaRanking] = useState('tabla')
  const ultimaPena = useRef<'ranking' | 'jugadores'>('ranking')
  useEffect(() => { if (tab === 'ranking' || tab === 'jugadores') ultimaPena.current = tab }, [tab])
  const [vuelta, setVuelta] = useState(0) // al cambiar, la pantalla actual se recarga
  // Sobres de cartas sin abrir (aviso en Inicio y punto rojo en tu foto)
  const [sobres, setSobres] = useState<string[]>([])
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const [miMedia, setMiMedia] = useState<number | null>(null)
  useEffect(() => {
    if (!yo || yo.es_entrenador) return
    sobresPendientes(yo).then(setSobres).catch(() => setSobres([]))
    cargarMedias().then((r) => setMiMedia(r.data?.[yo.id] ?? null))
  }, [yo?.id, tab])
  const cerrarSobre = async (equipar: boolean) => {
    if (!abriendo || !yo) return
    const id = abriendo
    marcarAbierto(yo.id, id)
    const resto = sobres.filter((x) => x !== id)
    setSobres(resto)
    setAbriendo(resto[0] || null)
    // se espera a que quede guardada antes de recargar, para que se vea ya puesta
    if (equipar) { await elegirCarta(yo.id, id); setVuelta((v) => v + 1) }
  }

  // Novedades de la 2.0: una vez, o cuando se piden desde el perfil
  const [novedades, setNovedades] = useState(false)
  useEffect(() => { if (yo?.id && !novedadesVistas(yo.id)) setNovedades(true) }, [yo?.id])

  // Tus Gummis: se ven siempre arriba, y se ponen al día al cambiar de pantalla o al ganar o gastar
  const [saldo, setSaldo] = useState<number | null>(null)
  const cargarSaldo = () => { supabase.rpc('mi_saldo').then((r) => { if (!r.error && r.data != null) setSaldo(r.data as number) }) }
  useEffect(() => { if (yo?.id) cargarSaldo(); else setSaldo(null) }, [yo?.id, tab, vuelta])

  const refrescar = () => { invalidar(); setVuelta((v) => v + 1) }
  const setVistaJugador = (v: boolean) => {
    try { localStorage.setItem('gummi-vista-jugador', v ? '1' : '0') } catch { /* sin almacenamiento */ }
    setVistaJugadorEstado(v)
    if (v && tab === 'admin') setTab('perfil')
    refrescar()
  }
  const [tirando, setTirando] = useState(0) // 0-1: cuánto se ha tirado hacia abajo para refrescar
  const oculto = useRef(0)

  // "Atrás" en el móvil: desde cualquier pestaña vuelve a Inicio en vez de salir de la web.
  useAtras(tab !== 'inicio', () => { olvidarPartido(); setTab('inicio') })

  // Tocar la pestaña en la que ya estás: si has bajado, sube arriba; si no, vuelve a su pantalla principal.
  const irTab = (t: string) => {
    if (t === 'apuestas') setVistaApuestas('pena')
    if (t === tab) {
      if (window.scrollY > 40) window.scrollTo({ top: 0, behavior: 'smooth' })
      else { olvidarPartido(); refrescar() }
      return
    }
    olvidarPartido()
    setTab(t)
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // Al ponerte otra carta (perfil, tienda…) toda la app se entera al momento, sin recargar
  useEffect(() => {
    const cambio = (e: any) => setYo((y: any) => (y && y.id === e.detail?.id ? { ...y, carta: e.detail.carta } : y))
    window.addEventListener('gummi-carta', cambio)
    return () => window.removeEventListener('gummi-carta', cambio)
  }, [])

  const [sinPerfil, setSinPerfil] = useState<null | 'red' | 'cuenta'>(null)
  // Sin conexión al abrir: se reintenta solo en cuanto vuelve
  useEffect(() => {
    if (yoReal || sinPerfil !== 'red') return
    const otra = () => cargarYo()
    window.addEventListener('online', otra)
    return () => window.removeEventListener('online', otra)
  }, [yoReal, sinPerfil])
  const cargarYo = async () => {
    if (!session) return
    const { data, error } = await supabase.from('perfiles').select('*').eq('user_id', session.user.id).single()
    if (data) { setYo(data); setSinPerfil(null) }
    else setSinPerfil(error?.code === 'PGRST116' ? 'cuenta' : 'red') // un fallo de red no borra lo que ya había
  }
  useEffect(() => {
    if (!session) { setYo(null); return }
    cargarYo()
  }, [session])

  // Al entrar: el móvil queda apuntado a esta cuenta para los avisos
  useEffect(() => { if (yo?.id) refrescarSuscripcion() }, [yo?.id])

  // Globito con el número de avisos en el icono de la app (donde el móvil lo permite)
  useEffect(() => {
    const n: any = navigator
    try { if (sinLeer > 0) n.setAppBadge?.(sinLeer); else n.clearAppBadge?.() } catch { /* sin soporte */ }
  }, [sinLeer])

  // Al tocar un aviso del móvil se abre la app en la pantalla del aviso
  const abrirDesdeAviso = (url: string) => {
    const q = new URL(url, location.href).searchParams
    const ir = q.get('ir'), ref = q.get('ref'), aviso = q.get('aviso')
    if (!ir && !aviso) return
    if (aviso) supabase.from('notificaciones').update({ leida: true }).eq('id', Number(aviso)).then(() => contarAvisos())
    if (ir) irA(ir, ref ? Number(ref) : null)
    else { window.scrollTo(0, 0); setTab('avisos') }
  }
  useEffect(() => {
    if (!yo) return
    if (location.search.includes('ir=') || location.search.includes('aviso=')) {
      abrirDesdeAviso(location.href)
      history.replaceState(history.state, '', location.pathname)
    }
    const msg = (e: MessageEvent) => { if (e.data?.tipo === 'abrir') abrirDesdeAviso(e.data.url) }
    navigator.serviceWorker?.addEventListener('message', msg)
    return () => navigator.serviceWorker?.removeEventListener('message', msg)
  }, [yo?.id])

  const contarAvisos = async () => {
    const { count, error } = await supabase
      .from('notificaciones').select('id', { count: 'exact', head: true }).eq('leida', false)
    if (!error) setSinLeer(count || 0)
  }

  // Mantenimiento (logros, avisos por tiempo) y contador de avisos, cada minuto,
  // solo mientras la app está a la vista (con el móvil bloqueado no gasta batería ni datos).
  useEffect(() => {
    if (!yo) return
    let vivo = true
    const ciclo = async () => {
      if (document.hidden) return
      try { await supabase.rpc('mantenimiento') } catch { /* si el SQL aún no está, se ignora */ }
      if (vivo) await contarAvisos()
    }
    ciclo()
    const t = setInterval(ciclo, 60000)
    // Al volver a la app tras un rato fuera, se ponen los datos al día.
    const cambio = () => {
      if (document.hidden) { oculto.current = Date.now(); return }
      if (oculto.current && Date.now() - oculto.current > 60000) { if (!hayAMedias()) refrescar(); ciclo() }
      oculto.current = 0
    }
    document.addEventListener('visibilitychange', cambio)
    return () => { vivo = false; clearInterval(t); document.removeEventListener('visibilitychange', cambio) }
  }, [yo?.id])

  // Tirar hacia abajo desde arriba del todo para refrescar (como en las apps).
  useEffect(() => {
    if (!yo) return
    let y0 = -1
    let k = 0
    const ini = (e: TouchEvent) => { y0 = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : -1; k = 0 }
    const mov = (e: TouchEvent) => {
      if (y0 < 0) return
      const dy = e.touches[0].clientY - y0
      if (dy <= 0 || window.scrollY > 0) { if (k) { k = 0; setTirando(0) } return }
      const nk = Math.min(1, dy / 110)
      if (Math.abs(nk - k) > 0.04 || nk === 1) { k = nk; setTirando(nk) }
    }
    const fin = () => {
      if (y0 >= 0 && k >= 1) {
        try { navigator.vibrate?.(10) } catch { /* */ }
        contarAvisos()
        if (!hayAMedias()) refrescar()
        else confirmar('Tienes cambios sin guardar. ¿Recargar y perderlos?', { si: 'Recargar', peligro: true }).then((si) => { if (si) refrescar() })
      }
      y0 = -1; k = 0; setTirando(0)
    }
    window.addEventListener('touchstart', ini, { passive: true })
    window.addEventListener('touchmove', mov, { passive: true })
    window.addEventListener('touchend', fin)
    window.addEventListener('touchcancel', fin)
    return () => {
      window.removeEventListener('touchstart', ini)
      window.removeEventListener('touchmove', mov)
      window.removeEventListener('touchend', fin)
      window.removeEventListener('touchcancel', fin)
    }
  }, [yo?.id])

  const irA = (destino: string | null, ref: number | null) => {
    window.scrollTo(0, 0)
    if (destino === 'partido' && ref) { setIrPartido(ref); setTab('partidos') }
    else if (destino === 'votar') setTab('votar')
    else if (destino === 'logros') { setVistaRanking('logros'); setTab('ranking') }
    else if (destino === 'sobre') setTab('inicio')
    else if (destino === 'apuestas' || destino === 'quiniela' || destino === 'penaltis') { setVistaApuestas(destino === 'quiniela' ? 'liga' : destino === 'penaltis' ? 'penaltis' : 'pena'); setSaltoJuegos((n) => n + 1); setTab('apuestas') }
    else if (destino === 'cartas') setTab('perfil')   // carta nueva por logro (ya sin sobre): a tu colección
    else setTab('partidos')
  }

  if (session === undefined) return <Cargando />
  if (!session) return <Login />

  // Primer acceso (bienvenida === null; undefined significa que aún no está el script 19)
  if (yo && yo.bienvenida === null) {
    return (
      <>
        <Bienvenida yo={yo} onListo={cargarYo} />
        <Dialogos />
      </>
    )
  }

  if (BETA && yoReal && yoReal.rol !== 'admin') {
    return (
      <div className="vacio" style={{ marginTop: '30vh' }}>
        <span>🧪</span><b>Versión de pruebas</b>
        <div className="mut">Esto es solo para el admin. La app de la peña está en <a href="../">este enlace</a>.</div>
      </div>
    )
  }

  return (
    <div className="app">
      {abriendo && <SobreCarta key={abriendo} yo={yo} nota={miMedia} id={abriendo} onPoner={() => cerrarSobre(true)} onCerrar={() => cerrarSobre(false)} />}
      {novedades && yo && <Novedades yo={yo} nota={miMedia} onCerrar={() => setNovedades(false)} />}
      {BETA && <div className="beta-banda">🧪 {ENTORNO} · versión de pruebas</div>}
      <header>
        <b className="brand" onClick={() => irTab('inicio')}><img className="brand-logo" src={logoCab} alt="Gummi" /></b>
        <Gummis saldo={saldo} onTienda={() => irTab('tienda')} />
        <span className="quien clic" onClick={() => irTab('perfil')}>
          <b>{yo?.apodo || yo?.nombre}{yo?.rol === 'admin' ? ' · admin' : ''}</b>
          <Avatar p={yo} size={32} />
          {sobres.length > 0 && <span className="punto-sobre" aria-label={`${sobres.length} sobres sin abrir`} />}
        </span>
        <button className="bell" onClick={() => irTab('avisos')} aria-label={sinLeer > 0 ? `Avisos (${sinLeer} sin leer)` : 'Avisos'}>
          🔔{sinLeer > 0 && <span className="badge">{sinLeer}</span>}
        </button>
      </header>
      {esAdminReal && vistaJugador && (
        <div className="vista-jugador">
          <span>👁️ Estás viendo la app como un jugador</span>
          <button className="mini" onClick={() => setVistaJugador(false)}>Volver a admin</button>
        </div>
      )}
      {tirando > 0 && (
        <div className={'tirar' + (tirando >= 1 ? ' listo' : '')} style={{ transform: `translate(-50%, ${Math.round(tirando * 56)}px) rotate(${Math.round(tirando * 300)}deg)`, opacity: tirando }}>⚽</div>
      )}
      <main key={tab + ':' + vuelta} className="vista">
        {!yo ? (sinPerfil ? (
            <div className="vacio" style={{ marginTop: '18vh' }}>
              <span>{sinPerfil === 'red' ? '📡' : '🤔'}</span>
              <b>{sinPerfil === 'red' ? 'No hay conexión' : 'Tu cuenta no tiene jugador'}</b>
              <div className="mut">{sinPerfil === 'red' ? 'Comprueba el wifi o los datos y vuelve a intentarlo.' : 'Díselo al admin de la peña para que lo arregle.'}</div>
              <button className="mt14" onClick={() => (sinPerfil === 'red' ? cargarYo() : supabase.auth.signOut())}>{sinPerfil === 'red' ? 'Reintentar' : 'Cerrar sesión'}</button>
            </div>
          ) : <Cargando texto="Cargando perfil…" />)
          : tab === 'inicio' ? <Inicio yo={yo} onPartido={(id) => irA('partido', id)} onVotar={() => irTab('votar')} sobres={sobres.length} onAbrirSobre={() => setAbriendo(sobres[0])} />
          : tab === 'partidos' ? <Partidos yo={yo} abrirInicial={irPartido} onUsado={() => setIrPartido(null)} onVotar={() => irTab('votar')} />
          : tab === 'perfil' ? <Perfil yo={yo} onGuardado={cargarYo} onNovedades={() => setNovedades(true)} onAdmin={() => irTab('admin')} onVistaJugador={esAdminReal && !vistaJugador ? () => setVistaJugador(true) : undefined} />
          : tab === 'admin' && yo.rol === 'admin' ? <Admin yo={yo} onBack={() => irTab('perfil')} onPartido={(id) => irA('partido', id)} onTab={irTab} />
          : tab === 'avisos' ? <Avisos onIr={irA} onCambio={contarAvisos} />
          : tab === 'votar' ? <Votar yo={yo} />
          : tab === 'apuestas' ? <Apuestas key={saltoJuegos} yo={yo} saldo={saldo} onSaldo={cargarSaldo} inicial={vistaApuestas} />
          : tab === 'tienda' ? <div className="page apuestas"><Tienda yo={yo} saldo={saldo} onSaldo={(n) => n != null ? setSaldo(n) : cargarSaldo()} />{yo.rol === 'admin' && <PruebaEfectos yo={yo} />}</div>
          : tab === 'ranking' ? <><PenaSwitch tab={tab} irTab={irTab} /><Ranking key={vistaRanking} yo={yo} vistaInicial={vistaRanking} /></>
          : <><PenaSwitch tab={tab} irTab={irTab} /><Jugadores yo={yo} /></>}
      </main>
      <Dialogos />
      <nav>
        <img className="nav-logo solo-pc" src={logo} alt="Gummi" onClick={() => irTab('inicio')} />
        {([['inicio', '🏠', 'Inicio'], ['partidos', '⚽', 'Partidos'], ['ranking', '🏆', 'Peña'], ['apuestas', '🎮', 'Juegos'], ['tienda', '🛒', 'Tienda']] as const).map(([id, ic, tx]) => {
          // "Peña" junta la clasificación y la plantilla; vuelve a la última que viste
          const on = tab === id || (id === 'ranking' && tab === 'jugadores')
          return (
          <button key={id} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => {
            if (id === 'ranking') { if (on) return; irTab(ultimaPena.current === 'jugadores' ? 'jugadores' : 'ranking'); setVistaRanking('tabla'); return }
            irTab(id)
          }}>
            <span className="ic">{ic}</span>{tx}
          </button>
          )
        })}
        <button className={'solo-pc' + (tab === 'avisos' ? ' on' : '')} onClick={() => irTab('avisos')}>
          <span className="ic">🔔</span>Avisos{sinLeer > 0 && <span className="nav-badge">{sinLeer}</span>}
        </button>
        <button className={'solo-pc nav-perfil' + (tab === 'perfil' || tab === 'admin' ? ' on' : '')} onClick={() => irTab('perfil')}>
          <Avatar p={yo} size={26} />{yo?.apodo || yo?.nombre || 'Perfil'}
        </button>
      </nav>
    </div>
  )
}

// Interruptor de la sección "Peña": Clasificación (ranking) o Plantilla
function PenaSwitch({ tab, irTab }: { tab: string; irTab: (t: string) => void }) {
  return (
    <div className="pena-sw">
      <button className={'sec' + (tab === 'ranking' ? ' on2' : '')} onClick={() => irTab('ranking')}>🏆 Ranking</button>
      <button className={'sec' + (tab === 'jugadores' ? ' on2' : '')} onClick={() => irTab('jugadores')}>👥 Plantilla</button>
    </div>
  )
}
