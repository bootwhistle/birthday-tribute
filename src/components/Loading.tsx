export function Loading() {
  return (
    <div className="grid flex-1 place-items-center py-32 text-muted" role="status">
      <p className="animate-pulse font-serif text-6xl text-gold/60" aria-hidden>80</p>
      <span className="sr-only">Loading</span>
    </div>
  );
}
