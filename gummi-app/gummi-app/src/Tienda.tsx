// Tienda: efectos para la carta con las monedas de la app (nada de dinero real). Script 45.
// - Arriba, tu carta con el efecto que estás mirando (o el que llevas puesto).
// - Tienda del día: 2 comunes y 1 rara que se pueden comprar; cambia cada día a las 00:00.
// - Sobre: un efecto al azar según rareza (repetido = te devuelve monedas). Los de temporada, solo en sus fechas.
// - Mis efectos: los que tienes; tocas uno para verlo y te lo pones.
// - Todos los efectos: para verlos en tu carta y saber cómo se consiguen.
// - Colores del aura: el azul es gratis.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase'
import { aviso, confirmar } from './dialogos'
import { medias, invalidar } from './datos'
import { elegirCarta } from './cartas'
import { useAtras, vibra } from './movil'
import { miles as mon } from './util'
import Carta from './Carta'
import EfectoCarta, { COLORES_AURA, type Efecto } from './EfectoCarta'
import { pedirInclinacion, V_EFECTOS } from './EfectosExtra'
import logo from './logo.webp'

type Item = { item: string; tipo: 'efecto' | 'color'; nombre: string; rareza: string; precio: number | null; temporada: string | null; orden: number }
type Sobre = { sobre: string; nombre: string; precio: number; temporada: string | null }
type Diaria = { item: string; nombre: string; rareza: string; precio: number; cambia_en: string }
type Premio = { item: string; nombre: string; rareza: string; repetido: boolean; devuelto: number; saldo: number; carta?: boolean }
type CartaTienda = { carta_id: string; nombre: string; rareza: string; temporada: string | null; orden: number }
const PESO: Record<string, number> = { comun: 55, rara: 28, epica: 12, legendaria: 4, gummi: 1 }

const RAREZAS: [string, string][] = [['comun', 'Común'], ['rara', 'Rara'], ['epica', 'Épica'], ['legendaria', 'Legendaria'], ['gummi', 'Gummi']]
const PROB: Record<string, string> = { comun: '55 %', rara: '28 %', epica: '12 %', legendaria: '4 %', gummi: '1 %' }
const TEMPORADA: Record<string, string> = { navidad: '1 dic – 6 ene', halloween: '15 oct – 5 nov' }
const nombreRareza = (r: string) => RAREZAS.find(([k]) => k === r)?.[1] || r
const AZUL = COLORES_AURA[0]
const efectoDe = (item: string) => item.replace(/^efecto:/, '') as Efecto

