// Reglas de la ruleta europea. Las mismas que ruleta_girar() del script 68: si cambias algo aquí, cámbialo allí.
export const RUEDA = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
export const ROJOS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]
export const color = (n: number) => (n === 0 ? 'verde' : ROJOS.includes(n) ? 'rojo' : 'negro')
export const MAX_TIRADA = 200
export const TIRADAS_DIA = 10
export type Mesa = Record<string, number> // apuesta -> Gummis

const hasta = (a: number, b: number, paso = 1) => { const l = []; for (let i = a; i <= b; i += paso) l.push(i); return l }
const FIJAS: Record<string, [string, number[]]> = {
  rojo: ['Rojo', ROJOS], negro: ['Negro', hasta(1, 36).filter((n) => !ROJOS.includes(n))],
  par: ['Par', hasta(2, 36, 2)], impar: ['Impar', hasta(1, 35, 2)], falta: ['1 a 18', hasta(1, 18)], pasa: ['19 a 36', hasta(19, 36)],
  d1: ['1.ª docena', hasta(1, 12)], d2: ['2.ª docena', hasta(13, 24)], d3: ['3.ª docena', hasta(25, 36)],
  l1: ['1.ª columna', hasta(1, 34, 3)], l2: ['2.ª columna', hasta(2, 35, 3)], l3: ['3.ª columna', hasta(3, 36, 3)],
}
export function numeros(k: string): number[] {
  if (FIJAS[k]) return FIJAS[k][1]
  if (k[0] === 'c') return k.slice(1).split('-').map(Number)
  const a = Number(k.slice(1))
  return k[0] === 'p' ? [a] : k[0] === 'k' ? [a, a + 1, a + 2] : k[0] === 'q' ? [a, a + 1, a + 3, a + 4] : hasta(a, a + 5)
}
export const maximo = (k: string) => Math.min(MAX_TIRADA, 50 * numeros(k).length)
export const paga = (k: string) => 36 / numeros(k).length - 1
export function nombreApuesta(k: string) {
  if (FIJAS[k]) return FIJAS[k][0]
  const n = numeros(k)
  return { p: `Pleno al ${n[0]}`, c: `Caballo ${n.join('-')}`, k: `Calle ${n.join('-')}`, q: `Cuadro ${n.join('-')}`, s: `Seisena ${n[0]} a ${n[5]}` }[k[0]] || k
}
export const total = (m: Mesa) => Object.values(m).reduce((a, b) => a + b, 0)
export const premioDe = (m: Mesa, n: number) => Object.entries(m).reduce((s, [k, v]) => s + (numeros(k).includes(n) ? (v * 36) / numeros(k).length : 0), 0)
export const ganadoras = (m: Mesa, n: number) => Object.keys(m).filter((k) => numeros(k).includes(n))

// Qué apuesta es según dónde se toque dentro de la casilla n: en el centro, el número; en una raya, el caballo;
// en un cruce, el cuadro; en el borde de fuera, la calle o la seisena. a: hacia n+1, b: hacia n+3 (-1, 0 o 1)
export function apuestaEn(n: number, a: number, b: number): string {
  if (n === 0) return 'p0'
  const col = (n - 1) % 3, otra = col + a, fuera = a !== 0 && (otra < 0 || otra > 2)
  const m = n + 3 * b
  if (b !== 0 && (m < 1 || m > 36)) return b < 0 && a === 0 ? `c0-${n}` : apuestaEn(n, a, 0)
  const ini = n - col
  if (fuera) return b === 0 ? `k${ini}` : `s${Math.min(ini, ini + 3 * b)}`
  if (a === 0) return b === 0 ? `p${n}` : `c${Math.min(n, m)}-${Math.max(n, m)}`
  if (b === 0) return `c${Math.min(n, n + a)}-${Math.max(n, n + a)}`
  return `q${Math.min(n, n + a, m, m + a)}`
}
// Dónde se dibuja la ficha: casilla y desplazamiento dentro de ella
export function sitio(k: string): [number, number, number] {
  const n = numeros(k)
  if (k[0] === 'p') return [n[0], 0, 0]
  if (k[0] === 'c') return n[0] === 0 ? [n[1], 0, -1] : n[1] === n[0] + 1 ? [n[0], 1, 0] : [n[0], 0, 1]
  if (k[0] === 'k') return [n[0], -1, 0]
  if (k[0] === 'q') return [n[0], 1, 1]
  return [n[0], -1, 1]
}
