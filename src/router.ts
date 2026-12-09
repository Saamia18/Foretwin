import { useEffect, useState } from 'react';

export const ROUTES = ['twin', 'learn', 'energy', 'lab', 'model', 'about', 'kit'] as const;
export type Route = (typeof ROUTES)[number] | 'notfound';

/** Maps a location hash ("#/learn", "#learn", "") to a route. Unknown hashes go to the friendly 404. */
export function parseHash(hash: string): Route {
  const segment = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  if (segment === '') return 'twin';
  return (ROUTES as readonly string[]).includes(segment) ? (segment as Route) : 'notfound';
}

export function hrefFor(route: Route): string {
  return route === 'twin' || route === 'notfound' ? '#/' : `#/${route}`;
}

const TITLES: Record<Route, string> = {
  twin: 'Live twin', learn: 'Learn', energy: 'Energy', lab: 'What-If Lab', model: 'Model report', about: 'About', kit: 'Component kit', notfound: 'Page not found',
};

/** Browser tab title for a route. */
export function titleFor(route: Route): string {
  return `${TITLES[route]} · Foretwin: Live Data Twin`;
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