export default function Tienda({ yo, saldo, onSaldo }: { yo: any; saldo: number | null; onSaldo: (n?: number) => void }) {
  const [cat, setCat] = useState<Item[]>([])
  const [tengo, setTengo] = useState<Set<string>>(new Set())
  const [tengoCartas, setTengoCartas] = useState<Set<string>>(new Set())
  const [puesto, setPuesto] = useState<{ efecto: Efecto | null; color: string }>({ efecto: null, color: AZUL })
  const [sobres, setSobres] = useState<Sobre[]>([])
  const [diaria, setDiaria] = useState<Diaria[]>([])
  const [cartasT, setCartasT] = useState<CartaTienda[] | null>(null)
  const [sobreCartas, setSobreCartas] = useState<{ precio: number; temporada: string | null } | null>(null)
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 30000); return () => clearInterval(t) }, [])
  const [mirando, setMirando] = useState<{ efecto: Efecto | null; color: string } | null>(null)
  const [miMedia, setMiMedia] = useState<number | null>(null)
  const [premio, setPremio] = useState<Premio | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [falta, setFalta] = useState(false)
  // Modo prueba (solo admin): sobres gratis e infinitos, sorteados en el móvil. No gasta monedas ni guarda nada.
  const [prueba, setPrueba] = useState(false)
  const admin = yo.rol === 'admin'

  const cargar = async () => {
    const [c, i, p, s, dd, tc, sc, cj] = await Promise.all([
      supabase.from('tienda_catalogo').select('*').eq('activo', true).order('orden'),
      supabase.from('inventario').select('item').eq('jugador_id', yo.id),
      supabase.from('efecto_puesto').select('efecto,color').eq('jugador_id', yo.id).maybeSingle(),
      supabase.rpc('tienda_sobres_disponibles'),
      supabase.rpc('tienda_diaria'),
      supabase.from('tienda_cartas').select('carta_id,nombre,rareza,temporada,orden').eq('activo', true).order('orden'),
      supabase.rpc('tienda_sobre_cartas'),
      supabase.from('cartas_jugador').select('carta_id').eq('jugador_id', yo.id),
    ])
    if (c.error) { setFalta(true); return }
    setCat((c.data as Item[]) || [])
    setTengo(new Set((i.data || []).map((x: any) => x.item)))
    if (p.data) setPuesto({ efecto: (p.data as any).efecto || null, color: (p.data as any).color || AZUL })
    setSobres((s.data as Sobre[]) || [])
    setDiaria((dd.data as Diaria[]) || [])
    setCartasT(tc.error ? null : ((tc.data as CartaTienda[]) || []))   // sin el script 47 no sale el sobre de cartas
    setSobreCartas(sc.error ? null : (((sc.data as any[]) || [])[0] || null))
    setTengoCartas(new Set(((cj as any).data || []).map((x: any) => x.carta_id)))
  }
  useEffect(() => { cargar() }, [yo.id])
  // Al volver a la app (o a la pestaña) se recarga: así a las 00:00 sale la tienda nueva sin tener que cerrar nada
  useEffect(() => {
    const volver = () => { if (document.visibilityState === 'visible') { setAhora(Date.now()); cargar() } }
    document.addEventListener('visibilitychange', volver)
    window.addEventListener('focus', volver)
    return () => { document.removeEventListener('visibilitychange', volver); window.removeEventListener('focus', volver) }
  }, [yo.id])
  useEffect(() => { medias().then((m: any) => setMiMedia((m?.data || m || {})[yo.id] ?? null)).catch(() => {}) }, [yo.id])

  const cambia = diaria[0]?.cambia_en ? new Date(diaria[0].cambia_en).getTime() : null
  useEffect(() => { if (cambia && ahora >= cambia) cargar() }, [ahora, cambia])
  const quedan = cambia ? Math.max(0, cambia - ahora) : 0
  const reloj = `${Math.floor(quedan / 3600000)} h ${Math.floor((quedan % 3600000) / 60000)} min`
  const efectos = useMemo(() => cat.filter((x) => x.tipo === 'efecto'), [cat])
  const colores = useMemo(() => cat.filter((x) => x.tipo === 'color'), [cat])
  const misEfectos = efectos.filter((x) => tengo.has(x.item))
  const ver = mirando || puesto
  const tieneColor = (c: string) => c === AZUL || tengo.has('color:' + c)

  const poner = async (efecto: Efecto | null, color = puesto.color) => {
    const col = tieneColor(color) ? color : AZUL
    const r = await supabase.rpc('tienda_poner', { p_efecto: efecto, p_color: col })
    if (r.error) return aviso(r.error.message, 'error')
    vibra()
    setPuesto({ efecto, color: col })
    setMirando(null)
    invalidar('efectos')
    aviso(efecto ? '¡Puesto! Ahora todos lo ven en tu carta' : 'Efecto quitado', 'ok')
  }

  const comprar = async (x: { item: string; nombre: string; tipo?: string; precio: number | null }) => {
    if (x.precio == null) return
    if (saldo != null && saldo < x.precio) return aviso('No tienes Gummis suficientes', 'error')
    if (!(await confirmar(`¿Comprar ${x.nombre} por 🪙 ${mon(x.precio)}?`, { si: 'Comprar' }))) return
    setOcupado(true)
    const r = await supabase.rpc('tienda_comprar', { p_item: x.item })
    setOcupado(false)
    if (r.error) return aviso(r.error.message, 'error')
    onSaldo(r.data as number)
    setTengo((t) => new Set([...t, x.item]))
    if (x.item.startsWith('efecto:')) await poner(efectoDe(x.item))
    else await poner(puesto.efecto, x.item.replace(/^color:/, ''))
  }

  const abrirPrueba = (s: Sobre) => {
    const r = Math.random()
    const rar = r < 0.55 ? 'comun' : r < 0.83 ? 'rara' : r < 0.95 ? 'epica' : r < 0.99 ? 'legendaria' : 'gummi'
    const pool = efectos.filter((x) => x.rareza === rar && (!x.temporada || x.temporada === s.temporada))
    const x = pool[Math.floor(Math.random() * pool.length)] || efectos[0]
    if (!x) return
    setPremio({ item: x.item, nombre: x.nombre, rareza: x.rareza, repetido: false, devuelto: 0, saldo: saldo ?? 0 })
  }

  // ---------- Sobre de cartas (script 47) ----------
  const cartasHoy = (cartasT || []).filter((x) => !x.temporada || x.temporada === sobreCartas?.temporada)
  const pesoTotal = [...new Set(cartasHoy.map((x) => x.rareza))].reduce((a, r) => a + (PESO[r] || 0), 0)
  const probCarta = (x: CartaTienda) => {
    const n = cartasHoy.filter((y) => y.rareza === x.rareza).length
    return pesoTotal && n ? (100 * (PESO[x.rareza] || 0)) / pesoTotal / n : 0
  }
  const abrirCartas = async () => {
    if (!sobreCartas) return
    if (prueba) {
      let r = Math.random() * pesoTotal, rar = ''
      for (const k of ['comun', 'rara', 'epica', 'legendaria', 'gummi']) {
        if (!cartasHoy.some((x) => x.rareza === k)) continue
        rar = k; r -= PESO[k]; if (r < 0) break
      }
      const pool = cartasHoy.filter((x) => x.rareza === rar)
      const x = pool[Math.floor(Math.random() * pool.length)]
      if (x) setPremio({ item: x.carta_id, nombre: x.nombre, rareza: x.rareza, repetido: false, devuelto: 0, saldo: saldo ?? 0, carta: true })
      return
    }
    if (saldo != null && saldo < sobreCartas.precio) return aviso('No tienes Gummis suficientes', 'error')
    if (!(await confirmar(`¿Abrir un sobre de cartas por 🪙 ${mon(sobreCartas.precio)}?`, { si: 'Abrir' }))) return
    setOcupado(true)
    const r = await supabase.rpc('tienda_abrir_sobre_cartas')
    setOcupado(false)
    if (r.error) return aviso(r.error.message, 'error')
    const p = ((r.data as any[]) || [])[0]
    if (!p) return
    onSaldo(p.saldo)
    if (!p.repetido) setTengoCartas((t) => new Set([...t, p.carta_id]))
    setPremio({ item: p.carta_id, nombre: p.nombre, rareza: p.rareza, repetido: p.repetido, devuelto: p.devuelto, saldo: p.saldo, carta: true })
  }

  const abrir = async (s: Sobre) => {
    if (prueba) return abrirPrueba(s)
    if (saldo != null && saldo < s.precio) return aviso('No tienes Gummis suficientes', 'error')
    if (!(await confirmar(`¿Abrir ${s.nombre} por 🪙 ${mon(s.precio)}?`, { si: 'Abrir' }))) return
    setOcupado(true)
    const r = await supabase.rpc('tienda_abrir_sobre', { p_sobre: s.sobre })
    setOcupado(false)
    if (r.error) return aviso(r.error.message, 'error')
    const p = ((r.data as any[]) || [])[0] as Premio | undefined
    if (!p) return
    onSaldo(p.saldo)
    if (!p.repetido) setTengo((t) => new Set([...t, p.item]))
    setPremio(p)
  }

  if (falta) return <div className="card mut">No se ha podido cargar. Cierra la app y vuelve a abrirla; si sigue igual, díselo al admin.</div>

  const mirar = (efecto: Efecto | null, color = ver.color) => {
    vibra(8)
    setMirando({ efecto, color })
    // que se vea la carta con el efecto (aunque estés más abajo en la lista)
    document.querySelector('.tienda-escaparate')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (efecto === 'holo') pedirInclinacion()
  }
  const sel = (e: Efecto | null) => ver.efecto === e

  return (
    <div className="tienda">
      <div className="card tienda-escaparate">
        <div className="tienda-carta">
          <EfectoCarta efecto={ver.efecto} color={ver.color}><Carta p={yo} nota={miMedia} skin={yo.carta} /></EfectoCarta>
        </div>
        <div className="tienda-estado">
          {mirando
            ? <>Estás viendo <b>{efectos.find((x) => efectoDe(x.item) === mirando.efecto)?.nombre || 'sin efecto'}</b>
              <button className="sec mini" onClick={() => setMirando(null)}>Volver al mío</button></>
            : <>Llevas <b>{efectos.find((x) => efectoDe(x.item) === puesto.efecto)?.nombre || 'ningún efecto'}</b></>}
        </div>
      </div>

      {diaria.length > 0 && <>
        <h3 className="tienda-h">🗓️ Tienda del día <span className="mut fs12">cambia en {reloj}</span></h3>
        <div className="tienda-diaria">
          {diaria.map((x) => (
            <button key={x.item} className={'tienda-dia r-' + x.rareza + (sel(efectoDe(x.item)) ? ' on' : '')} onClick={() => mirar(efectoDe(x.item))}>
              <span className="tienda-dia-carta">
                <EfectoCarta efecto={efectoDe(x.item)} color={AZUL}><Carta mini p={yo} nota={miMedia} skin={yo.carta} /></EfectoCarta>
              </span>
              <span className="nom">{x.nombre}</span>
              <span className={'tienda-rz r-' + x.rareza}>{nombreRareza(x.rareza)}</span>
              {tengo.has(x.item) ? <span className="tienda-ya">Ya lo tienes</span> : <span className="tienda-precio">🪙 {mon(x.precio)}</span>}
            </button>
          ))}
        </div>
      </>}

      {sobres.length > 0 && <>
        <h3 className="tienda-h">🎁 Sobres</h3>
        {admin && (
          <label className={'tienda-prueba' + (prueba ? ' on' : '')}>
            <input type="checkbox" checked={prueba} onChange={(e) => setPrueba(e.target.checked)} />
            <span>🧪 <b>Modo prueba (admin)</b>: sobres gratis e infinitos. No gasta Gummis ni guarda nada.</span>
          </label>
        )}
        <div className="tienda-sobres">
          {sobres.map((s) => (
            <button key={s.sobre} className="tienda-sobre" disabled={ocupado} onClick={() => abrir(s)}>
              <span className="tienda-sobre-pack"><Pack temporada={s.temporada} /></span>
              <span className="tienda-sobre-info">
                <b>{s.nombre}</b>
                <span className="tienda-precio grande">{prueba ? '🧪 Gratis (prueba)' : '🪙 ' + mon(s.precio)}</span>
                <span className="tienda-probs">
                  {RAREZAS.map(([r, nom]) => <span key={r} className={'r-' + r}><i />{nom} <b>{PROB[r]}</b></span>)}
                </span>
                {s.temporada === 'navidad' && <span className="tienda-temp">🎄 Hasta el 6 de enero, en este sobre también te puede tocar el efecto <b>Navidad</b> (categoría Gummi).</span>}
                {s.temporada === 'halloween' && <span className="tienda-temp">🎃 Hasta el 5 de noviembre, en este sobre también te puede tocar el efecto <b>Halloween</b> (categoría Gummi).</span>}
                <span className="tienda-abrir">Abrir sobre</span>
              </span>
            </button>
          ))}
        </div>
        <div className="mut fs12 tienda-nota">Si te sale uno que ya tienes, te devuelve Gummis: 150 · 300 · 600 · 1.500 · 3.000 según rareza.</div>
      </>}

      {cartasT && cartasT.length > 0 && sobreCartas && <>
        <h3 className="tienda-h">🃏 Sobre de cartas</h3>
        <button className="tienda-sobre" disabled={ocupado} onClick={abrirCartas}>
          <span className="tienda-sobre-pack"><Pack cartas /></span>
          <span className="tienda-sobre-info">
            <b>Sobre de cartas</b>
            <span className="tienda-precio grande">{prueba ? '🧪 Gratis (prueba)' : '🪙 ' + mon(sobreCartas.precio)}</span>
            <span className="mut fs12">Una carta nueva para tu colección, que te puedes poner como cualquier otra.</span>
            <span className="tienda-probs">
              {RAREZAS.filter(([r]) => cartasHoy.some((x) => x.rareza === r)).map(([r, nom]) => <span key={r} className={'r-' + r}><i />{nom} <b>{Math.round((100 * PESO[r]) / pesoTotal)} %</b></span>)}
            </span>
            <span className="tienda-abrir">Abrir sobre</span>
          </span>
        </button>
        <div className="tienda-cartas-lista">
          {cartasT.map((x) => {
            const hoy = !x.temporada || x.temporada === sobreCartas.temporada
            const mia = tengoCartas.has(x.carta_id)
            return (
              <div key={x.carta_id} className={'tienda-carta-mini r-' + x.rareza + (hoy ? '' : ' fuera')}>
                <Carta p={yo} nota={miMedia} skin={x.carta_id} mini />
                <span className="nom">{x.nombre}</span>
                <span className={'tienda-rz r-' + x.rareza}>{nombreRareza(x.rareza)}</span>
                {mia ? <span className="tienda-ya">Ya la tienes</span>
                  : hoy ? <span className="tienda-precio">{probCarta(x).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %</span>
                  : <span className="mut fs11">🗓️ {TEMPORADA[x.temporada!]}</span>}
              </div>
            )
          })}
        </div>
        <div className="mut fs12 tienda-nota">Si te sale una que ya tienes, te devuelve Gummis: 150 · 300 · 600 · 1.500 · 3.000 según rareza.</div>
      </>}

      <h3 className="tienda-h">✨ Mis efectos</h3>
      {!misEfectos.length
        ? <div className="card mut fs12">Aún no tienes ninguno. Cómpralo suelto o prueba suerte con un sobre.</div>
        : <div className="tienda-grid">
            <button className={'tienda-item' + (sel(null) ? ' on' : '')} onClick={() => mirar(null)}><span className="nom">Sin efecto</span></button>
            {misEfectos.map((x) => (
              <button key={x.item} className={'tienda-item r-' + x.rareza + (sel(efectoDe(x.item)) ? ' on' : '')} onClick={() => mirar(efectoDe(x.item))}>
                <span className="nom">{x.nombre}</span>
                {puesto.efecto === efectoDe(x.item) && <span className="tienda-puesto">Puesto</span>}
              </button>
            ))}
          </div>}
      {mirando && mirando.efecto !== puesto.efecto && (mirando.efecto == null || tengo.has('efecto:' + mirando.efecto)) && (
        <button className="tienda-poner" onClick={() => poner(mirando.efecto)}>{mirando.efecto ? 'Ponérmelo' : 'Quitar mi efecto'}</button>
      )}

      {(ver.efecto === 'aura') && <>
        <h3 className="tienda-h">🎨 Color del aura</h3>
        <div className="tienda-colores">
          {[AZUL, ...colores.map((c) => c.item.replace(/^color:/, ''))].map((c) => {
            const it = colores.find((x) => x.item === 'color:' + c)
            const mio = tieneColor(c)
            return (
              <button key={c} className={'tienda-color' + (ver.color === c ? ' on' : '')} style={{ ['--c' as any]: c }}
                onClick={() => mio && puesto.efecto === 'aura' && !mirando ? poner('aura', c) : mirar('aura', c)}>
                <i />{mio ? <span>{puesto.efecto === 'aura' && puesto.color === c ? 'Puesto' : 'Tuyo'}</span> : <span>🪙 {mon(it?.precio || 0)}</span>}
              </button>
            )
          })}
        </div>
        {mirando?.efecto === 'aura' && !tieneColor(mirando.color) && (() => {
          const it = colores.find((x) => x.item === 'color:' + mirando.color)
          return it ? <button className="tienda-poner" disabled={ocupado} onClick={() => comprar(it)}>Comprar {it.nombre} · 🪙 {mon(it.precio || 0)}</button> : null
        })()}
        {mirando?.efecto === 'aura' && tieneColor(mirando.color) && tengo.has('efecto:aura') && (mirando.color !== puesto.color || puesto.efecto !== 'aura') && (
          <button className="tienda-poner" onClick={() => poner('aura', mirando.color)}>Ponerme el aura en este color</button>
        )}
      </>}

      <h3 className="tienda-h">📖 Todos los efectos</h3>
      {RAREZAS.map(([r, nom]) => {
        const xs = efectos.filter((x) => x.rareza === r)
        if (!xs.length) return null
        return (
          <div key={r} className="tienda-rareza">
            <div className={'tienda-rareza-t r-' + r}>{nom} <span className="mut">· {PROB[r]} en sobre</span></div>
            <div className="tienda-grid">
              {xs.map((x) => (
                <button key={x.item} className={'tienda-item r-' + x.rareza + (sel(efectoDe(x.item)) ? ' on' : '')} onClick={() => mirar(efectoDe(x.item))}>
                  <span className="nom">{x.nombre}</span>
                  {tengo.has(x.item) ? <span className="tienda-ya">Ya lo tienes</span>
                    : x.temporada ? <span className="tienda-precio fs11">🗓️ {TEMPORADA[x.temporada]}</span> : null}
                </button>
              ))}
            </div>
          </div>
        )
      })}
      {mirando?.efecto && !tengo.has('efecto:' + mirando.efecto) && (() => {
        const hoy = diaria.find((x) => efectoDe(x.item) === mirando.efecto)
        const it = efectos.find((x) => efectoDe(x.item) === mirando.efecto)
        if (hoy) return <button className="tienda-poner" disabled={ocupado} onClick={() => comprar(hoy)}>Comprar {hoy.nombre} · 🪙 {mon(hoy.precio)}</button>
        if (!it) return null
        return <div className="card mut fs12 tienda-nota tienda-aviso">{it.nombre}: {it.temporada ? `solo puede salir en el sobre del ${TEMPORADA[it.temporada]}` : it.precio != null ? 'sale en sobres y algunos días en la tienda del día' : 'solo sale en sobres'}.</div>
      })()}

      {premio && <AbrirSobre yo={yo} nota={miMedia} p={premio} color={puesto.color} temporada={sobres[0]?.temporada} prueba={prueba}
        onPoner={() => {
          const it = premio.item; setPremio(null)
          if (premio.carta) {
            if (prueba) return
            setTengoCartas((t) => new Set([...t, it]))
            elegirCarta(yo.id, it).then(() => { invalidar('perfiles'); aviso('¡Carta puesta! Ahora todos la ven', 'ok') })
            return
          }
          const e = efectoDe(it); if (prueba) mirar(e); else poner(e)
        }}
        onCerrar={() => setPremio(null)} />}
    </div>
  )
}

