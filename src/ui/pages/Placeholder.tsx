import { Card } from '../components/Card';

interface PlaceholderProps {
  title: string;
  note: string;
}

/** Temporary page body used until each screen is built. */
export function Placeholder({ title, note }: PlaceholderProps) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-xl text-ink sm:text-2xl">{title}</h1>
      <Card variant="inset" className="mt-6">
        <p className="text-sm text-muted">{note}</p>
      </Card>
    </div>
  );
}
