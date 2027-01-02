// Quién está en racha (Inicio) y las rachas de un jugador (ficha)
import { useEffect, useState } from 'react'
import Avatar from './Avatar'
import { rachas as cargarRachas } from './datos'
import { RACHAS, defRacha, listaRachas, type Racha, type RachaJugador } from './rachas'
import { BETA } from './version'

export function useRachas() {
  const [r, setR] = useState<Record<string, RachaJugador> | null>(null)
  useEffect(() => { let vivo = true; cargarRachas().then((x) => { if (vivo) setR(x.data) }, () => {}); return () => { vivo = false } }, [])
  return r
}

// Distintivo que va en la esquina de la carta
export const Distintivo = ({ r }: { r?: Racha | null }) =>
  r ? <span className={'carta-racha r-' + r.tipo} title={defRacha(r.tipo).frase(r.n)}>{defRacha(r.tipo).emoji}<b>{r.n}</b></span> : null

export default function EnRacha({ perfiles, yo }: { perfiles: any[]; yo: any }) {
  const r = useRachas()
  const [todas, setTodas] = useState(false)
  if (!r) return null
  const perfil = (id: string) => perfiles.find((j) => j.id === id)
  const lista = listaRachas(r, (id) => { const j = perfil(id); return !!j && !j.es_externo && !j.es_entrenador })
  if (!lista.length) return BETA ? <><h2>En racha</h2><p className="mut">Ahora mismo nadie está en racha (3 victorias o 3 partidos marcando; 5 sin perder o viniendo).</p></> : null
  const ver = todas ? lista : lista.slice(0, 5)
  return (
    <>
      <h2>En racha</h2>
      <div className="card en-racha">
        {ver.map(({ id, rachas }) => (
          <div key={id} className={'racha-fila' + (id === yo.id ? ' yo' : '')}>
            <Avatar p={perfil(id)} size={34} />
            <span className="f1 min0">
              <b>{perfil(id).apodo || perfil(id).nombre}</b>
              <small>{defRacha(rachas[0].tipo).frase(rachas[0].n)}{rachas.length > 1 && '\u2002'}{rachas.slice(1).map((x) => <span key={x.tipo} title={defRacha(x.tipo).frase(x.n)}>{defRacha(x.tipo).emoji} {x.n}</span>)}</small>
            </span>
            <span className={'racha-num r-' + rachas[0].tipo}>{defRacha(rachas[0].tipo).emoji}<b>{rachas[0].n}</b></span>
          </div>
        ))}
        {lista.length > 5 && <button className="sec mini w100" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver los ${lista.length}`}</button>}
      </div>
    </>
  )
}

export function RachasFicha({ id }: { id: string }) {
  const r = useRachas()?.[id]
  if (!r) return null
  return (
    <div className="card">
      <b>Rachas</b>
      <div className="rachas-ficha">
        {RACHAS.map((d) => (
          <div key={d.tipo} className={r.activo && r.ahora[d.tipo] >= d.desde ? 'on r-' + d.tipo : ''}>
            <span>{d.emoji} {d.titulo}</span>
            <b>{r.ahora[d.tipo]}</b>
            <small>Récord: {r.mejor[d.tipo]}</small>
          </div>
        ))}
      </div>
    </div>
  )
}
