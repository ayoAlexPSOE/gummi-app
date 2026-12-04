// Animación de "abrir sobre" al conseguir una carta nueva (estilo FIFA).
// Fases: el sobre tiembla y brilla → destello → la carta aparece girando con rayos de luz detrás.
// Se puede tocar en cualquier momento para saltar al final.
import { useEffect, useState } from 'react'
import Carta from './Carta'
import { carta as defCarta } from './cartas'
import { useAtras, vibra } from './movil'
import { COLORES_CARTA, rareza } from './cartasColores'
import logo from './logo.webp'

export default function SobreCarta({ yo, nota, id, onPoner, onCerrar }: { yo: any; nota: number | null; id: string; onPoner: () => void; onCerrar: () => void }) {
  const [fase, setFase] = useState<'sobre' | 'destello' | 'carta'>('sobre')
  const def = defCarta(id)
  const nivel = rareza(id)
  const [c1, c2] = COLORES_CARTA[id] || ['#ffd86b', '#3a2808']
  // Cuanto más rara la carta, más dura el temblor y más chispas
  const espera = nivel === 3 ? 2600 : nivel === 2 ? 2000 : 1500
  const chispas = nivel === 3 ? 26 : nivel === 2 ? 16 : 10
  useAtras(true, onCerrar)

  useEffect(() => {
    vibra(20)
    const t0 = nivel === 3 ? setTimeout(() => vibra(60), 1400) : undefined
    const t1 = setTimeout(() => { setFase('destello'); vibra(nivel === 3 ? 80 : 40) }, espera)
    const t2 = setTimeout(() => setFase('carta'), espera + (nivel === 3 ? 500 : 300))
    return () => { clearTimeout(t0); clearTimeout(t1); clearTimeout(t2) }
  }, [id])

  const saltar = () => { if (fase !== 'carta') setFase('carta') }

  return (
    <div className={'sobre-capa fase-' + fase + ' nivel-' + nivel} style={{ ['--s1' as any]: c1, ['--s2' as any]: c2, ['--dur' as any]: espera / 1000 - 0.5 + 's' }} onClick={saltar} role="dialog" aria-label={`Nueva carta: ${def?.nombre || id}`}>
      <div className="sobre-rayos" />
      {fase !== 'carta' && (
        <div className="sobre">
          <div className="sobre-brillo" />
          <img src={logo} alt="" />
        </div>
      )}
      {fase === 'destello' && <div className="sobre-flash" />}
      {nivel === 3 && fase !== 'carta' && <div className="sobre-aura" />}
      {fase === 'carta' && (
        <div className="sobre-resultado" onClick={(e) => e.stopPropagation()}>
          <div className="sobre-titulo">{nivel === 3 ? '¡Carta legendaria!' : nivel === 2 ? '¡Carta especial!' : '¡Nueva carta!'}</div>
          <div className="sobre-carta">
            <Carta p={yo} nota={nota} skin={id} />
          </div>
          <div className="sobre-nombre">{def?.emoji ? def.emoji + ' ' : ''}{def?.nombre}</div>
          {def?.como && <div className="mut fs12">{def.como}</div>}
          <div className="row mt14" style={{ gap: 8, justifyContent: 'center' }}>
            <button onClick={() => { vibra(); onPoner() }}>Equipar</button>
            <button className="sec" onClick={onCerrar}>Cerrar</button>
          </div>
        </div>
      )}
      {[...Array(chispas)].map((_, i) => <i key={i} className="sobre-chispa" style={{ ['--i' as any]: i, ['--n' as any]: chispas }} />)}
    </div>
  )
}
