export function Loading() {
  return <p className="px-5 py-10 text-muted-foreground md:px-8">Cargando…</p>;
}

export function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="px-5 py-10 md:px-8">
      <p className="text-muted-foreground">No se pudo cargar. Comprueba tu conexión e inténtalo de nuevo.</p>
      <button type="button" onClick={onRetry} className="mt-4 h-10 rounded-[10px] bg-fill px-4 text-[14px] font-semibold hover:bg-fill-hover">Reintentar</button>
    </div>
  );
}
