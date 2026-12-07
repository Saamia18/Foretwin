import { useHashRoute } from './router';
import { Page } from './ui/pages';

export function App() {
  const route = useHashRoute();
  return <Page route={route} />;
}
