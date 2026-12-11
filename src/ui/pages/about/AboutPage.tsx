import { ExternalLink } from 'lucide-react';
import { doiUrl, REFERENCES } from '../../../content/references';
import { PlantModel } from './PlantModel';
import { RealData } from './RealData';
import { Bullets, Section } from './Section';

const CONTENTS = [
  ['objectives', 'Objectives and method'],
  ['why-software', 'Why software, not hardware'],
  ['plant', 'The plant model'],
  ['predictable', 'What can and cannot be predicted'],
  ['real-data', 'Real data'],
  ['limits', 'Assumptions and limitations'],
  ['references', 'References'],
] as const;

const STAGES = [
  ['Simulate', 'A pure, seeded TypeScript simulator of nine interacting machines, with faults and ground truth.'],
  ['Generate data', 'Headless runs on training seeds 1 to 200 and held-out test seeds 1001 to 1060.'],
  ['Extract features', 'One shared window-feature definition (60 samples, stride 5) used for training and live data.'],
  ['Train', 'Isolation Forest for anomalies on healthy windows, Random Forest for failure risk within 120 samples.'],
  ['Evaluate', 'On held-out runs, against a fixed-threshold baseline; root cause on cascade runs.'],
  ['Deploy in the browser', 'Models exported to JSON and evaluated in TypeScript, checked against scikit-learn by a parity test.'],
  ['Explain and train', 'Alerts, explanations, root-cause hints and recommendations in the live 3D twin, plus a training mode.'],
] as const;

export function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <p className="text-xs uppercase tracking-wide text-muted">Mini project BAD586 · Department of Artificial Intelligence and Data Science</p>
        <h1 className="mt-1 text-[28px] leading-tight text-ink">About Foretwin</h1>
        <p className="mt-2 text-sm text-muted">
          A browser-based digital twin of a simplified bottling plant, with anomaly detection, failure prediction and
          root-cause hints. See trouble before it stops the line.
        </p>
        <p className="mt-2 text-sm text-ink">
          <strong className="font-medium">Software only:</strong> Foretwin is a software-only digital twin. No hardware is involved.
        </p>
        <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-2">
          {CONTENTS.map(([id, label]) => (
            <a key={id} href={`#/about`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ block: 'start' }); document.getElementById(`${id}-h`)?.focus({ preventScroll: true }); }}
              className="rounded-pill border border-line bg-panel px-3 py-1 text-xs text-ink transition duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
              {label}
            </a>
          ))}
        </nav>
      </header>

      <Section id="objectives" title="Objectives and method">
        <Bullets items={[
          'Show a whole plant of interacting machines as a live 3D twin, so a failure and its cascade can be seen, not just read.',
          'Detect abnormal behaviour early and estimate the risk of failure from sensor windows.',
          'Point to the likely root cause of a cascade and suggest advisory next steps.',
          'Measure all of this honestly on held-out runs, against a simple baseline.',
        ]} />
        <ol className="space-y-2">
          {STAGES.map(([name, what], i) => (
            <li key={name} className="flex gap-3">
              <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border border-line bg-inset font-mono text-xs tabular-nums text-muted">{i + 1}</span>
              <span><strong className="font-medium">{name}.</strong> {what}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="why-software" title="Why software, not hardware">
        <p>
          A plant-wide twin of interacting machines cannot be built as a student bench rig. One motor on a bench shows one
          machine; it cannot show a filler stopping, bottles queuing and the packer starving.
        </p>
        <p>
          The plant's sensor data comes from a software simulator, because no public dataset exists for a connected bottling line.
        </p>
        <Bullets items={[
          'Software lets us model a whole plant with nine machines and the connections between them.',
          'Failures can be injected safely and repeatably, with the same seed giving the same run.',
          'The ground truth is known for every sample, so results can be measured rather than guessed.',
          'The data interface is built so that a real sensor feed can replace the simulator later.',
        ]} />
      </Section>

      <PlantModel />

      <Section id="predictable" title="What can and cannot be predicted">
        <p><strong className="font-medium">Gradual faults</strong> such as bearing wear, leaks and clogging build up over time, so they can be predicted with some lead time.</p>
        <p><strong className="font-medium">Sudden stops</strong> such as a seized bearing, a jam or a snapped belt give no warning, so they cannot be predicted. For those, the value is fast detection, diagnosis of the root cause, and showing the impact on the rest of the line.</p>
        <p className="text-muted">The Model report shows lead time for gradual faults and detection delay for sudden ones, never a lead time for sudden faults.</p>
      </Section>

      <RealData />

      <Section id="limits" title="Assumptions and limitations">
        <Bullets items={[
          'Results on the plant demonstrate the pipeline and do not claim real-world accuracy.',
          'Fault models are simplified.',
          'Failure prediction depends on how realistic the modelled degradation is.',
          'The system is advisory only: alerts and recommendations never control anything.',
          'Integration with real sensors is future work.',
          'Augmented reality is optional and out of scope.',
        ]} />
      </Section>

      <Section id="references" title="References">
        <ol className="list-decimal space-y-2 pl-5 marker:text-faint">
          {REFERENCES.map((r) => (
            <li key={r.id}>
              {r.authors} ({r.year}). <em>{r.title}</em>. {r.venue}.
              {r.url && !r.doi && (
                <> <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-[#4F6D7A] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
                  {r.url.replace(/^https:\/\//, '')}<ExternalLink aria-hidden className="h-3 w-3" /><span className="sr-only"> (opens in a new tab)</span>
                </a></>
              )}
              {r.doi && (
                <> <a href={doiUrl(r.doi)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-[#4F6D7A] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
                  doi:{r.doi}<ExternalLink aria-hidden className="h-3 w-3" /><span className="sr-only"> (opens in a new tab)</span>
                </a></>
              )}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
