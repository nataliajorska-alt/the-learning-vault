/** Spokojne miejsce na treść, która się wczytuje. Czytnik ekranu słyszy
 *  `label`, reszta widzi puste karty w rytmie strony. */
export function PageSkeleton({
  rows = 3,
  height = 96,
  label = "Wczytuję",
}: {
  rows?: number;
  height?: number;
  label?: string;
}) {
  return (
    <div className="skeleton">
      <p className="sr-only" role="status">
        {label}…
      </p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden style={{ height }} />
      ))}
    </div>
  );
}
