import type { Route } from '../../router';
import { KitPage } from '../kit/KitPage';
import { AboutPage } from './about/AboutPage';
import { LabPage } from './lab/LabPage';
import { LearnPage } from './learn/LearnPage';
import { ModelPage } from './model/ModelPage';
import { NotFound } from './NotFound';
import { Placeholder } from './Placeholder';
import { TwinPage } from './TwinPage';

const PLACEHOLDERS: Record<Exclude<Route, 'twin' | 'kit' | 'model' | 'about' | 'notfound' | 'learn' | 'lab'>, { title: string; note: string }> = {
  energy: { title: 'Energy', note: 'Energy analysis will live here.' },
};

export function Page({ route }: { route: Route }) {
  if (route === 'twin') return <TwinPage />;
  if (route === 'kit') return <KitPage />;
  if (route === 'model') return <ModelPage />;
  if (route === 'about') return <AboutPage />;
  if (route === 'learn') return <LearnPage />;
  if (route === 'lab') return <LabPage />;
  if (route === 'notfound') return <NotFound />;
  return <Placeholder {...PLACEHOLDERS[route]} />;
}
