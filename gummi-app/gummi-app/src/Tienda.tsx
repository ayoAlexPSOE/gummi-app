// Tienda: efectos para la carta con las monedas de la app (nada de dinero real). Script 45.
// - Arriba, tu carta con el efecto que estás mirando (o el que llevas puesto).
// - Tienda del día: 2 comunes y 1 rara que se pueden comprar; cambia cada día a las 00:00.
// - Sobre: un efecto al azar según rareza (repetido = te devuelve monedas). Los de temporada, solo en sus fechas.
// - Mis efectos: los que tienes; tocas uno para verlo y te lo pones.
// - Todos los efectos: para verlos en tu carta y saber cómo se consiguen.
// - Colores del aura: el azul es gratis.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase'
import { aviso, confirmar } from './dialogos'
import { medias, invalidar } from './datos'
import { useAtras, vibra } from './movil'
import Carta from './Carta'
import EfectoCarta, { COLORES_AURA, type Efecto } from './EfectoCarta'
import { pedirInclinacion } from './EfectosExtra'
import logo from './logo.webp'

type Item = { item: string; tipo: 'efecto' | 'color'; nombre: string; rareza: string; precio: number | null; temporada: string | null; orden: number }
type Sobre = { sobre: string; nombre: string; precio: number; temporada: string | null }
type Diaria = { item: string; nombre: string; rareza: string; precio: number; cambia_en: string }
type Premio = { item: string; nombre: string; rareza: string; repetido: boolean; devuelto: number; saldo: number }

const RAREZAS: [string, string][] = [['comun', 'Común'], ['rara', 'Rara'], ['epica', 'Épica'], ['legendaria', 'Legendaria'], ['gummi', 'Gummi']]
const PROB: Record<string, string> = { comun: '55 %', rara: '28 %', epica: '12 %', legendaria: '4 %', gummi: '1 %' }
const TEMPORADA: Record<string, string> = { navidad: '1 dic – 6 ene', halloween: '15 oct – 5 nov' }
const nombreRareza = (r: string) => RAREZAS.find(([k]) => k === r)?.[1] || r
const AZUL = COLORES_AURA[0]
const efectoDe = (item: string) => item.replace(/^efecto:/, '') as Efecto
const mon = (n: number) => n.toLocaleString('es-ES')

export default function Tienda({ yo, saldo, onSaldo }: { yo: any; saldo: number | null; onSaldo: (n?: number) => void }) {
  const [cat, setCat] = useState<Item[]>([])
  const [tengo, setTengo] = useState<Set<string>>(new Set())
  const [puesto, setPuesto] = useState<{ efecto: Efecto | null; color: string }>({ efecto: null, color: AZUL })
  const [sobres, setSobres] = useState<Sobre[]>([])
  const [diaria, setDiaria] = useState<Diaria[]>([])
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
    const [c, i, p, s, dd] = await Promise.all([
      supabase.from('tienda_catalogo').select('*').eq('activo', true).order('orden'),
      supabase.from('inventario').select('item').eq('jugador_id', yo.id),
      supabase.from('efecto_puesto').select('efecto,color').eq('jugador_id', yo.id).maybeSingle(),
      supabase.rpc('tienda_sobres_disponibles'),
      supabase.rpc('tienda_diaria'),
    ])
    if (c.error) { setFalta(true); return }
    setCat((c.data as Item[]) || [])
    setTengo(new Set((i.data || []).map((x: any) => x.item)))
    if (p.data) setPuesto({ efecto: (p.data as any).efecto || null, color: (p.data as any).color || AZUL })
    setSobres((s.data as Sobre[]) || [])
    setDiaria((dd.data as Diaria[]) || [])
  }
  useEffect(() => { cargar() }, [yo.id])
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
    if (saldo != null && saldo < x.precio) return aviso('No tienes monedas suficientes', 'error')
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

  const abrir = async (s: Sobre) => {
    if (prueba) return abrirPrueba(s)
    if (saldo != null && saldo < s.precio) return aviso('No tienes monedas suficientes', 'error')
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

  if (falta) return <div className="card mut">Falta ejecutar el script 45 en Supabase.</div>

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
            <span>🧪 <b>Modo prueba (admin)</b>: sobres gratis e infinitos. No gasta monedas ni guarda nada.</span>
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
        <div className="mut fs12 tienda-nota">Si te sale uno que ya tienes, te devuelve monedas: 150 · 300 · 600 · 1.500 · 3.000 según rareza.</div>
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
        onPoner={() => { const e = efectoDe(premio.item); setPremio(null); if (prueba) mirar(e); else poner(e) }}
        onCerrar={() => setPremio(null)} />}
    </div>
  )
}

// Sobre de verdad: lámina metalizada con los bordes sellados en zigzag, línea de corte, logo y brillo que pasa
const ZIGZAG = (() => {
  const n = 18, pts: string[] = []
  for (let i = 0; i <= n; i++) pts.push(`${(i * 100) / n}% ${i % 2 ? 2.2 : 0}%`)
  for (let i = n; i >= 0; i--) pts.push(`${(i * 100) / n}% ${i % 2 ? 97.8 : 100}%`)
  return `polygon(${pts.join(',')})`
})()
export function Pack({ temporada }: { temporada?: string | null }) {
  return (
    <span className={'pack' + (temporada ? ' t-' + temporada : '')} style={{ clipPath: ZIGZAG }}>
      <i className="pack-foil" />
      <i className="pack-cresta arriba" /><i className="pack-cresta abajo" />
      <i className="pack-corte" />
      <img src={logo} alt="" />
      <b className="pack-titulo">EFECTOS</b>
      <i className="pack-sub">{temporada === 'navidad' ? '🎄 Edición Navidad' : temporada === 'halloween' ? '🎃 Edición Halloween' : 'Sobre Gummi'}</i>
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
      {fase !== 'carta' && <div className="sobre sobre-pack"><Pack temporada={temporada} /></div>}
      {fase === 'destello' && <div className="sobre-flash" />}
      {nivel === 3 && fase !== 'carta' && <div className="sobre-aura" />}
      {fase === 'carta' && (
        <div className="sobre-resultado" onClick={(e) => e.stopPropagation()}>
          <div className="sobre-titulo">{p.repetido ? 'Repetido' : p.rareza === 'gummi' ? '¡Efecto GUMMI!' : nivel === 3 ? '¡Efecto legendario!' : nivel === 2 ? '¡Efecto épico!' : '¡Nuevo efecto!'}</div>
          <div className="sobre-carta tienda-sobre-carta">
            <EfectoCarta efecto={efectoDe(p.item)} color={color}><Carta p={yo} nota={nota} skin={yo.carta} /></EfectoCarta>
          </div>
          <div className="sobre-nombre">{p.nombre}</div>
          <div className="mut fs12">{prueba ? '🧪 Prueba · ' : ''}{nombreRareza(p.rareza)}{p.repetido ? ` · Ya lo tenías: te devolvemos 🪙 ${mon(p.devuelto)}` : ''}</div>
          <div className="row mt14" style={{ gap: 8, justifyContent: 'center' }}>
            {!p.repetido && <button onClick={() => { vibra(); onPoner() }}>{prueba ? 'Verlo en mi carta' : 'Ponérmelo'}</button>}
            <button className="sec" onClick={onCerrar}>Cerrar</button>
          </div>
        </div>
      )}
      {[...Array(chispas)].map((_, i) => <i key={i} className="sobre-chispa" style={{ ['--i' as any]: i, ['--n' as any]: chispas }} />)}
    </div>,
    document.body,
  )
}
