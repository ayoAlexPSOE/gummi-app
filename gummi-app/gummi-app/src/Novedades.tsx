// Novedades de la 2.0: sale una vez a cada uno (en cada móvil) al abrir la app. Se puede volver a ver desde el perfil.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Carta from './Carta'
import EfectoCarta from './EfectoCarta'
import { Pack } from './Tienda'

const CLAVE = 'gummi-novedades-'
const EDICION = '2.0'
export const novedadesVistas = (id: string) => { try { return localStorage.getItem(CLAVE + id) === EDICION } catch { return true } }
const marcarVistas = (id: string) => { try { localStorage.setItem(CLAVE + id, EDICION) } catch { /* sin almacenamiento */ } }

export default function Novedades({ yo, nota, onCerrar }: { yo: any; nota: number | null; onCerrar: () => void }) {
  const [i, setI] = useState(0)
  const pista = useRef<HTMLDivElement>(null)
  const cerrar = () => { marcarVistas(yo.id); onCerrar() }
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
    { t: 'Llega Gummi 2.0', d: 'Ahora lo que haces en el campo te da Gummis, y con ellos juegas y personalizas tu carta.',
      v: <div className="nv-carta"><EfectoCarta efecto="holo"><Carta p={yo} nota={nota} skin={yo.carta} /></EfectoCarta></div> },
    { t: 'Empiezas con 2.000 Gummis', d: 'Tu saldo está siempre arriba; tócalo para ver todo lo que suma. No es dinero real, solo vale aquí.',
      v: <><div className="nv-saldo">🪙 2.000</div>{filas([['⚽', 'Jugar', '+150, y +50 si ganas'], ['🥅', 'Goles y asistencias', '+20 y +10 cada uno'], ['⭐', 'Ser MVP', '+250']])}</> },
    { t: 'Tres juegos', d: 'Están todos en Juegos, en el menú de abajo.',
      v: filas([['🎲', 'Apostar', 'A los partidos de la peña: quién gana, quién marca, quién es MVP'], ['📝', 'Quiniela', '14 partidos y el Granada de pleno al 15. Si la clavas, 25.000'], ['🧩', 'Leyenda', 'Un futbolista por adivinar cada día']]) },
    { t: 'Efectos para tu carta', d: 'Se mueven alrededor de tu carta y los ve toda la peña. Los hay desde comunes hasta Gummi, los más difíciles.',
      v: <div className="nv-efectos">{([['arcoiris', 'Arcoíris'], ['rey', 'Rey'], ['galaxia', 'Galaxia'], ['hielo', 'Hielo']] as const).map(([e, n]) => (
        <div key={e}><EfectoCarta efecto={e}><Carta p={yo} nota={nota} skin={yo.carta} /></EfectoCarta><b>{n}</b></div>
      ))}</div> },
    { t: 'La tienda', d: 'Cada día hay tres efectos a la venta, que cambian a medianoche. Los demás, y las cartas exclusivas, salen en sobres.',
      v: <div className="nv-sobres"><div><Pack /></div><div><Pack cartas /></div></div> },
    { t: 'Y en los partidos', d: 'Más formas de hacer los equipos y más premios por jugar.',
      v: filas([['🧢', 'Capitanes', 'Dos capitanes eligen por turnos, cada uno en su móvil'], ['👕', 'Equipos en Inicio', 'En cuanto se hacen, los ves nada más entrar'], ['🃏', 'Cartas nuevas', 'Por jugar mucho y por salir en el once ideal'], ['🔔', 'Avisos', 'Te enteras cuando ganas Gummis']]) },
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
