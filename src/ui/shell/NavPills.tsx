import { hrefFor, type Route } from '../../router';
import { cx } from '../cx';
import { NAV } from './nav';

export function NavPills({ route, className }: { route: Route; className?: string }) {
  return (
    <nav aria-label="Main" data-tour="nav" className={className}>
      <ul className="-m-1.5 flex items-center gap-1 overflow-x-auto p-1.5 no-scrollbar">
        {NAV.map(({ route: r, label, icon: Icon }) => {
          const active = r === route;
          return (
            <li key={r}>
              <a
                href={hrefFor(r)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex h-9 items-center gap-1.5 whitespace-nowrap rounded-pill border px-3.5 text-sm font-medium transition duration-200 ease-out',
                  active
                    ? 'border-line bg-panel text-ink shadow-soft'
                    : 'border-transparent text-muted hover:bg-ink/[.05] hover:text-ink',
                )}
              >
                <Icon aria-hidden className={cx('h-4 w-4', active ? 'text-crit' : '')} strokeWidth={2} />
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
