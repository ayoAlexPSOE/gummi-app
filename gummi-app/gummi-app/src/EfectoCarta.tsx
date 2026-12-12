// Efectos animados alrededor de una carta: fuego, aura y rayos.
// Envuelve a <Carta> sin tocarla. Las texturas están en public/efectos/.
// Ningún efecto aplica filtros a la carta (así sus bordes no se ven mal recortados):
// todo son capas por detrás o por delante.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'

export type Efecto = 'fuego' | 'aura' | 'rayos'
export const EFECTOS: { id: Efecto; nombre: string }[] = [
  { id: 'fuego', nombre: '🔥 Fuego' },
  { id: 'aura', nombre: '🌈 Aura' },
  { id: 'rayos', nombre: '⚡ Rayos' },
]
export const COLORES_AURA = ['#3d8bff', '#b45cff', '#3ddcff', '#ff4fd8', '#ffc83d', '#4fd18b', '#ff4d4d']

const url = (f: string) => `${import.meta.env.BASE_URL}efectos/${f}.webp`

// Se descargan y decodifican las imágenes antes de arrancar la animación:
// si no, la primera pasada se "disparaba" sin imagen y no se veía.
const cache: Record<string, Promise<void>> = {}
function precargar(fs: string[]) {
  const k = fs.join(',')
  if (!cache[k]) cache[k] = Promise.all(fs.map((f) => {
    const im = new Image(); im.src = url(f)
    return im.decode().catch(() => {})
  })).then(() => {})
  return cache[k]
}
function usePrecarga(fs: string[]) {
  const [listo, setListo] = useState(false)
  useEffect(() => { let vivo = true; precargar(fs).then(() => vivo && setListo(true)); return () => { vivo = false } }, [fs.join(',')])
  return listo
}
const capa = (f: string): CSSProperties => ({ WebkitMaskImage: `url(${url(f)})`, maskImage: `url(${url(f)})` })

/* ---------- Rayos ---------- */
// 7 descargas que se encienden por turnos, en orden salteado. PASO = segundos entre una y otra.
const RAYOS = [1, 5, 3, 6, 2, 7, 4]
const PASO = 0.8
const FICH_RAYOS = RAYOS.map((n) => 'rayo' + n)
function Rayos() {
  if (!usePrecarga(FICH_RAYOS)) return null
  // destello y rayos se montan en el mismo instante y comparten ritmo → siempre a la vez
  return <>
    <span className="efc-destello" style={{ animationDuration: `${PASO}s`, animationDelay: '0.15s' }} />
    {RAYOS.map((n, i) => (
      <img key={n} className="efc-rayo" src={url('rayo' + n)} alt="" aria-hidden="true" decoding="sync"
        style={{ animationDelay: `${i * PASO + 0.15}s`, animationDuration: `${RAYOS.length * PASO}s` }} />
    ))}
  </>
}

