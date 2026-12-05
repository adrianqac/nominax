/** Renglón etiqueta/monto usado en talones, tarjetas y totales. */
export function Line({ label, value, total }: { label: React.ReactNode; value: React.ReactNode; total?: boolean }) {
  return (
    <div className={total ? "line total" : "line"}>
      <span>{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}
