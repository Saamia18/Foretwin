import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseHex, parseTokenTriplets, TEXT_PAIRS } from './contrast';

const tokens = parseTokenTriplets(readFileSync('src/styles/tokens.css', 'utf8'));

describe('contrast helpers', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio(parseHex('#000000'), parseHex('#ffffff'))).toBeCloseTo(21, 5);
    expect(contrastRatio(parseHex('#777777'), parseHex('#ffffff'))).toBeCloseTo(4.48, 2);
  });

  it('parses token triplets', () => {
    expect(tokens.canvas).toEqual(parseHex('#F5EEDC'));
    expect(tokens.ink).toEqual(parseHex('#2E2A24'));
  });
});

describe('design token text contrast', () => {
  it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
    const a = tokens[fg];
    const b = tokens[bg];
    expect(a, `missing token --${fg}`).toBeDefined();
    expect(b, `missing token --${bg}`).toBeDefined();
    expect(contrastRatio(a!, b!)).toBeGreaterThanOrEqual(4.5);
  });
});
