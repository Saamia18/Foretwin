import { describe, expect, it } from 'vitest';
import { EDGES, MATERIAL_CHAIN, ROLES, validateGraph, type Edge } from './graph';

describe('plant graph', () => {
  it('is valid with 11 edges: 5 material, 3 utility, 3 carrier', () => {
    expect(validateGraph(EDGES)).toEqual([]);
    expect(EDGES).toHaveLength(11);
    const count = (k: string) => EDGES.filter((e) => e.kind === k).length;
    expect([count('material'), count('utility'), count('carrier')]).toEqual([5, 3, 3]);
  });

  it('material flows M1 -> M2 -> M4 -> M5 -> M6 -> M7', () => {
    expect(MATERIAL_CHAIN).toEqual(['M1', 'M2', 'M4', 'M5', 'M6', 'M7']);
  });

  it('derives the supply roles from the edges', () => {
    expect(ROLES).toMatchObject({ chiller: 'M3', chilled: 'M4', airSource: 'M9', carrier: 'M8', chilledFlow: 'M2' });
    expect(ROLES.airUsers).toEqual(['M5', 'M7']);
    expect(ROLES.carried).toEqual(['M5', 'M6', 'M7']);
  });

  it('rejects unknown machines, missing buffers and material cycles', () => {
    const bad = (e: Partial<Edge>): Edge => ({ id: 'X', kind: 'utility', from: 'M1', to: 'M2', what: '', ...e }) as Edge;
    expect(validateGraph([bad({ from: 'M99' as never })]).join()).toMatch(/unknown machine M99/);
    expect(validateGraph([bad({ kind: 'material', id: 'nope' })]).join()).toMatch(/without a buffer/);
    const cycle = [...EDGES, bad({ kind: 'material', id: 'M1-M2', from: 'M7', to: 'M1' })];
    expect(validateGraph(cycle).join()).toMatch(/cycle/);
    expect(validateGraph([bad({ from: 'M3', to: 'M3' })]).join()).toMatch(/self loop/);
  });
});
