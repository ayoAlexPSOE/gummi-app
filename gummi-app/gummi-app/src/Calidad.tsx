// Desplegable "Calidad 1-10" al añadir un externo. Solo lo ve el admin.
export default function Calidad({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  return (
    <select className="calidad" value={valor} onChange={(e) => onCambio(e.target.value)} aria-label="Calidad del externo, del 1 al 10">
      <option value="">Calidad</option>
      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}{n === 10 ? ' (crack)' : n === 5 ? ' (normal)' : n === 1 ? ' (flojo)' : ''}</option>)}
    </select>
  )
}
