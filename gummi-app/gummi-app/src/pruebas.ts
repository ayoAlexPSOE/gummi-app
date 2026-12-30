// Monedero de las versiones de prueba (ramas apuestas y beta).
// La base de datos es la misma que la de producción, así que aquí se atrapan todas las llamadas que gastan
// o ganan Gummis y se resuelven en este móvil, sin llegar a Supabase. En producción este archivo no hace nada.
// Si se añade un juego o una compra nueva, hay que atraparla también aquí.
import { MAX_TIRADA, TIRADAS_DIA, ganadoras, premioDe, total } from './reglasRuleta'

const CLAVE = 'gummi-pruebas'
export const SALDO_PRUEBAS = 10000
type Estado = { saldo: number; duelos: any[]; apuestas: any[]; items: string[]; cartas: string[]; tiradas: any[]; n: number }
const vacio = (): Estado => ({ saldo: SALDO_PRUEBAS, duelos: [], apuestas: [], items: [], cartas: [], tiradas: [], n: 1 })
let mem: Estado | null = null
const leer = (): Estado => {
  if (!mem) { try { mem = { ...vacio(), ...JSON.parse(localStorage.getItem(CLAVE) || '{}') } } catch { mem = vacio() } }
  return mem!
}
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(mem)) } catch { /* sin almacenamiento: dura lo que dure la pestaña */ } }
export const reiniciarPruebas = () => { mem = vacio(); guardar() }

const bien = (data: any = null) => ({ data, error: null })
const mal = (message: string) => ({ data: null, error: { message } })
const azar5 = () => Array.from({ length: 5 }, () => 'ICD'[Math.floor(Math.random() * 3)]).join('')
const goles = (t: string, p: string) => [...t].filter((x, i) => x !== p[i]).length
const hoy = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()
const YO = 'yo-pruebas' // se cambia por tu id al responder

const gastadas = (e: Estado) => e.duelos.filter((d) => (d.retador === YO ? d.estado !== 'fuera' && hoy(d.created_at) : d.estado === 'jugado' && hoy(d.jugado_at))).length
const jugar = (d: any) => {
  d.goles_a = goles(d.tiros_a, d.paradas_b); d.goles_b = goles(d.tiros_b, d.paradas_a)
  d.ganador = d.goles_a > d.goles_b ? d.retador : d.goles_b > d.goles_a ? d.rival : null
  d.estado = 'jugado'; d.jugado_at = new Date().toISOString()
}
const cobro = (d: any) => (d.ganador === YO ? d.importe * 2 : d.ganador ? 0 : d.importe)
const conId = (x: any, yo: string) => JSON.parse(JSON.stringify(x).split(YO).join(yo))

// Alguien te reta (botón de pruebas): lo suyo se elige al azar
export function retoDePrueba(rival: string, importe: number) {
  const e = leer()
  e.duelos.unshift({ id: e.n++, retador: rival, rival: YO, importe, estado: 'pendiente', tiros_a: azar5(), paradas_a: azar5(),
    created_at: new Date().toISOString(), caduca: new Date(Date.now() + 48 * 3600000 - 1000).toISOString() })
  guardar()
}
export const quitarLimitePruebas = () => { const e = leer(); e.duelos.forEach((d) => { for (const k of ['created_at', 'jugado_at']) if (d[k]) d[k] = new Date(new Date(d[k]).getTime() - 86400000).toISOString() }); guardar() }

export const quitarLimiteRuleta = () => { const e = leer(); e.tiradas.forEach((t) => { t.created_at = new Date(new Date(t.created_at).getTime() - 86400000).toISOString() }); guardar() }
const tiradasQuedan = (e: Estado) => Math.max(0, TIRADAS_DIA - e.tiradas.filter((t) => hoy(t.created_at)).length)

function ranking(e: Estado) {
  const m: Record<string, any> = {}
  for (const d of e.duelos.filter((x) => x.estado === 'jugado' && x.visto)) {
    for (const [j, r, g, enc, t, s] of [[d.retador, d.rival, d.goles_a, d.goles_b, d.tiros_a, d.paradas_a], [d.rival, d.retador, d.goles_b, d.goles_a, d.tiros_b, d.paradas_b]] as any[]) {
      const x = (m[j] ||= { jugador_id: j, jugados: 0, ganados: 0, empates: 0, goles: 0, paradas: 0, tira_i: 0, tira_c: 0, tira_d: 0, para_i: 0, para_c: 0, para_d: 0, le_ganas: 0, te_gana: 0 })
      x.jugados++; x.goles += g; x.paradas += 5 - enc
      if (d.ganador === j) x.ganados++
      if (!d.ganador) x.empates++
      for (const c of t) x['tira_' + c.toLowerCase()]++
      for (const c of s) x['para_' + c.toLowerCase()]++
      if (r === YO) { if (d.ganador === YO) x.le_ganas++; if (d.ganador === j) x.te_gana++ }
    }
  }
  return Object.values(m)
}