// Sobre estilo "pack" de juego de fútbol: cuerpo alargado con sellos metálicos arriba y abajo,
// fondo de esquirlas de luz, una carta misteriosa dorada en el centro y letras grandes en cursiva.
// La versión de Navidad cambia la carta por un árbol con su estrella, bolas, regalos y nieve.
const sello = (y: number, abajo = false) => {
  // borde dentado del sello (zigzag) + estrías verticales
  let d = `M0 ${y}`
  for (let x = 0; x <= 200; x += 5) d += ` L${x} ${abajo ? y + (x % 10 ? 4 : 0) : y - (x % 10 ? 4 : 0)}`
  return d
}
const CARTA_PACK = 'M100 92 L112 86 L130 88 L140 96 L140 182 C140 194 124 200 100 208 C76 200 60 194 60 182 L60 96 L70 88 L88 86 Z'
const ESQUIRLAS = [
  'M8 40 L70 40 L20 140 Z', 'M192 60 L120 40 L192 170 Z', 'M8 200 L60 150 L40 280 L8 280 Z', 'M192 210 L150 280 L192 280 Z',
  'M60 40 L140 40 L100 120 Z', 'M20 120 L90 300 L8 300 Z',
]
export function Pack({ temporada, cartas }: { temporada?: string | null; cartas?: boolean }) {
  const u = useId().replace(/:/g, '')
  const id = (n: string) => `pk-${n}-${u}`, url = (n: string) => `url(#pk-${n}-${u})`
  const nav = temporada === 'navidad'
  const hw = temporada === 'halloween'
  // Sobre de cartas: diseño de Alex (imagen)
  if (cartas) return (
    <span className="pack pack-img pack-cartas">
      <img src={`${import.meta.env.BASE_URL}efectos/sobre_cartas.webp?v=${V_EFECTOS}`} alt="" draggable={false} />
      <i className="pack-brillo" />
    </span>
  )
  // Navidad: el diseño de Alex (imagen), con el reflejo por encima
  if (nav) return (
    <span className="pack pack-img t-navidad">
      <img src={`${import.meta.env.BASE_URL}efectos/sobre_navidad.webp?v=${V_EFECTOS}`} alt="" draggable={false} />
      <i className="pack-brillo" />
    </span>
  )
  const fondo = nav ? ['#3d0610', '#b3121b', '#1a0306'] : hw ? ['#1a0630', '#6a2cff', '#0d0318'] : ['#05082a', '#1d2fd6', '#03051a']
  const brillo = nav ? '#ffd23f' : hw ? '#ff8a1a' : '#5fd4ff'
  return (
    <span className={'pack' + (temporada ? ' t-' + temporada : '')}>
      <svg className="pack-svg" viewBox="0 0 200 320" aria-hidden="true">
        <defs>
          <linearGradient id={id('fondo')} x1="0" y1="0" x2=".3" y2="1">
            <stop offset="0" stopColor={fondo[0]} /><stop offset=".45" stopColor={fondo[1]} /><stop offset="1" stopColor={fondo[2]} />
          </linearGradient>
          <linearGradient id={id('oro')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff4c2" /><stop offset=".3" stopColor="#ffd34d" /><stop offset=".6" stopColor="#c98a12" /><stop offset=".8" stopColor="#ffe27a" /><stop offset="1" stopColor="#8a5a0a" />
          </linearGradient>
          <linearGradient id={id('metal')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={nav ? '#ffe9a3' : '#e9eefc'} /><stop offset=".5" stopColor={nav ? '#c9921a' : '#8d97b8'} /><stop offset="1" stopColor={nav ? '#fff1c2' : '#dfe5f8'} />
          </linearGradient>
          <pattern id={id('estria')} width="4" height="10" patternUnits="userSpaceOnUse">
            <rect width="2" height="10" fill="#ffffff55" /><rect x="2" width="2" height="10" fill="#00000033" />
          </pattern>
          <radialGradient id={id('foco')} cx=".5" cy=".45" r=".55">
            <stop offset="0" stopColor={brillo} stopOpacity=".75" /><stop offset=".5" stopColor={brillo} stopOpacity=".18" /><stop offset="1" stopColor={brillo} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id('verde')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3fbf5f" /><stop offset=".6" stopColor="#167a35" /><stop offset="1" stopColor="#0b4a20" /></linearGradient>
          <clipPath id={id('cuerpo')}><rect x="0" y="24" width="200" height="272" /></clipPath>
        </defs>

        {/* cuerpo */}
        <rect x="0" y="24" width="200" height="272" fill={url('fondo')} />
        <g clipPath={url('cuerpo')}>
          {ESQUIRLAS.map((d, i) => <path key={i} d={d} fill="#fff" opacity={0.05 + (i % 3) * 0.03} />)}
          <path d="M-20 250 L220 70 L220 90 L-20 270 Z" fill={brillo} opacity=".22" />
          <path d="M-20 290 L220 110 L220 116 L-20 296 Z" fill="#fff" opacity=".25" />
          <circle cx="100" cy="150" r="110" fill={url('foco')} />
          {/* rayos detrás del centro */}
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M100 150 L94 20 L106 20 Z" fill="#fff" opacity=".07" transform={`rotate(${i * 30} 100 150)`} />
          ))}
        </g>

        {nav ? <>
          {/* árbol de Navidad */}
          <g className="pack-arbol" transform="translate(100 156) scale(.86) translate(-100 -170)">
            <rect x="93" y="200" width="14" height="16" rx="2" fill="#6b3b12" />
            <path d="M100 96 L136 150 L122 150 L146 186 L128 186 L154 214 L46 214 L72 186 L54 186 L78 150 L64 150 Z" fill={url('verde')} stroke="#0b3d18" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M74 152 Q100 166 128 150 M62 188 Q100 204 140 186" fill="none" stroke="#ffd23f" strokeWidth="2" strokeDasharray="1 4" strokeLinecap="round" />
            {[[86, 140, '#ff3b3b'], [114, 136, '#3ddcff'], [78, 176, '#ffd23f'], [104, 172, '#ff3b3b'], [128, 178, '#ffffff'], [66, 204, '#3ddcff'], [92, 200, '#ffd23f'], [118, 206, '#ff3b3b'], [140, 206, '#ffd23f']].map(([x, y, c], i) => (
              <circle key={i} className="pack-bola" cx={x as number} cy={y as number} r="4.2" fill={c as string} stroke="#0006" strokeWidth=".6" style={{ animationDelay: `${i * 0.23}s` }} />
            ))}
            <path className="pack-estrella" d="M100 78 l4.7 9.6 10.6 1.5-7.7 7.5 1.8 10.5L100 102.2l-9.4 4.9 1.8-10.5-7.7-7.5 10.6-1.5z" fill={url('oro')} stroke="#8a5a0a" strokeWidth="1" />
            {/* regalos */}
            <g stroke="#0005" strokeWidth=".8">
              <rect x="52" y="212" width="22" height="18" fill="#3ddcff" /><rect x="61" y="212" width="4" height="18" fill="#ffd23f" />
              <rect x="128" y="208" width="24" height="22" fill="#ff3b3b" /><rect x="138" y="208" width="4" height="22" fill="#fff" />
              <rect x="78" y="218" width="18" height="12" fill="#b45cff" /><rect x="85" y="218" width="4" height="12" fill="#fff" />
            </g>
          </g>
          {/* nieve cayendo */}
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} className="pack-copo" cx={(i * 47) % 196 + 2} cy={40 + ((i * 71) % 240)} r={i % 3 ? 1.3 : 2} fill="#fff" style={{ animationDelay: `-${(i * 0.37) % 4}s` }} />
          ))}
        </> : <>
          {/* carta misteriosa dorada */}
          <g className="pack-carta">
            <path d={CARTA_PACK} transform="translate(100 147) scale(1.18) translate(-100 -147)" fill="#0008" />
            <path d={CARTA_PACK} fill={url('oro')} stroke="#fff6" strokeWidth="1" />
            <path d={CARTA_PACK} transform="translate(100 147) scale(.86) translate(-100 -147)" fill="#1a1205" opacity=".85" />
            <text x="100" y="172" textAnchor="middle" className="pack-interroga" fill={url('oro')}>?</text>
          </g>
        </>}

        {/* sellos metálicos arriba y abajo */}
        <path d={sello(4) + ' L200 30 L0 30 Z'} fill={url('metal')} />
        <path d={sello(4) + ' L200 30 L0 30 Z'} fill={url('estria')} />
        <path d={sello(316, true) + ' L200 290 L0 290 Z'} fill={url('metal')} />
        <path d={sello(316, true) + ' L200 290 L0 290 Z'} fill={url('estria')} />
        {nav && <path d="M0 30 C10 40 18 36 26 30 C34 42 46 40 52 30 C62 44 74 38 80 30 C90 40 104 42 110 30 C120 38 132 44 140 30 C150 40 164 38 170 30 C178 42 192 38 200 30 L200 26 L0 26 Z" fill="#fff" />}
        <line x1="8" y1="38" x2="192" y2="38" stroke="#ffffff66" strokeDasharray="4 3" strokeWidth="1" />

        {/* logo y textos */}
        <image href={logo} x="72" y={nav ? 38 : 40} width="56" height={nav ? 36 : 44} preserveAspectRatio="xMidYMid meet" />
        <g className="pack-letras">
          <text x="100" y="252" textAnchor="middle" className="pack-tit">EFECTOS</text>
          <rect x="34" y="260" width="132" height="18" rx="3" fill={nav ? '#ffd23f' : url('oro')} />
          <text x="100" y="273" textAnchor="middle" className="pack-band">{nav ? '★ EDICIÓN NAVIDAD ★' : hw ? '★ EDICIÓN HALLOWEEN ★' : '★ SOBRE PREMIUM ★'}</text>
        </g>
        <rect x="1" y="25" width="198" height="270" fill="none" stroke="#ffffff30" strokeWidth="2" />
      </svg>
      <i className="pack-brillo" />
    </span>
  )
}

