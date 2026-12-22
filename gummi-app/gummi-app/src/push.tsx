// Avisos al móvil con la app cerrada (Web Push): activar, desactivar y la tarjeta para hacerlo.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { vibra } from './movil'
import { BETA } from './version'

// Clave pública VAPID (es pública: puede estar en el código). La privada solo la tiene Supabase.
const CLAVE_PUBLICA = 'BIOgxJVy1yUAdzv3pNeVE7fo_Ob20sts4FlQZJ46B2eGCc-ZOhRUO1dHWvVh3_kmvTFKTrobmGfLhjCSs9XZS8A'

export type EstadoPush = 'cargando' | 'no-soportado' | 'ios-instalar' | 'denegado' | 'activo' | 'inactivo'

export const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const instalada = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true
// En la beta no hay avisos al móvil (para no duplicarlos con la app de verdad)
const soporta = () => !BETA && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function claveBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
const nombreDispositivo = () => {
  const ua = navigator.userAgent
  return (/iphone/i.test(ua) ? 'iPhone' : /ipad/i.test(ua) ? 'iPad' : /android/i.test(ua) ? 'Android' : /mac/i.test(ua) ? 'Mac' : /windows/i.test(ua) ? 'Windows' : 'Otro') + (instalada() ? ' (app)' : ' (web)')
}

export async function registrarSW() {
  if (BETA || !('serviceWorker' in navigator)) return null
  try { return await navigator.serviceWorker.register('./sw.js', { scope: './' }) } catch { return null }
}

export async function estadoPush(): Promise<EstadoPush> {
  if (esIOS() && !instalada()) return 'ios-instalar'
  if (!soporta()) return 'no-soportado'
  if (Notification.permission === 'denied') return 'denegado'
  const reg = await navigator.serviceWorker.getRegistration('./')
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'activo' : 'inactivo'
}

async function guardar(sub: PushSubscription) {
  const j: any = sub.toJSON()
  const { error } = await supabase.rpc('guardar_suscripcion', {
    p_endpoint: sub.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_dispositivo: nombreDispositivo(),
  })
  if (error) throw new Error(/guardar_suscripcion/.test(error.message) ? 'No se han podido activar los avisos. Inténtalo otra vez; si sigue igual, díselo al admin.' : error.message)
}

// Si un paso se queda colgado (pasa en algunos Android), se corta y se explica en vez de no hacer nada
const conTiempo = <T,>(p: Promise<T>, ms: number, txt: string) =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(txt)), ms))])

// Navegadores de Android que no pueden recibir avisos push (o lo hacen mal)
const navegadorRaro = () => /MiuiBrowser|XiaoMi|HuaweiBrowser|HeyTapBrowser|OppoBrowser|VivoBrowser|UCBrowser|wv\)|FBAN|FBAV|Instagram|WhatsApp/i.test(navigator.userAgent)
const CONSEJO_ANDROID = 'Abre la web en Google Chrome, instálala desde ahí (menú ⋮ › Instalar app) y actívalos desde ese icono.'

function pedirPermiso(): Promise<NotificationPermission> {
  // Algunos Android antiguos usan la forma con callback en vez de promesa
  return new Promise((ok) => {
    const r = Notification.requestPermission((p) => ok(p))
    if (r && typeof (r as any).then === 'function') (r as Promise<NotificationPermission>).then(ok)
  })
}

