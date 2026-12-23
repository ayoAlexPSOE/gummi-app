// Zona de prueba de efectos de carta: solo la ve el admin, plegada al final de la Tienda.
import { useEffect, useState } from 'react'
import Carta from './Carta'
import { medias } from './datos'
import { pedirInclinacion } from './EfectosExtra'
import EfectoCarta, { EFECTOS, COLORES_AURA, VARIANTES_FUEGO, type Efecto, type VarianteFuego } from './EfectoCarta'

export default function PruebaEfectos({ yo }: { yo: any }) {
  const [abierta, setAbierta] = useState(false)
  const [efecto, setEfecto] = useState<Efecto | null>('fuego')
  const [colorAura, setColorAura] = useState(COLORES_AURA[0])
  const [varFuego, setVarFuego] = useState<VarianteFuego>('llamaradas')
  const [verPlantilla, setVerPlantilla] = useState(false)
  const [miMedia, setMiMedia] = useState<number | null>(null)
  useEffect(() => { medias().then((m: any) => setMiMedia((m?.data || m || {})[yo.id] ?? null)).catch(() => {}) }, [yo.id])

  return (
    <>
      <button className="sec mini" style={{ width: '100%', marginTop: 16 }} onClick={() => setAbierta(!abierta)}>🧪 {abierta ? 'Ocultar' : 'Ver'} la prueba de efectos (solo admin)</button>
      {abierta && (
          <div className="card efc-prueba">
            <div className="efc-prueba-carta">
              <EfectoCarta efecto={efecto} color={colorAura} fuego={varFuego}><Carta p={yo} nota={miMedia} skin={yo.carta} /></EfectoCarta>
            </div>
            <button className="sec mini" onClick={() => setVerPlantilla(!verPlantilla)}>{verPlantilla ? 'Ocultar plantilla' : '👀 Ver cómo queda en la plantilla'}</button>
            {verPlantilla && (
              <div className="efc-mini-grid">
                {['trofeo', 'oro', 'rayo', 'mvp', 'cristal', 'bronce'].map((sk, i) => (
                  <EfectoCarta key={sk} efecto={i % 2 === 0 ? efecto : null} color={colorAura} fuego={varFuego}><Carta p={yo} nota={miMedia} skin={sk} /></EfectoCarta>
                ))}
              </div>
            )}
            <div className="efc-prueba-botones">
              <button className={'sec' + (!efecto ? ' on2' : '')} onClick={() => setEfecto(null)}>Sin</button>
              {EFECTOS.map((e) => <button key={e.id} className={'sec' + (efecto === e.id ? ' on2' : '')} onClick={() => setEfecto(e.id)}>{e.nombre}</button>)}
            </div>
            {efecto === 'holo' && (
              <button className="sec mini" onClick={() => pedirInclinacion()}>📱 Que se mueva al inclinar el móvil</button>
            )}
            {efecto === 'aura' && (
              <div className="efc-prueba-colores">
                {COLORES_AURA.map((c) => <button key={c} aria-label={'Color ' + c} className={c === colorAura ? 'on' : ''} style={{ background: c }} onClick={() => setColorAura(c)} />)}
              </div>
            )}
            <div className="mut" style={{ fontSize: 12, textAlign: 'center' }}>Solo lo ves tú. Así se vería tu carta con cada efecto.</div>
          </div>
      )}
    </>
  )
}