const rareza = () => { const r = Math.random(); return r < 0.55 ? 'comun' : r < 0.83 ? 'rara' : r < 0.95 ? 'epica' : r < 0.99 ? 'legendaria' : 'gummi' }
const sortear = (lista: any[]) => { const q = rareza(); const b = lista.filter((x) => x.rareza === q); const l = b.length ? b : lista; return l[Math.floor(Math.random() * l.length)] }

// Devuelve la respuesta de mentira, o undefined si esa llamada no mueve Gummis y puede ir a Supabase
async function atrapar(sb: any, fn: string, a: any): Promise<any> {
  const e = leer()
  const pagar = (n: number) => { if (e.saldo < n) return false; e.saldo -= n; return true }
  switch (fn) {
    case 'mi_saldo': return bien(e.saldo)
    // ---- penaltis: el rival responde solo, al azar ----
    case 'penaltis_mios': return bien(conId(e.duelos.filter((d) => d.estado !== 'fuera').slice(0, 40).map((d) => (d.estado === 'pendiente' ? { ...d, tiros_a: undefined, paradas_a: undefined } : d)), await yo(sb)))
    case 'penaltis_ranking': return bien(conId(ranking(e), await yo(sb)))
    case 'penaltis_quedan': return bien(Math.max(0, 5 - gastadas(e)))
    case 'penalti_retar': {
      if (gastadas(e) >= 5) return mal('Ya has gastado tus 5 tandas de hoy. Vuelve mañana')
      if (a.p_importe < 0 || a.p_importe > 200) return mal('Se pueden jugar de 0 a 200 Gummis')
      if (!pagar(a.p_importe)) return mal('No tienes Gummis suficientes')
      const d: any = { id: e.n++, retador: YO, rival: a.p_rival, importe: a.p_importe, visto: false, created_at: new Date().toISOString(),
        tiros_a: a.p_tiros, paradas_a: a.p_paradas, tiros_b: azar5(), paradas_b: azar5() }
      jugar(d); e.saldo += cobro(d); e.duelos.unshift(d); guardar()
      return bien(d.id)
    }
    case 'penalti_responder': {
      const d = e.duelos.find((x) => x.id === a.p_id && x.estado === 'pendiente')
      if (!d) return mal('Ese reto ya no está disponible')
      if (gastadas(e) >= 5) return mal('Ya has gastado tus 5 tandas de hoy. Mañana puedes responder')
      if (!pagar(d.importe)) return mal('No tienes Gummis suficientes')
      d.tiros_b = a.p_tiros; d.paradas_b = a.p_paradas; d.visto = true
      jugar(d); e.saldo += cobro(d); guardar()
      return bien(conId(d, await yo(sb)))
    }
    case 'penalti_rechazar': { const d = e.duelos.find((x) => x.id === a.p_id); if (d) d.estado = 'fuera'; guardar(); return bien() }
    case 'penalti_visto': { const d = e.duelos.find((x) => x.id === a.p_id); if (d) d.visto = true; guardar(); return bien() }
    // ---- ruleta: igual que en el servidor, pero el número sale aquí ----
    case 'ruleta_estado': return bien({ quedan: tiradasQuedan(e), ultimos: e.tiradas.slice(0, 20).map((t) => t.numero) })
    case 'ruleta_ranking': return bien(e.tiradas.length ? [{ jugador_id: await yo(sb), tiradas: e.tiradas.length, balance: e.tiradas.reduce((s, t) => s + t.premio - t.apostado, 0), mejor: Math.max(...e.tiradas.map((t) => t.premio - t.apostado)) }] : [])
    case 'ruleta_girar': {
      if (tiradasQuedan(e) < 1) return mal('Ya has gastado tus 10 tiradas de hoy. Vuelve mañana')
      const m = a.p_apuestas, apostado = total(m)
      if (!apostado || apostado > MAX_TIRADA) return mal('Se pueden jugar 200 Gummis por tirada como mucho')
      if (!pagar(apostado)) return mal('No tienes Gummis suficientes')
      const numero = crypto.getRandomValues(new Uint32Array(1))[0] % 37, premio = premioDe(m, numero)
      e.saldo += premio; e.tiradas.unshift({ numero, apostado, premio, created_at: new Date().toISOString() }); guardar()
      return bien({ id: e.tiradas.length, numero, apostado, premio, ganadoras: ganadoras(m, numero), saldo: e.saldo, quedan: tiradasQuedan(e) })
    }
    // ---- apuestas a los partidos: se quedan pendientes, no se resuelven ----
    case 'apostar': {
      const c = await sb.rpcReal('cuotas_partido', { p_partido: a.p_partido })
      const sel = a.p_sels.map((s: any) => ({ ...s, cuota: Number((c.data || []).find((q: any) => q.mercado === s.mercado && q.opcion === s.opcion)?.cuota || 1) }))
      if (!pagar(a.p_importe)) return mal('No tienes Gummis suficientes')
      e.apuestas.unshift({ id: e.n++, partido_id: a.p_partido, importe: a.p_importe, cuota: sel.reduce((x: number, s: any) => x * s.cuota, 1), estado: 'pendiente', selecciones: sel, created_at: new Date().toISOString() })
      guardar()
      return bien(1)
    }
    case 'mis_apuestas': return bien(e.apuestas)
    // ---- quiniela y leyenda: dan Gummis de verdad, así que aquí no se guardan ----
    case 'pronosticar': case 'pronosticar15': return bien()
    case 'leyenda_intentar': return mal('En la versión de pruebas no se juega la leyenda: gastarías tu intento de verdad. Juégala en la app normal')
    // ---- tienda ----
    case 'tienda_comprar': {
      const [cat, dia] = await Promise.all([sb.from('tienda_catalogo').select('*'), sb.rpcReal('tienda_diaria')])
      const precio = [...(dia.data || []), ...(cat.data || [])].find((x: any) => x.item === a.p_item && x.precio != null)?.precio
      if (precio == null) return mal('Eso no está a la venta')
      if (!pagar(precio)) return mal('No tienes Gummis suficientes')
      e.items.push(a.p_item); guardar()
      return bien(e.saldo)
    }
    case 'tienda_abrir_sobre': {
      const [cat, sob] = await Promise.all([sb.from('tienda_catalogo').select('*').eq('activo', true), sb.rpcReal('tienda_sobres_disponibles')])
      const s = (sob.data || []).find((x: any) => x.sobre === a.p_sobre)
      const x = sortear((cat.data || []).filter((i: any) => i.tipo === 'efecto' && (!i.temporada || i.temporada === s?.temporada)))
      if (!s || !x) return mal('No se ha podido abrir')
      if (!pagar(s.precio)) return mal('No tienes Gummis suficientes')
      const repetido = e.items.includes(x.item)
      if (!repetido) e.items.push(x.item)
      guardar()
      return bien([{ item: x.item, nombre: x.nombre, rareza: x.rareza, repetido, devuelto: 0, saldo: e.saldo }])
    }
    case 'tienda_abrir_sobre_cartas': {
      const [car, sob] = await Promise.all([sb.from('tienda_cartas').select('*').eq('activo', true), sb.rpcReal('tienda_sobre_cartas')])
      const s = (sob.data || [])[0], x = sortear((car.data || []).filter((i: any) => !i.temporada || i.temporada === s?.temporada))
      if (!s || !x) return mal('No se ha podido abrir')
      if (!pagar(s.precio)) return mal('No tienes Gummis suficientes')
      const repetido = e.cartas.includes(x.carta_id)
      if (!repetido) e.cartas.push(x.carta_id)
      guardar()
      return bien([{ carta_id: x.carta_id, nombre: x.nombre, rareza: x.rareza, repetido, devuelto: 0, saldo: e.saldo }])
    }
    // ponerse algo comprado aquí no se guarda (no lo tienes de verdad); lo que ya era tuyo, sí
    case 'tienda_poner': return e.items.includes('efecto:' + a.p_efecto) || e.items.includes('color:' + a.p_color) ? bien() : undefined
    case 'equipar_carta': return a.p_carta && e.cartas.includes(a.p_carta) ? bien() : undefined
  }
  return undefined
}

let miId = ''
const yo = async (sb: any) => {
  if (miId) return miId
  const { data } = await sb.auth.getSession()
  const r = await sb.from('perfiles').select('id').eq('user_id', data.session?.user?.id).maybeSingle()
  return (miId = r.data?.id || YO)
}

export function activarPruebas(sb: any) {
  sb.rpcReal = sb.rpc.bind(sb)
  sb.rpc = (fn: string, args: any = {}, op?: any) => atrapar(sb, fn, args).then((r) => (r !== undefined ? r : sb.rpcReal(fn, args, op)))
}