export async function activarPush() {
  const android = /android/i.test(navigator.userAgent)
  const perm = await conTiempo(pedirPermiso(), 60000, 'El móvil no ha contestado al pedir permiso. Prueba otra vez.')
  if (perm !== 'granted') {
    throw new Error(perm === 'denied'
      ? 'Los avisos están bloqueados. Actívalos en Ajustes › Aplicaciones › Chrome (o Gummi) › Notificaciones.'
      : 'No has dado permiso para los avisos. Vuelve a darle y pulsa «Permitir».')
  }
  const reg = await registrarSW()
  if (!reg) throw new Error('No se pudo preparar la app para los avisos.' + (android ? ' ' + CONSEJO_ANDROID : ' Recarga y prueba otra vez.'))
  await conTiempo(navigator.serviceWorker.ready, 15000, 'La app tarda en prepararse. Ciérrala del todo, vuelve a abrirla y prueba otra vez.')
  const opciones = { userVisibleOnly: true, applicationServerKey: claveBytes(CLAVE_PUBLICA) }
  let sub = await reg.pushManager.getSubscription()
  try {
    if (!sub) sub = await conTiempo(reg.pushManager.subscribe(opciones), 20000, 'tiempo agotado')
  } catch (e: any) {
    // Suscripción vieja con otra clave: se quita y se vuelve a intentar una vez
    if (e?.name === 'InvalidStateError') {
      const vieja = await reg.pushManager.getSubscription()
      await vieja?.unsubscribe()
      sub = await conTiempo(reg.pushManager.subscribe(opciones), 20000, 'tiempo agotado')
    } else {
      const det = e?.message ? ` (${e.message})` : ''
      throw new Error((android
        ? 'Este navegador no puede recibir avisos. ' + CONSEJO_ANDROID
        : 'No se pudieron activar los avisos en este dispositivo.') + det)
    }
  }
  await guardar(sub!)
}

export const avisoNavegador = () => /android/i.test(navigator.userAgent) && navegadorRaro() ? 'Parece que no estás usando Google Chrome: es posible que los avisos no funcionen. ' + CONSEJO_ANDROID : ''

export async function desactivarPush() {
  const reg = await navigator.serviceWorker.getRegistration('./')
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.rpc('quitar_suscripcion', { p_endpoint: sub.endpoint })
  await sub.unsubscribe()
}

// Al abrir la app: si este móvil ya tiene avisos, se vuelve a apuntar a nombre de quien
// está dentro (por si cambió de cuenta o el navegador renovó la suscripción).
export async function refrescarSuscripcion() {
  try {
    if (!soporta() || Notification.permission !== 'granted') return
    const reg = await navigator.serviceWorker.getRegistration('./')
    const sub = await reg?.pushManager.getSubscription()
    if (sub) await guardar(sub)
  } catch { /* sin SQL todavía o sin conexión: no pasa nada */ }
}

// ---------- Tarjeta "Avisos en el móvil" ----------
export function TarjetaAvisos({ compacta = false, onCerrar }: { compacta?: boolean; onCerrar?: () => void }) {
  const [estado, setEstado] = useState<EstadoPush>('cargando')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const recargar = () => estadoPush().then(setEstado).catch(() => setEstado('no-soportado'))
  useEffect(() => { recargar() }, [])

  const activar = async () => {
    setBusy(true); setMsg('')
    try { await activarPush(); vibra(25); setMsg('✅ Avisos activados en este móvil') }
    catch (e: any) { setMsg(e?.message || 'No se pudieron activar') }
    setBusy(false); recargar()
  }
  const desactivar = async () => {
    setBusy(true)
    try { await desactivarPush(); setMsg('Avisos desactivados en este móvil') } catch { /* */ }
    setBusy(false); recargar()
  }
  const probar = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('probar_push')
    setBusy(false)
    setMsg(error ? error.message : '📨 Enviado. Bloquea el móvil: debería llegarte en unos segundos.')
  }

  if (estado === 'cargando') return null
  // En Inicio la tarjeta desaparece cuando ya están activos, salvo justo después de activarlos (para confirmarlo)
  if (compacta && ((estado === 'activo' && !msg) || estado === 'no-soportado' || estado === 'denegado')) return null

  // En Inicio, justo después de activarlos: confirmación clara y botón para cerrar la tarjeta
  if (compacta && estado === 'activo') {
    return (
      <div className="card avisos-movil compacta listo">
        <div className="row nowrap arriba">
          <span className="avisos-ic">✅</span>
          <span className="f1 min0">
            <b>¡Avisos activados!</b>
            <div className="mut">Ya está todo listo: te llegarán al móvil aunque tengas la app cerrada. Puedes cambiarlo cuando quieras en Perfil › Avisos.</div>
          </span>
        </div>
        <div className="row mt10 nowrap">
          <button className="sec f1" disabled={busy} onClick={probar}>Enviar prueba</button>
          <button className="f1" onClick={onCerrar}>Perfecto, cerrar</button>
        </div>
        {msg && !msg.startsWith('✅') && <div className="mut mt8">{msg}</div>}
      </div>
    )
  }

  return (
    <div className={'card avisos-movil' + (compacta ? ' compacta' : '')}>
      <div className="row nowrap arriba">
        <span className="avisos-ic">{estado === 'activo' ? '🔔' : '📲'}</span>
        <span className="f1 min0">
          <b>{estado === 'activo' ? 'Avisos activados en este móvil' : 'Avisos en el móvil'}</b>
          <div className="mut">
            {estado === 'activo' && 'Te llegarán partidos, equipos, votaciones y logros aunque tengas la app cerrada.'}
            {estado === 'inactivo' && 'Entérate de los partidos, los equipos y las votaciones aunque tengas la app cerrada.'}
            {estado === 'denegado' && 'Los tienes bloqueados. Actívalos en los ajustes del móvil: Notificaciones › Gummi (o en los permisos de la web en Chrome).'}
            {estado === 'no-soportado' && 'Este navegador no admite avisos. En Android usa Chrome; en iPhone, añade la app a la pantalla de inicio.'}
            {estado === 'ios-instalar' && <>En iPhone primero hay que instalar la app: toca <b>Compartir</b> <span className="ios-ic">⎋</span> y luego <b>Añadir a pantalla de inicio</b>. Ábrela desde el icono y activa aquí los avisos.</>}
          </div>
        </span>
        {compacta && onCerrar && <button className="sec mini ico" onClick={onCerrar} aria-label="Ahora no">✕</button>}
      </div>
      {estado === 'inactivo' && avisoNavegador() && <div className="mut mt8">{avisoNavegador()}</div>}
      {estado === 'inactivo' && <button className="w100 mt10" disabled={busy} onClick={activar}>{busy ? 'Activando…' : '🔔 Activar avisos'}</button>}
      {estado === 'activo' && (
        <div className="row mt10 nowrap">
          <button className="sec f1" disabled={busy} onClick={probar}>Enviar prueba</button>
          <button className="sec" disabled={busy} onClick={desactivar}>Desactivar</button>
        </div>
      )}
      {msg && <div className="mut mt8">{msg}</div>}
    </div>
  )
}

