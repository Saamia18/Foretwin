import { parseTerms } from '../../../learn/terms';
import { Tooltip } from '../../components/Tooltip';

/** Guide text with hover (and focus) definitions for glossary terms. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {parseTerms(text).map((s, i) =>
        'term' in s ? (
          <Tooltip key={i} content={<span className="block max-w-[16rem]"><strong className="font-medium">{s.term}</strong>: {s.definition}</span>}>
            <button type="button" className="cursor-help rounded-sm text-ink underline decoration-faint decoration-dotted underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
              {s.text}
            </button>
          </Tooltip>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}
