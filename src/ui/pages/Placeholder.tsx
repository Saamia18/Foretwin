interface PlaceholderProps {
  title: string;
  note: string;
}

/** Temporary page body used until each screen is built. */
export function Placeholder({ title, note }: PlaceholderProps) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-xl text-ink">{title}</h1>
      <p className="mt-2 text-sm text-muted">{note}</p>
    </main>
  );
}
