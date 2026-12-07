import { useEffect, useState } from 'react';

export const ROUTES = ['twin', 'learn', 'energy', 'lab', 'model', 'about', 'kit'] as const;
export type Route = (typeof ROUTES)[number];

/** Maps a location hash ("#/learn", "#learn", "") to a route. Unknown hashes fall back to "twin". */
export function parseHash(hash: string): Route {
  const segment = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  if (segment === '') return 'twin';
  return (ROUTES as readonly string[]).includes(segment) ? (segment as Route) : 'twin';
}

export function hrefFor(route: Route): string {
  return route === 'twin' ? '#/' : `#/${route}`;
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
