import type { Route } from '../../router';
import { KitPage } from '../kit/KitPage';
import { ModelPage } from './model/ModelPage';
import { Placeholder } from './Placeholder';
import { TwinPage } from './TwinPage';

const PLACEHOLDERS: Record<Exclude<Route, 'twin' | 'kit' | 'model'>, { title: string; note: string }> = {
  learn: { title: 'Learn', note: 'Training mode levels will live here.' },
  energy: { title: 'Energy', note: 'Energy analysis will live here.' },
  lab: { title: 'What-If Lab', note: 'Scenario experiments will live here.' },
  about: { title: 'About', note: 'Method, references and credits will live here.' },
};

export function Page({ route }: { route: Route }) {
  if (route === 'twin') return <TwinPage />;
  if (route === 'kit') return <KitPage />;
  if (route === 'model') return <ModelPage />;
  return <Placeholder {...PLACEHOLDERS[route]} />;
}