// Animación de abrir un sobre de efectos (mismo estilo que los sobres de cartas)
function AbrirSobre({ yo, nota, p, color, temporada, prueba, onPoner, onCerrar }: { yo: any; nota: number | null; p: Premio; color: string; temporada?: string | null; prueba?: boolean; onPoner: () => void; onCerrar: () => void }) {
  const nivel = p.rareza === 'legendaria' || p.rareza === 'gummi' ? 3 : p.rareza === 'epica' ? 2 : 1
  const [s1, s2] = ({ comun: ['#9fd8ff', '#102a4a'], rara: ['#6be0ff', '#06304a'], epica: ['#c77dff', '#2a0b4a'], legendaria: ['#ffd23f', '#3a2808'], gummi: ['#ff6fe0', '#2a0b3a'] } as Record<string, string[]>)[p.rareza] || ['#9fd8ff', '#102a4a']
  const [fase, setFase] = useState<'sobre' | 'destello' | 'carta'>('sobre')
  const espera = nivel === 3 ? 2600 : nivel === 2 ? 2000 : 1500
  const chispas = nivel === 3 ? 26 : nivel === 2 ? 16 : 10
  useAtras(true, onCerrar)
  // Los temporizadores se cancelan al saltar: si no, la animación volvía a salir (se veía doble)
  const tiempos = useRef<ReturnType<typeof setTimeout>[]>([])
  const parar = () => { tiempos.current.forEach(clearTimeout); tiempos.current = [] }
  useEffect(() => {
    vibra(20)
    tiempos.current.push(setTimeout(() => { setFase('destello'); vibra(nivel === 3 ? 80 : 40) }, espera))
    tiempos.current.push(setTimeout(() => setFase('carta'), espera + (nivel === 3 ? 500 : 300)))
    return parar
  }, [])
  const saltar = () => { if (fase !== 'carta') { parar(); setFase('carta') } }
  return createPortal(
    <div className={'sobre-capa fase-' + fase + ' nivel-' + nivel} style={{ ['--s1' as any]: s1, ['--s2' as any]: s2, ['--dur' as any]: espera / 1000 - 0.5 + 's' }} onClick={saltar} role="dialog" aria-label={`Efecto: ${p.nombre}`}>
      <div className="sobre-rayos" />
      {fase !== 'carta' && <div className={'sobre sobre-pack' + (p.carta ? ' de-cartas' : '')}><Pack temporada={temporada} cartas={p.carta} /></div>}
      {fase === 'destello' && <div className="sobre-flash" />}
      {nivel === 3 && fase !== 'carta' && <div className="sobre-aura" />}
      {fase === 'carta' && (
        <div className="sobre-resultado" onClick={(e) => e.stopPropagation()}>
          <div className="sobre-titulo">{p.repetido ? (p.carta ? 'Repetida' : 'Repetido') : p.carta ? (p.rareza === 'gummi' ? '¡Carta GUMMI!' : nivel === 3 ? '¡Carta legendaria!' : nivel === 2 ? '¡Carta épica!' : '¡Carta nueva!') : p.rareza === 'gummi' ? '¡Efecto GUMMI!' : nivel === 3 ? '¡Efecto legendario!' : nivel === 2 ? '¡Efecto épico!' : '¡Nuevo efecto!'}</div>
          <div className="sobre-carta tienda-sobre-carta">
            {p.carta
              ? <EfectoCarta efecto={null}><Carta p={yo} nota={nota} skin={p.item} /></EfectoCarta>
              : <EfectoCarta efecto={efectoDe(p.item)} color={color}><Carta p={yo} nota={nota} skin={yo.carta} /></EfectoCarta>}
          </div>
          <div className="sobre-nombre">{p.nombre}</div>
          <div className="mut fs12">{prueba ? '🧪 Prueba · ' : ''}{nombreRareza(p.rareza)}{p.repetido ? ` · Ya ${p.carta ? 'la' : 'lo'} tenías: te devolvemos 🪙 ${mon(p.devuelto)}` : ''}</div>
          <div className="row mt14" style={{ gap: 8, justifyContent: 'center' }}>
            {!p.repetido && !(p.carta && prueba) && <button onClick={() => { vibra(); onPoner() }}>{prueba ? 'Verlo en mi carta' : p.carta ? 'Ponérmela' : 'Ponérmelo'}</button>}
            <button className="sec" onClick={onCerrar}>Cerrar</button>
          </div>
        </div>
      )}
      {[...Array(chispas)].map((_, i) => <i key={i} className="sobre-chispa" style={{ ['--i' as any]: i, ['--n' as any]: chispas }} />)}
    </div>,
    document.body,
  )
}
