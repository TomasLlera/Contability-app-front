// Carga inicial: la forma de la pantalla en vez de un "Cargando..." suelto.
export default function CargandoSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-4" aria-busy="true" aria-label="Cargando">
      <div className="skeleton h-7 w-48" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="skeleton h-24" />
        ))}
      </div>
      {[0, 1, 2, 3, 4].map(i => (
        <div key={i} className="skeleton h-16" />
      ))}
    </div>
  );
}
