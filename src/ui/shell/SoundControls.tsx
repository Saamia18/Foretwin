import { useEffect, useRef, useState } from 'react';
import { BellOff, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { useSound } from '../../audio/settings';
import { Button } from '../components/Button';
import { Slider } from '../components/Slider';
import { Toggle } from '../components/Toggle';
import { Tooltip } from '../components/Tooltip';

/** Top-bar sound toggle plus a small popover with the volume slider and the separate Alarms mute. */
export function SoundControls() {
  const { on, volume, alarmsOn, setOn, setVolume, setAlarmsOn } = useSound();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>('input, button')?.focus();
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={box} className="relative flex items-center gap-1">
      <Tooltip content={on ? 'Mute sound' : 'Turn sound on'} side="bottom">
        <Button
          variant="secondary" size="sm" iconOnly aria-pressed={on} aria-label="Sound" onClick={() => setOn(!on)}
          icon={on ? <Volume2 aria-hidden className="h-4 w-4" /> : <VolumeX aria-hidden className="h-4 w-4" />}
        />
      </Tooltip>
      <Button
        variant="ghost" size="sm" iconOnly aria-label="Sound settings" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}
        icon={<span className="relative"><SlidersHorizontal aria-hidden className="h-4 w-4" />{!alarmsOn && <BellOff aria-hidden className="absolute -bottom-1.5 -right-2 h-3 w-3 text-crit" />}</span>}
      />
      {open && (
        <div ref={panel} role="dialog" aria-label="Sound settings" className="absolute right-0 top-full z-50 mt-2 w-64 space-y-4 rounded-card border border-line bg-panel p-4 shadow-lift">
          <Slider label="Volume" value={Math.round(volume * 100)} onChange={(v) => setVolume(v / 100)} min={0} max={100} step={5} unit="%" disabled={!on} />
          <Toggle label="Sound" checked={on} onChange={setOn} />
          <Toggle label="Alarms" description="Warning and Critical chimes, relay clicks and phone vibration" checked={alarmsOn} onChange={setAlarmsOn} />
        </div>
      )}
    </div>
  );
}

/** Small hint shown until the first gesture unlocks audio (browsers block sound before that). */
export function SoundHint() {
  const show = useSound((s) => s.on && !s.unlocked);
  if (!show) return null;
  return (
    <p role="status" className="pointer-events-none fixed bottom-20 left-3 z-50 flex items-center gap-1.5 rounded-pill border border-line bg-panel/95 px-3 py-1.5 text-xs text-muted shadow-soft sm:bottom-4">
      <Volume2 aria-hidden className="h-3.5 w-3.5" /> Tap to enable sound
    </p>
  );
}
