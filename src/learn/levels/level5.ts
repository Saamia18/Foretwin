import type { LevelDef } from '../steps';

export const LEVEL_5: LevelDef = {
  n: 5,
  title: 'Energy Detective',
  summary: 'Find the two machines wasting the most energy in a real simulated shift, then test a fix with a rerun.',
  steps: [
    {
      kind: 'read',
      title: 'Energy that buys nothing',
      body: 'A healthy machine draws a predictable amount of power for its load. Two patterns waste energy: [[idle-running]] (high power while the load is low) and [[overload]] (high power while the load is high). This shift is a real seeded run with some problems hidden in it.',
    },
    {
      kind: 'explore',
      title: 'Inspect the energy charts',
      body: 'Each chart shows a machine\'s power against what a healthy machine would draw at the same load. Look at at least three machines.',
      goals: ['inspected'],
      widget: 'charts',
    },
    {
      kind: 'task',
      title: 'Name the two most wasteful machines',
      body: 'Pick the two machines you think wasted the most energy. They are checked with the same idle-running and overload detectors as the Energy view.',
      goals: ['picked'],
      widget: 'pick',
    },
    {
      kind: 'task',
      title: 'Try a fix',
      body: 'Choose an action. The simulator reruns the same shift on the same seed with your action applied, and shows the energy, the cost at an illustrative tariff, and the bottles packed.',
      goals: ['acted'],
      widget: 'act',
    },
    {
      kind: 'quiz',
      title: 'Check your understanding',
      questions: [
        {
          q: 'What does the idle-running detector look for?',
          options: ['Any machine that is switched off', 'Power well above the healthy curve while the load is clearly lower than normal, for several samples in a row', 'The machine with the highest power in the plant', 'A single reading above the alarm limit'],
          answer: 1,
          explain: 'It needs power at least 3 standard deviations above the healthy energy-at-load curve, load at least 1.5 standard deviations below normal, and both for 5 samples in a row.',
          hint: 'The detector compares power with what a healthy machine draws at the same load, and the pattern has to last.',
        },
        {
          q: 'In this run, why was the mixer flagged as idle-running?',
          options: ['Its paddle broke', 'The filler stopped, the mixer tank filled and the agitator kept turning with no product leaving', 'The chiller failed', 'The tariff changed to peak'],
          answer: 1,
          explain: 'While the filler was stopped, the mixer was blocked: its tank was full, but the agitator kept turning and drawing power.',
          hint: 'Check what the filler was doing at that time, and where the mixer\'s product could go.',
        },
        {
          q: 'In this run, what did delaying the mixer\'s start by 60 minutes do?',
          options: ['It saved the most energy', 'It used slightly more energy and packed fewer bottles', 'It stopped the overload', 'Nothing changed at all'],
          answer: 1,
          explain: 'The rerun shows it: the mixer\'s faults were still there, the line lost output while the mixer was held off, and the energy did not fall. Fixing the cause did better.',
          hint: 'Look at the rerun numbers for the delay, energy and bottles, compared with doing nothing.',
        },
      ],
    },
  ],
  recap: [
    'Waste shows up as power above what a healthy machine draws at the same load: idle-running at low load, overload at high load.',
    'In this run the mixer (overload, then idle-running while the filler was down) and the conveyor drive (overload) were the two machines the detectors flagged.',
    'Savings come from rerunning the simulator with the action applied. Costs use an illustrative tariff, not a real bill.',
  ],
  hood: {
    method: [
      'The run is a real seeded shift: a gradual mixer overload, a gradual conveyor belt overload, and an operator stop of the filler. Only the samples before the overloaded machines fail are analysed, so a saving is never just a machine that stopped.',
      'Baselines are fitted from a healthy run on the same seed: power = a + b x load squared (the simulator\'s own power law), with the spread of the residuals and of the load.',
      'Detectors (the same code as the Energy view): power z-score of 3 or more, with load z-score of -1.5 or less (idle-running) or +1.5 or more (overload), for 5 samples in a row. Waste is the energy above the healthy curve during flagged samples.',
      'Each action is a full rerun on the same seed. A repair is applied at the machine\'s first overload flag; stopping the idle machine covers its idle-running flag; the delay holds the machine off from the start of the shift. The rerun saving counts all of the change in energy, so it can be larger than the flagged waste.',
      'Cost uses the illustrative tariff in config (peak and off-peak rates in rupees per kWh).',
    ],
    reference: 'soori2023',
  },
};
