import type { Route } from '../../router';
import { KitPage } from '../kit/KitPage';
import { AboutPage } from './about/AboutPage';
import { EnergyPage } from './energy/EnergyPage';
import { LabPage } from './lab/LabPage';
import { LearnPage } from './learn/LearnPage';
import { ModelPage } from './model/ModelPage';
import { NotFound } from './NotFound';
import { TwinPage } from './TwinPage';

const PAGES: Record<Route, () => JSX.Element> = {
  twin: TwinPage, kit: KitPage, model: ModelPage, about: AboutPage, learn: LearnPage, lab: LabPage, energy: EnergyPage, notfound: NotFound,
};

export function Page({ route }: { route: Route }) {
  const P = PAGES[route];
  return <P />;
}
