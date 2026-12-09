import { useEffect } from 'react';
import { titleFor, useHashRoute } from './router';
import { Page } from './ui/pages';
import { AppShell } from './ui/shell/AppShell';

export function App() {
  const route = useHashRoute();
  // Braces matter: scrollTo can return a Promise, and an effect must return nothing or a cleanup function.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = titleFor(route);
  }, [route]);
  return (
    <AppShell route={route}>
      <Page route={route} />
    </AppShell>
  );
}
