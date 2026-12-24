// Árbol de Navidad de la peña, para las Novedades: balones y Gummis colgando, luces que parpadean y nieve.

// Ramas de abajo arriba: [y de la punta, y de la base, medio ancho]
const RAMAS: [number, number, number][] = [[150, 286, 112], [98, 218, 88], [50, 152, 62]]
const rama = ([y0, y1, w]: [number, number, number]) => {
  // borde de abajo con ondas, como ramas que caen
  const n = 5, paso = (2 * w) / n
  let d = `M150 ${y0} Q${150 + w * 0.42} ${y0 + (y1 - y0) * 0.62} ${150 + w} ${y1}`
  for (let k = 0; k < n; k++) d += ` q${-paso / 2} ${k === 2 ? 20 : 15} ${-paso} 0`
  return d + ` Q${150 - w * 0.42} ${y0 + (y1 - y0) * 0.62} 150 ${y0}Z`
}
// Guirnaldas: curva y luces repartidas por ella
const GUIRNALDAS: [number, number, number, number, number][] = [[121, 118, 183, 134, 24], [103, 178, 205, 196, 30], [76, 244, 232, 262, 32]]
const COLORES = ['#ffd766', '#ff6b5e', '#7fe6ff', '#ff9be0', '#fff3c4']
const punto = ([x0, y0, x1, y1, c]: [number, number, number, number, number], t: number) => {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + c
  return [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1]
}

const Balon = ({ x, y, r = 11 }: { x: number; y: number; r?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${r / 11})`}>
    <path d="M0 -17V-11" stroke="#ffd766" strokeWidth="1.6" />
    <circle r="11" fill="#fff" />
    <path d="M0 -4.6L4.4 -1.4L2.7 3.7H-2.7L-4.4 -1.4Z" fill="#1b2030" />
    <path d="M0 -4.6V-10.6M4.4 -1.4L10.2 -3.4M2.7 3.7L6.3 8.8M-2.7 3.7L-6.3 8.8M-4.4 -1.4L-10.2 -3.4" stroke="#1b2030" strokeWidth="1.5" fill="none" />
    <circle r="10.4" fill="none" stroke="#0000002e" strokeWidth="1.2" />
  </g>
)
const Gummi = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 -16V-10" stroke="#ffd766" strokeWidth="1.6" />
    <circle r="10.5" fill="#f2b32c" /><circle r="7.8" fill="#ffd766" />
    <path d="M3.4 -2.6A4.3 4.3 0 1 0 4.3 1H.6" fill="none" stroke="#a86a08" strokeWidth="1.9" strokeLinecap="round" />
  </g>
)
const Bola = ({ x, y, c }: { x: number; y: number; c: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 -13V-8" stroke="#ffd766" strokeWidth="1.6" />
    <circle r="8.5" fill={c} /><ellipse cx="-3" cy="-3.2" rx="2.4" ry="1.7" fill="#ffffffa6" />
  </g>
)
const Regalo = ({ x, w, h, c, l }: { x: number; w: number; h: number; c: string; l: string }) => (
  <g transform={`translate(${x} ${326 - h})`}>
    <rect width={w} height={h} rx="3" fill={c} /><rect x="-2" width={w + 4} height="9" rx="2.5" fill={c} /><rect x="-2" y="8" width={w + 4} height="2.5" fill="#0000002b" />
    <rect x={w / 2 - 3.5} width="7" height={h} fill={l} />
    <path d={`M${w / 2} 0c-4 -12 -17 -10 -13 -3c2 3 8 3 13 3c5 0 11 0 13 -3c4 -7 -9 -9 -13 3Z`} fill={l} />
  </g>
)

export default function ArbolNavidad() {
  return (
    <div className="nv-navidad" aria-hidden="true">
      <svg viewBox="0 0 300 340">
        <defs>
          <linearGradient id="nvRama" x1="0" x2="1"><stop offset="0" stopColor="#0f5b3a" /><stop offset=".45" stopColor="#1f9a5e" /><stop offset="1" stopColor="#0c4a30" /></linearGradient>
          <radialGradient id="nvHalo"><stop offset="0" stopColor="#ffe9a3" stopOpacity=".6" /><stop offset="1" stopColor="#ffe9a3" stopOpacity="0" /></radialGradient>
        </defs>
        <ellipse cx="150" cy="327" rx="142" ry="12" fill="#eef4ff" />
        <rect x="137" y="284" width="26" height="42" rx="3" fill="#6b4226" /><rect x="152" y="284" width="11" height="42" fill="#00000030" />
        {RAMAS.map((r, k) => <g key={k}><path d={rama(r)} transform="translate(0 7)" fill="#00000040" /><path d={rama(r)} fill="url(#nvRama)" /></g>)}
        {GUIRNALDAS.map((g, k) => {
          const n = 5 + k * 2
          return <g key={k}>
            <path d={`M${g[0]} ${g[1]}Q${(g[0] + g[2]) / 2} ${(g[1] + g[3]) / 2 + g[4]} ${g[2]} ${g[3]}`} fill="none" stroke="#0a3a26" strokeWidth="2" />
            {Array.from({ length: n }, (_, j) => { const [x, y] = punto(g, j / (n - 1)); return <circle key={j} className="luz" cx={x} cy={y + 2} r="4" fill={COLORES[(j + k) % 5]} style={{ animationDelay: `${-((j * 7 + k * 3) % 10) / 5}s` }} /> })}
          </g>
        })}
        <Bola x={150} y={103} c="#e5484d" />
        <Gummi x={127} y={158} /><Balon x={172} y={170} />
        <Balon x={112} y={222} r={12} /><Bola x={150} y={236} c="#4aa8ff" /><Gummi x={191} y={229} />
        <Bola x={72} y={288} c="#e5484d" /><Gummi x={108} y={290} /><Balon x={153} y={296} r={12} /><Bola x={196} y={292} c="#c77dff" /><Bola x={230} y={287} c="#ffb02e" />
        <circle className="halo" cx="150" cy="42" r="44" fill="url(#nvHalo)" />
        <path d="M150 16L157.6 33.5L176.6 35.3L162.3 47.9L166.5 66.5L150 56.7L133.5 66.5L137.7 47.9L123.4 35.3L142.4 33.5Z" fill="#ffd23f" stroke="#fff0b3" strokeWidth="2" strokeLinejoin="round" />
        <Regalo x={34} w={42} h={32} c="#d33f49" l="#ffe08a" /><Regalo x={82} w={30} h={22} c="#3f7be0" l="#fff" /><Regalo x={194} w={48} h={27} c="#f0b429" l="#c22f3a" />
      </svg>
      {Array.from({ length: 22 }, (_, k) => <i key={k} style={{ left: `${(k * 37 + 5) % 100}%`, width: 3 + (k % 4) * 1.4, height: 3 + (k % 4) * 1.4, animationDuration: `${6 + (k % 5) * 1.3}s`, animationDelay: `${-((k * 17) % 90) / 10}s` }} />)}
    </div>
  )
}
