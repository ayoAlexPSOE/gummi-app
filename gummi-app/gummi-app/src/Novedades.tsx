// Novedades de la 2.0: sale una vez a cada uno (en cada móvil) al abrir la app. Se puede volver a ver desde el perfil.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Carta from './Carta'
import EfectoCarta from './EfectoCarta'
import { Pack } from './Tienda'
import { useAtras } from './movil'
import SelectorEstilo from './SelectorEstilo'
import ArbolNavidad from './ArbolNavidad'

const CLAVE = 'gummi-novedades-'
const EDICION = '2.0'
export const novedadesVistas = (id: string) => { try { return localStorage.getItem(CLAVE + id) === EDICION } catch { return true } }
const marcarVistas = (id: string) => { try { localStorage.setItem(CLAVE + id, EDICION) } catch { /* sin almacenamiento */ } }

// mismas fechas que la tienda (script 45): así el sobre se ve igual que allí
const esNavidad = () => { const h = new Date(); return h.getMonth() === 11 || (h.getMonth() === 0 && h.getDate() <= 6) }

export default function Novedades({ yo, nota, onCerrar }: { yo: any; nota: number | null; onCerrar: () => void }) {
  const [i, setI] = useState(0)
  const pista = useRef<HTMLDivElement>(null)
  const cerrar = () => { marcarVistas(yo.id); onCerrar() }
  useAtras(true, cerrar)
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); if (e.key === 'ArrowRight') ir(1); if (e.key === 'ArrowLeft') ir(-1) }
    window.addEventListener('keydown', tecla)
    return () => { document.body.style.overflow = antes; window.removeEventListener('keydown', tecla) }
  }, [])
  const ir = (d: number) => { const p = pista.current; if (p) p.scrollTo({ left: (Math.round(p.scrollLeft / p.clientWidth) + d) * p.clientWidth, behavior: 'smooth' }) }

  const filas = (xs: [string, string, string][]) => (
    <div className="nv-filas">{xs.map(([ic, t, d]) => <div key={t}><span>{ic}</span><div><b>{t}</b><small>{d}</small></div></div>)}</div>
  )
  const hojas: { t: string; d: string; v: ReactNode }[] = [
    // la felicitación solo sale en Navidad (hasta Reyes); después las Novedades empiezan en la hoja siguiente
    ...(esNavidad() ? [{ t: `¡Feliz Navidad, ${yo.apodo || yo.nombre}!`, d: 'Salud, goles y ninguna lesión para toda la peña. Y como regalo, app nueva: desliza y mira lo que trae.', v: <ArbolNavidad /> }] : []),
    { t: 'Llega Gummi 2.0', d: 'Ahora lo que haces en el campo te da Gummis, y con ellos juegas y personalizas tu carta.',
      v: <div className="nv-carta"><EfectoCarta efecto="holo"><Carta p={yo} nota={nota} skin={yo.carta} /></EfectoCarta></div> },
    { t: 'Empiezas con 2.000 Gummis', d: 'Tu saldo está siempre arriba; tócalo para ver todo lo que suma. Te avisamos cada vez que ganes.',
      v: <><div className="nv-saldo">🪙 2.000</div>{filas([['⚽', 'Jugar', '+150, y +50 si ganas'], ['🥅', 'Goles y asistencias', '+20 y +10 cada uno'], ['⭐', 'Ser MVP', '+250']])}</> },
    { t: 'Tres juegos', d: 'Están todos en Juegos, en el menú de abajo.',
      v: filas([['🎲', 'Apostar', 'A los partidos de la peña: quién gana, quién marca, quién es MVP'], ['📝', 'Quiniela', '14 partidos y el Granada de pleno al 15. Si la clavas entera, 25.000 Gummis'], ['🧩', 'Leyenda', 'Adivina el futbolista del día y gana hasta 50 Gummis: cuantos menos intentos, más']]) },
    { t: 'Efectos para tu carta', d: 'Se mueven alrededor de tu carta y los ve toda la peña. Los hay desde comunes hasta Gummi, los más difíciles.',
      v: <div className="nv-efectos">{([['arcoiris', 'Arcoíris'], ['rey', 'Rey'], ['galaxia', 'Galaxia'], ['hielo', 'Hielo']] as const).map(([e, n]) => (
        <div key={e}><EfectoCarta efecto={e}><Carta p={yo} nota={nota} skin={yo.carta} /></EfectoCarta><b>{n}</b></div>
      ))}</div> },
    { t: 'La tienda', d: 'Cada día hay tres efectos a la venta, que cambian a medianoche. Los demás, y las cartas exclusivas, salen en sobres.',
      v: <div className="nv-sobres"><div><Pack temporada={esNavidad() ? 'navidad' : null} /></div><div><Pack cartas /></div></div> },
    { t: 'El draft de capitanes', d: 'Una forma nueva de hacer los equipos. Es secreto: solo lo ven los capitanes, y al acabar os llega el aviso con vuestro equipo.',
      v: <>
        <div className="nv-draft" aria-hidden="true">
          <div className="nv-turno">👑 Te toca elegir</div>
          <div className="nv-cols">
            <div><b>⚪ Blancos</b><span className="cap">👑 Tú</span><span>Primer fichaje</span><span className="hueco">?</span></div>
            <div><b>🔴 Rojos</b><span className="cap">👑 Rival</span><span>Primer fichaje</span><span>Segundo fichaje</span></div>
          </div>
        </div>
        <ol className="nv-pasos">
          <li><b>Hay dos capitanes</b>, al azar o elegidos por el admin.</li>
          <li><b>Eligen por turnos, cada uno en su móvil.</b> Llega un aviso cuando te toca.</li>
          <li><b>En cada ronda elige uno de cada equipo</b>, y empieza el que va por detrás en media.</li>
          <li><b>Si faltan 24 horas y no han acabado</b>, la app completa los equipos.</li>
        </ol>
      </> },
    { t: 'Cartas nuevas', d: 'Unas se ganan jugando y otras solo salen en el sobre de cartas.',
      v: <>
        <div className="nv-abanico">{['fiel', 'onceideal35', 'uclestrella'].map((c) => <div key={c}><Carta p={yo} nota={nota} skin={c} /></div>)}</div>
        {filas([['🎯', 'Desafíos nuevos', 'Juega 25 partidos, o sal 10, 20 y 35 veces en el once ideal. Al cumplirlos, la carta es tuya'], ['🎁', 'Exclusivas de sobre', 'No hay desafío que valga: solo pueden tocarte en el sobre de cartas'], ['🃏', 'Póntelas cuando quieras', 'Todas están en tu perfil, con lo que te falta para cada una']])}
      </> },
    { t: 'Elige tu estilo', d: 'Toca uno y verás cómo cambia la app. Solo cambia en tu móvil, y puedes volver a elegir cuando quieras desde tu perfil.',
      v: <div className="nv-estilos"><SelectorEstilo /></div> },
  ]
  const ultima = i === hojas.length - 1
  return createPortal(
    <div className="nv" role="dialog" aria-modal="true" aria-label="Novedades de Gummi 2.0">
      <button className="nv-saltar" onClick={cerrar} style={{ visibility: ultima ? 'hidden' : 'visible' }}>Saltar</button>
      <div className="nv-pista" ref={pista} onScroll={(e) => { const p = e.currentTarget; setI(Math.round(p.scrollLeft / p.clientWidth)) }}>
        {hojas.map((h, k) => (
          <section key={h.t} aria-hidden={k !== i}>
            <div className="nv-visual">{h.v}</div>
            <h2>{h.t}</h2>
            <p>{h.d}</p>
          </section>
        ))}
      </div>
      <div className="nv-pie">
        <div className="nv-puntos" aria-label={`${i + 1} de ${hojas.length}`}>{hojas.map((h, k) => <i key={h.t} className={k === i ? 'on' : ''} />)}</div>
        <button onClick={() => (ultima ? cerrar() : ir(1))}>{ultima ? 'Empezar' : 'Siguiente'}</button>
      </div>
    </div>,
    document.body,
  )
}
