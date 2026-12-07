import type { Route } from '../../router';
import { Placeholder } from './Placeholder';

const PAGES: Record<Route, { title: string; note: string }> = {
  twin: { title: 'Twin', note: 'The live 3D factory floor will live here.' },
  learn: { title: 'Learn', note: 'Training mode levels will live here.' },
  energy: { title: 'Energy', note: 'Energy analysis will live here.' },
  lab: { title: 'What-If Lab', note: 'Scenario experiments will live here.' },
  model: { title: 'Model', note: 'Model metrics from metrics.json will live here.' },
  about: { title: 'About', note: 'Method, references and credits will live here.' },
  kit: { title: 'Kit', note: 'The design system reference will live here.' },
};

export function Page({ route }: { route: Route }) {
  const page = PAGES[route];
  return <Placeholder title={page.title} note={page.note} />;
}
