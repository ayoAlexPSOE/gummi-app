// Animación de "abrir sobre" al conseguir una carta nueva (estilo FIFA).
// Fases: el sobre tiembla y brilla → destello → la carta aparece girando con rayos de luz detrás.
// Se puede tocar en cualquier momento para saltar al final.
import { useEffect, useState } from 'react'
import Carta from './Carta'
import { carta as defCarta } from './cartas'
import { useAtras, vibra } from './movil'
import logo from './logo.webp'

export default function SobreCarta({ yo, nota, id, onPoner, onCerrar }: { yo: any; nota: number | null; id: string; onPoner: () => void; onCerrar: () => void }) {
  const [fase, setFase] = useState<'sobre' | 'destello' | 'carta'>('sobre')
  const def = defCarta(id)
  useAtras(true, onCerrar)

  useEffect(() => {
    vibra(20)
    const t1 = setTimeout(() => { setFase('destello'); vibra(40) }, 1700)
    const t2 = setTimeout(() => setFase('carta'), 2000)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [id])

  const saltar = () => { if (fase !== 'carta') setFase('carta') }

  return (
    <div className={'sobre-capa fase-' + fase} onClick={saltar} role="dialog" aria-label={`Nueva carta: ${def?.nombre || id}`}>
      <div className="sobre-rayos" />
      {fase !== 'carta' && (
        <div className="sobre">
          <div className="sobre-brillo" />
          <img src={logo} alt="" />
        </div>
      )}
      {fase === 'destello' && <div className="sobre-flash" />}
      {fase === 'carta' && (
        <div className="sobre-resultado" onClick={(e) => e.stopPropagation()}>
          <div className="sobre-titulo">¡Nueva carta!</div>
          <div className="sobre-carta">
            <Carta p={yo} nota={nota} skin={id} />
          </div>
          <div className="sobre-nombre">{def?.emoji ? def.emoji + ' ' : ''}{def?.nombre}</div>
          {def?.como && <div className="mut fs12">{def.como}</div>}
          <div className="row mt14" style={{ gap: 8, justifyContent: 'center' }}>
            <button onClick={() => { vibra(); onPoner() }}>Ponérmela</button>
            <button className="sec" onClick={onCerrar}>Cerrar</button>
          </div>
        </div>
      )}
      {[...Array(14)].map((_, i) => <i key={i} className="sobre-chispa" style={{ ['--i' as any]: i }} />)}
    </div>
  )
}
