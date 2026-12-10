import { hrefFor, type Route } from '../../router';
import { cx } from '../cx';
import { NAV } from './nav';

/** Phone navigation (below 640px), replacing the nav pills. */
export function BottomTabs({ route }: { route: Route }) {
  return (
    <nav
      aria-label="Main"
      data-tour="nav"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="grid h-tabbar grid-cols-6">
        {NAV.map(({ route: r, short, icon: Icon }) => {
          const active = r === route;
          return (
            <li key={r} className="flex">
              <a
                href={hrefFor(r)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'relative flex flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors duration-200',
                  active ? 'text-ink' : 'text-muted hover:text-ink',
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    'absolute top-0 h-[3px] w-8 rounded-b-pill bg-crit transition-opacity duration-200',
                    active ? 'opacity-100' : 'opacity-0',
                  )}
                />
                <Icon aria-hidden className={cx('h-5 w-5', active && 'text-crit')} strokeWidth={active ? 2.25 : 1.9} />
                {short}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