/* ---------- Fuego ---------- */
// Versiones para probar (en la zona de prueba se elige cuál):
//  marco:      fuego constante que abraza la carta: por detrás asoma alrededor y por delante lame el borde
//  llamaradas: como los rayos, ráfagas de fuego que saltan por turnos en distintos sitios de la carta
//  hoguera: la carta sobre una franja de fuego (imagen de Alex) que tiembla; por delante solo asoma abajo
//  brasas:  sin llamas; el borde caliente que late y chispas que suben
export const VARIANTES_FUEGO = [['marco', 'Marco'], ['llamaradas', 'Llamaradas'], ['hoguera', 'Hoguera'], ['brasas', 'Brasas']] as const
export type VarianteFuego = typeof VARIANTES_FUEGO[number][0]
const BRASAS: Record<VarianteFuego, number[][]> = {
  // [x%, retraso s, duración s, tamaño px]
  marco: [[14, 0, 2.6, 3], [36, 1.2, 3, 2], [58, .6, 2.8, 3], [82, 1.8, 3.2, 2]],
  llamaradas: [[20, 0, 2.6, 3], [50, 1.2, 3, 2], [78, .6, 2.8, 3]],
  hoguera: [[12, 0, 2.6, 3], [31, 1.1, 3, 2], [52, .5, 2.8, 3], [70, 1.7, 3.2, 2], [88, .9, 2.7, 3]],
  brasas: [[8, 0, 2.8, 3], [18, 1.3, 3.4, 2], [27, .6, 2.6, 4], [39, 2.1, 3.1, 2], [48, .2, 2.9, 3], [57, 1.7, 3.6, 2],
    [66, .9, 2.7, 4], [75, 2.4, 3.2, 2], [86, .4, 3, 3], [94, 1.5, 2.6, 2], [33, 2.8, 3.3, 3], [71, 3.1, 2.8, 3]],
}
function Hoguera({ delante }: { delante?: boolean }) {
  return (
    <span className={'efc-hog' + (delante ? ' delante' : '')}>
      <img className="a" src={url('hoguera')} alt="" aria-hidden="true" />
      <img className="b" src={url('hoguera')} alt="" aria-hidden="true" />
    </span>
  )
}
// 6 ráfagas (public/efectos/fuegoN.webp), en orden salteado; PASO_F = segundos entre una y otra
const FUEGOS = [1, 4, 2, 5, 3, 6]
const PASO_F = 0.8
// marco: 3 versiones del mismo fuego (detrás y delante) que se funden entre sí sin parar → las llamas cambian de forma
const MARCOS = [1, 2, 3]
const FICH_FUEGO = ['hoguera', ...FUEGOS.map((n) => 'fuego' + n), ...MARCOS.flatMap((n) => [`marco${n}_atras`, `marco${n}_delante`])]
function Fuego({ variante }: { variante: VarianteFuego }) {
  if (!usePrecarga(FICH_FUEGO)) return null
  return <>
    {variante === 'marco' && MARCOS.map((n, i) => (
      <span key={n} style={{ ['--r' as any]: `-${i * 0.6}s` }}>
        <img className="efc-marco" src={url(`marco${n}_atras`)} alt="" aria-hidden="true" />
        <img className="efc-marco delante" src={url(`marco${n}_delante`)} alt="" aria-hidden="true" />
      </span>
    ))}
    {variante === 'marco' ? null : variante === 'llamaradas' ? (
      <>
        {/* el brillo y las ráfagas se montan a la vez y comparten ritmo */}
        <span className="efc-destello efc-destello-fuego" style={{ animationDuration: `${PASO_F}s`, animationDelay: '0.15s' }} />
        {FUEGOS.map((n, i) => (
          <img key={n} className="efc-llamarada" src={url('fuego' + n)} alt="" aria-hidden="true" decoding="sync"
            style={{ animationDelay: `${i * PASO_F + 0.15}s`, animationDuration: `${FUEGOS.length * PASO_F}s` }} />
        ))}
      </>
    ) : <span className={'efc-calor efc-calor-' + variante} />}
    {variante === 'hoguera' && <><Hoguera /><Hoguera delante /></>}
    {BRASAS[variante].map(([x, r, d, t], i) => <span key={variante + 'b' + i} className="efc-brasa" style={{ left: x + '%', width: t, height: t, animationDelay: `-${r}s`, animationDuration: d + 's' }} />)}
  </>
}

/* ---------- Aura ---------- */
// Energía que sube alrededor de la carta (estilo "aura de poder"): humo + hebras brillantes + chispas,
// en capas que suben a distinta velocidad. Las texturas son blancas y se tiñen con --aura.
const FICH_AURA = ['aura_humo', 'aura_nucleo', 'aura_chispas']
function Aura() {
  if (!usePrecarga(FICH_AURA)) return null
  return <>
    <span className="efc-au-brillo" />
    <span className="efc-au-caja">
      <span className="efc-au-capa humo" style={capa('aura_humo')} />
      <span className="efc-au-capa humo2" style={capa('aura_humo')} />
      <span className="efc-au-capa nucleo" style={capa('aura_nucleo')} />
    </span>
    <span className="efc-au-caja delante">
      <span className="efc-au-capa chispas" style={capa('aura_chispas')} />
    </span>
  </>
}

export default function EfectoCarta({ efecto, color, fuego = 'marco', children }: { efecto?: Efecto | null; color?: string; fuego?: VarianteFuego; children: ReactNode }) {
  // El envoltorio deja hueco alrededor de la carta (la carta se ve algo más pequeña) para que
  // ningún efecto se salga ni se corte. Con efecto nulo se mantiene el mismo tamaño.
  return (
    <div className={'efc' + (efecto ? ' efc-' + efecto : '')} style={{ ['--aura' as any]: color || COLORES_AURA[0] }}>
      <div className="efc-in">
        {children}
        {efecto === 'fuego' && <Fuego variante={fuego} />}
        {efecto === 'aura' && <Aura />}
        {efecto === 'rayos' && <Rayos />}
      </div>
    </div>
  )
}
