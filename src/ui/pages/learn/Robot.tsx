/** The training-mode guide: a small original robot drawn in SVG, with four moods. */
export type Mood = 'neutral' | 'happy' | 'thinking' | 'concerned';

const INK = '#2E2A24';

export function Robot({ mood, size = 56 }: { mood: Mood; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`Guide robot, ${mood}`} className="shrink-0">
      <line x1="32" y1="6" x2="32" y2="13" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="32" cy="5" r="3" fill={mood === 'thinking' ? '#D8A24A' : mood === 'concerned' ? '#C8643B' : '#8A9A6B'} stroke={INK} strokeWidth="1.5" />
      <rect x="12" y="13" width="40" height="30" rx="10" fill="#FFFBF2" stroke={INK} strokeWidth="2" />
      <rect x="6" y="23" width="6" height="10" rx="3" fill="#D9C9A8" stroke={INK} strokeWidth="1.5" />
      <rect x="52" y="23" width="6" height="10" rx="3" fill="#D9C9A8" stroke={INK} strokeWidth="1.5" />
      <Eyes mood={mood} />
      <Mouth mood={mood} />
      <rect x="20" y="45" width="24" height="15" rx="6" fill="#D9C9A8" stroke={INK} strokeWidth="2" />
      <circle cx="32" cy="52.5" r="2.5" fill="#C8643B" />
    </svg>
  );
}

function Eyes({ mood }: { mood: Mood }) {
  if (mood === 'happy') {
    return (
      <g fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round">
        <path d="M20 28 q4 -5 8 0" />
        <path d="M36 28 q4 -5 8 0" />
      </g>
    );
  }
  const dx = mood === 'thinking' ? 2 : 0;
  const dy = mood === 'thinking' ? -2 : 0;
  return (
    <g>
      <circle cx={24 + dx} cy={27 + dy} r="3.2" fill={INK} />
      <circle cx={40 + dx} cy={27 + dy} r="3.2" fill={INK} />
      {mood === 'concerned' && (
        <g stroke={INK} strokeWidth="2" strokeLinecap="round">
          <line x1="20" y1="20" x2="27" y2="22" />
          <line x1="44" y1="20" x2="37" y2="22" />
        </g>
      )}
    </g>
  );
}

function Mouth({ mood }: { mood: Mood }) {
  const p = { fill: 'none', stroke: INK, strokeWidth: 2.2, strokeLinecap: 'round' as const };
  if (mood === 'happy') return <path d="M24 34 q8 6 16 0" {...p} />;
  if (mood === 'concerned') return <path d="M25 37 q7 -4 14 0" {...p} />;
  if (mood === 'thinking') return <circle cx="35" cy="36" r="2" {...p} />;
  return <line x1="26" y1="36" x2="38" y2="36" {...p} />;
}
