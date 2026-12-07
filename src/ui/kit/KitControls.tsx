import { useState } from 'react';
import { Info, Play, RotateCcw, Settings2 } from 'lucide-react';
import { Button, StatusBadge, Tabs, Toggle, Tooltip, Slider, type StatusLevel } from '../components';
import { KitCell, KitSection } from './KitSection';

const LEVELS: StatusLevel[] = ['normal', 'watch', 'warning', 'critical', 'stopped'];
const VARIANTS = ['primary', 'secondary', 'ghost'] as const;
const icon = <Play aria-hidden className="h-4 w-4" />;

export function KitControls() {
  const [tab, setTab] = useState<'live' | 'trend' | 'events'>('live');
  const [tabSm, setTabSm] = useState<'1x' | '5x' | '30x'>('5x');
  const [load, setLoad] = useState(72);
  const [on, setOn] = useState(true);
  const [off, setOff] = useState(false);

  return (
    <>
      <KitSection title="Buttons" note="Pill shaped. Hover lifts 2px. The focus ring is shown on the last cell.">
        <div className="grid gap-5 sm:grid-cols-3">
          {VARIANTS.map((v) => (
            <KitCell key={v} label={v}>
              <Button variant={v}>{v === 'primary' ? 'Run scenario' : v === 'secondary' ? 'Reset' : 'Details'}</Button>
              <Button variant={v} icon={icon}>With icon</Button>
              <Button variant={v} size="sm">Small</Button>
              <Button variant={v} iconOnly aria-label="Settings" icon={<Settings2 aria-hidden className="h-4 w-4" />} />
              <Button variant={v} disabled>Disabled</Button>
              <Button variant={v} loading>Loading</Button>
            </KitCell>
          ))}
        </div>
        <div className="mt-5">
          <KitCell label="Keyboard focus">
            <Button variant="primary" className="outline outline-2 outline-offset-2 outline-focus">Focused</Button>
            <Button variant="secondary" icon={<RotateCcw aria-hidden className="h-4 w-4" />} className="outline outline-2 outline-offset-2 outline-focus">
              Focused
            </Button>
          </KitCell>
        </div>
      </KitSection>

      <KitSection title="Status badges" note="Icon, text and colour together. Never colour alone.">
        <div className="grid gap-4 sm:grid-cols-2">
          <KitCell label="Medium">
            {LEVELS.map((l) => <StatusBadge key={l} level={l} />)}
          </KitCell>
          <KitCell label="Small, custom label">
            <StatusBadge level="normal" size="sm" label="Healthy" />
            <StatusBadge level="watch" size="sm" label="Drifting" />
            <StatusBadge level="warning" size="sm" label="Bearing wear" />
            <StatusBadge level="critical" size="sm" label="Failed" />
            <StatusBadge level="stopped" size="sm" label="Starved" />
          </KitCell>
          <KitCell label="Icon only (tight spaces)">
            {LEVELS.map((l) => <StatusBadge key={l} level={l} size="sm" iconOnly />)}
          </KitCell>
        </div>
      </KitSection>

      <KitSection title="Inputs" note="Tabs (arrow keys move), slider, toggle and tooltip.">
        <div className="grid gap-6 md:grid-cols-2">
          <KitCell label="Tabs">
            <Tabs
              label="Chart view"
              value={tab}
              onChange={setTab}
              items={[
                { id: 'live', label: 'Live' },
                { id: 'trend', label: 'Trend' },
                { id: 'events', label: 'Events' },
              ]}
            />
            <Tabs
              label="Speed"
              size="sm"
              value={tabSm}
              onChange={setTabSm}
              items={[
                { id: '1x', label: '1x' },
                { id: '5x', label: '5x' },
                { id: '30x', label: '30x', disabled: true },
              ]}
            />
          </KitCell>
          <KitCell label="Tooltip (forced open)">
            <div className="pt-10">
              <Tooltip open align="start" content="Root mean square of vibration velocity">
                <Button variant="ghost" size="sm" icon={<Info aria-hidden className="h-4 w-4" />}>Vibration RMS</Button>
              </Tooltip>
            </div>
          </KitCell>
          <div className="flex flex-col gap-4">
            <Slider label="Load" value={load} onChange={setLoad} unit="%" />
            <Slider label="Ambient (disabled)" value={24} onChange={() => {}} unit="C" min={10} max={40} disabled />
          </div>
          <div className="flex flex-col gap-4">
            <Toggle label="Show heat tint" description="Tints hot parts in the 3D scene" checked={on} onChange={setOn} />
            <Toggle label="Sound" checked={off} onChange={setOff} />
            <Toggle label="Unavailable" checked={false} onChange={() => {}} disabled />
          </div>
        </div>
      </KitSection>
    </>
  );
}
