import { describe, expect, it } from 'vitest';
import { LEARN_DEMO } from '../demo/pageScripts';
import { parseHash } from '../router';
import { LEARN_HASH, learnView, levelHash } from './routes';
import { isOpen, trailNodes } from './trail';

const demoRoutes = LEARN_DEMO.steps.flatMap((s) => (s.run.do === 'route' ? [s.run.hash] : []));

describe('Learn routes shared by the real links and Demo Mode', () => {
  it('the demo opens Level 1 at the same hash the trail\'s Level 1 link uses', () => {
    const level1 = trailNodes([]).find((n) => n.n === 1)!;
    expect(level1.status).toBe('available');
    expect(demoRoutes).toContain(levelHash(level1.n));
    expect(levelHash(1)).toBe('#/learn/1');
  });

  it('the demo returns to the same trail hash as the "Back to the trail" links', () => {
    expect(demoRoutes[demoRoutes.length - 1]).toBe(LEARN_HASH);
    expect(parseHash(levelHash(1))).toBe('learn');
    expect(parseHash(LEARN_HASH)).toBe('learn');
  });
});

describe('learnView', () => {
  const open1 = isOpen(1, []);
  it('a level link shows the guided level, even when a shift is paused or running', () => {
    for (const phase of ['intro', 'briefing', 'loading', 'running', 'paused', 'done'] as const) {
      expect(learnView(phase, 1, open1)).toBe('level');
    }
  });

  it('without a level in the URL, the shift phase picks the view', () => {
    expect(learnView('intro', null, false)).toBe('overview');
    expect(learnView('briefing', null, false)).toBe('briefing');
    expect(learnView('loading', null, false)).toBe('shift');
    expect(learnView('running', null, false)).toBe('shift');
    expect(learnView('paused', null, false)).toBe('shift');
    expect(learnView('done', null, false)).toBe('result');
  });

  it('a locked level falls back to the phase view (the trail shows a notice)', () => {
    expect(learnView('intro', 4, isOpen(4, []))).toBe('overview');
  });
});
