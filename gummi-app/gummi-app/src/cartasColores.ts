// Colores de cada carta para la animación del sobre (sacados de su imagen).
// [claro, oscuro]
export const COLORES_CARTA: Record<string, [string, string]> = {
  anonuevo: ['#f10102', '#4d0203'],
  asistente: ['#006bb6', '#002138'],
  bronce: ['#ff9748', '#623a1c'],
  carmesi: ['#e0b04a', '#5a0a0e'],
  cadenas: ['#6d8118', '#1f2507'],
  casaencantada: ['#ff611f', '#60260d'],
  champions: ['#000bc3', '#00033d'],
  coleccionista: ['#006993', '#011f2c'],
  colores: ['#ffc3b6', '#6a4e48'],
  conference: ['#028c40', '#012913'],
  cristal: ['#46d6a0', '#2a1e7a'],
  cuero: ['#b0704a', '#3a1d10'],
  doblete: ['#9d121f', '#2f060a'],
  elite: ['#f2d488', '#1c1606'],
  espiritu: ['#ff080f', '#620508'],
  europa: ['#b51b00', '#380800'],
  fiesta: ['#e8436a', '#3a1a5e'],
  futuro: ['#5b0099', '#1b002e'],
  galactica: ['#46328b', '#140e29'],
  goleador: ['#ff7a18', '#4a0d05'],
  halloween: ['#60860b', '#1c2704'],
  hattrick: ['#a50242', '#320215'],
  icono: ['#ffd36b', '#3a2808'],
  invicto: ['#10259d', '#060c2f'],
  invierno: ['#10a6ff', '#083957'],
  jugadormes: ['#005aff', '#00266e'],
  lunasangre: ['#84281f', '#260c09'],
  mvp: ['#3d1297', '#13062d'],
  navidad: ['#ba0000', '#3a0000'],
  neon: ['#4e8b3f', '#162812'],
  nextgen: ['#7f47ff', '#311b61'],
  oro: ['#ffce3f', '#614f19'],
  plata: ['#c3d2f6', '#3c414f'],
  poker: ['#e8b85c', '#5a0f14'],
  racha: ['#faff00', '#606200'],
  rayo: ['#ffc800', '#725900'],
  sangre: ['#ff3b47', '#3a0a0d'],
  tormenta: ['#005fa3', '#001d31'],
  toty: ['#ffd86b', '#0a1a5a'],
  trofeo: ['#0013ac', '#000535'],
  verano: ['#ffa10b', '#6a4407'],
  veterano: ['#d9b45a', '#1d2a12'],
}

// Rareza para la animación: 1 normal, 2 especial, 3 legendaria
const LEGENDARIAS = new Set(['icono', 'toty', 'trofeo', 'tormenta', 'champions', 'coleccionista', 'jugadormes', 'invicto', 'poker'])
const NORMALES = new Set(['bronce', 'cuero', 'fiesta', 'cristal', 'carmesi', 'plata', 'rayo', 'oro', 'sangre', 'cadenas', 'neon', 'halloween', 'invierno', 'verano', 'navidad', 'anonuevo'])
export const rareza = (id: string): 1 | 2 | 3 => (LEGENDARIAS.has(id) ? 3 : NORMALES.has(id) ? 1 : 2)

// Sobres tematizados para las cartas de temporada
export type Tema = 'navidad' | 'halloween' | 'invierno' | 'verano'
const TEMAS: Record<string, Tema> = {
  navidad: 'navidad', espiritu: 'navidad', anonuevo: 'navidad',
  halloween: 'halloween', lunasangre: 'halloween', casaencantada: 'halloween',
  invierno: 'invierno', verano: 'verano',
}
export const temaDe = (id: string): Tema | null => TEMAS[id] || null
// Lo que cae por la pantalla y lo que lleva el sobre en cada tema
export const DECO: Record<Tema, { caen: string[]; sello: string }> = {
  navidad: { caen: ['❄️', '❄️', '🎁', '⭐'], sello: '🎄' },
  halloween: { caen: ['🦇', '🦇', '🎃', '👻'], sello: '🎃' },
  invierno: { caen: ['❄️', '❄️', '❄️', '🧊'], sello: '❄️' },
  verano: { caen: ['☀️', '🌴', '🏖️', '🍹'], sello: '☀️' },
}
