// Desplegable "Calidad 1-10" de un externo. Solo lo ve el admin.
// De lo guardado en notas_manuales (sobre 99) a lo que se enseña (1-10)
export const aCalidad = (nota: any) => (nota == null ? '' : Number(nota) >= 99 ? '10' : String(Math.round(Number(nota)) / 10))

export default function Calidad({ valor, onCambio, de }: { valor: string; onCambio: (v: string) => void; de?: string }) {
  return (
    <select className="calidad" value={valor} onChange={(e) => onCambio(e.target.value)} aria-label={`Calidad ${de ? 'de ' + de : 'del externo'}, del 1 al 10`}>
      <option value="">Calidad</option>
      {/* una nota con decimales puesta desde Plantilla */}
      {valor && !/^([1-9]|10)$/.test(valor) && <option value={valor}>⭐ {valor.replace('.', ',')}</option>}
      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>⭐ {n}{n === 10 ? ' (crack)' : n === 5 ? ' (normal)' : n === 1 ? ' (flojo)' : ''}</option>)}
    </select>
  )
}
