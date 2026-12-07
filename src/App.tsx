import { useEffect } from 'react';
import { useHashRoute } from './router';
import { Page } from './ui/pages';
import { AppShell } from './ui/shell/AppShell';

export function App() {
  const route = useHashRoute();
  useEffect(() => window.scrollTo(0, 0), [route]);
  return (
    <AppShell route={route}>
      <Page route={route} />
    </AppShell>
  );
}
