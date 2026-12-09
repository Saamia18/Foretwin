/** Splits guide text into plain text and glossary terms written as [[term]] or [[term|shown text]]. */
import { GLOSSARY } from '../content/glossary';

export type Segment = { text: string } | { text: string; term: string; definition: string };

export function parseTerms(src: string): Segment[] {
  const out: Segment[] = [];
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let last = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index > last) out.push({ text: src.slice(last, m.index) });
    const shown = m[2] ?? m[1]!;
    const term = m[1]!.toLowerCase();
    const definition = GLOSSARY[term];
    out.push(definition ? { text: shown, term, definition } : { text: shown });
    last = re.lastIndex;
  }
  if (last < src.length) out.push({ text: src.slice(last) });
  return out;
}

/** Every [[term]] used in a text, for tests that check the glossary covers them. */
export function termsIn(src: string): string[] {
  return [...src.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)].map((m) => m[1]!.toLowerCase());
}