// ---------- Guía para instalar la app (pantalla de entrada) ----------
// En Android, Chrome avisa de que se puede instalar: guardamos ese aviso para ofrecer un botón.
let avisoInstalar: any = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault()
    avisoInstalar = e
    window.dispatchEvent(new Event('gummi-instalable'))
  })
}

export function GuiaInstalar() {
  const [puede, setPuede] = useState(!!avisoInstalar)
  useEffect(() => {
    const f = () => setPuede(true)
    window.addEventListener('gummi-instalable', f)
    return () => window.removeEventListener('gummi-instalable', f)
  }, [])
  if (instalada()) return null // ya la tiene instalada: no hace falta la guía

  const ios = esIOS()
  const android = /android/i.test(navigator.userAgent)
  const instalar = async () => {
    if (!avisoInstalar) return
    avisoInstalar.prompt()
    try { await avisoInstalar.userChoice } catch { /* */ }
    avisoInstalar = null
    setPuede(false)
  }

  return (
    <div className="guia">
      <b className="guia-tit">📲 Instala la app y recibe avisos</b>
      <details open={android}>
        <summary>🤖 Android</summary>
        {puede && <button type="button" className="w100 mt8" onClick={instalar}>Instalar Gummi ahora</button>}
        <ol>
          <li>Abre esta web en <b>Chrome</b>.</li>
          <li>Toca el menú <b>⋮</b> (arriba a la derecha) → <b>«Instalar app»</b> o <b>«Añadir a pantalla de inicio»</b>.</li>
          <li>Abre <b>Gummi</b> desde el icono nuevo, entra con tu usuario y pulsa <b>«Activar avisos»</b> (acepta el permiso).</li>
        </ol>
      </details>
      <details open={ios}>
        <summary>🍎 iPhone</summary>
        <ol>
          <li>Abre esta web en <b>Safari</b> (no vale Chrome).</li>
          <li>Pulsa <b>Compartir</b> (el cuadrado con la flecha) → <b>«Añadir a pantalla de inicio»</b>.</li>
          <li>Abre la app <b>desde el icono nuevo</b>, entra con tu usuario y pulsa <b>«Activar avisos»</b>.</li>
        </ol>
        <p className="mut">Necesita iOS 16.4 o superior.</p>
      </details>
    </div>
  )
}
