import { describe, expect, it } from 'vitest';
import { hrefFor, parseHash, ROUTES, titleFor } from './router';

describe('parseHash', () => {
  it('maps empty and root hashes to the twin', () => {
    expect(parseHash('')).toBe('twin');
    expect(parseHash('#')).toBe('twin');
    expect(parseHash('#/')).toBe('twin');
  });

  it('recognises every route, with or without the slash', () => {
    for (const r of ROUTES) {
      expect(parseHash(`#/${r}`)).toBe(r);
      expect(parseHash(`#${r}`)).toBe(r);
    }
  });

  it('ignores trailing segments and query strings', () => {
    expect(parseHash('#/learn/3')).toBe('learn');
    expect(parseHash('#/lab?seed=4')).toBe('lab');
  });

  it('sends unknown routes to the friendly 404', () => {
    expect(parseHash('#/nope')).toBe('notfound');
    expect(hrefFor('notfound')).toBe('#/');
    expect(titleFor('about')).toBe('About · Foretwin: Live Data Twin');
  });

  it('round-trips through hrefFor', () => {
    for (const r of ROUTES) expect(parseHash(hrefFor(r))).toBe(r);
  });
});
