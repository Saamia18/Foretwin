import type { LevelDef } from '../steps';

export const LEVEL_2: LevelDef = {
  n: 2,
  title: 'Clean the Signal',
  summary: 'Find the gaps and spikes in a sensor stream, then build a cleaning pipeline and score it.',
  steps: [
    {
      kind: 'read',
      title: 'Sensor data is messy',
      body: 'Real readings have [[gap|gaps]] when a sensor drops out, [[spike|spikes]] from knocks, and noise. Here you get the labeller\'s vibration from the simulator with extra noise, gaps and spikes added on purpose, so the clean version is known and your fixes can be scored.',
    },
    {
      kind: 'explore',
      title: 'Spot the problems',
      body: 'Find one gap and one spike in the stream. Click on the chart, or move the cursor with the slider and mark the spot.',
      goals: ['found-gap', 'found-spike'],
      widget: 'spot',
    },
    {
      kind: 'task',
      title: 'Build a cleaning pipeline',
      body: 'Drag fix cards onto the timeline, or add them with the buttons. Fixes run left to right, and the preview updates as you go. The order matters: try a [[moving average]] before and after removing spikes. [[normalise|Normalising]] changes the scale, not the score.',
      goals: ['cleaned'],
      widget: 'pipeline',
    },
    {
      kind: 'quiz',
      title: 'Check your understanding',
      questions: [
        {
          q: 'Why remove spikes before smoothing?',
          options: ['Smoothing spreads a spike over its neighbours, so it is harder to remove afterwards', 'Spike removal only works on normalised data', 'Smoothing creates new gaps', 'The order makes no difference'],
          answer: 0,
          explain: 'A moving average mixes the spike into the readings around it. In this level, smoothing first leaves far more of the error than removing spikes first.',
          hint: 'Think about what a moving average does to one very large reading and to the readings next to it.',
        },
        {
          q: 'What does normalising by the nominal value do?',
          options: ['Removes noise', 'Puts machines with different nominal levels on one scale, so 1 means nominal', 'Fills gaps', 'Removes the trend'],
          answer: 1,
          explain: 'Dividing by the nominal value changes the scale, not the shape. Foretwin normalises its features this way so one model can cover all nine machines.',
          hint: 'Divide a reading by its machine\'s nominal value: what number does a reading exactly at nominal become?',
        },
        {
          q: 'How was the clean signal known in this level?',
          options: ['The sensor has a noise-free mode', 'Noise, gaps and spikes were added on purpose to a simulated channel, so the version before them is known', 'The isolation forest estimated it', 'It was recorded in a real plant'],
          answer: 1,
          explain: 'In a real plant the clean signal is never known. Adding known problems to a simulated channel is what lets this level score your fixes.',
          hint: 'To score your fixes, the level needs to know what the signal looked like before the problems. Who added those problems?',
        },
      ],
    },
  ],
  recap: [
    'Gaps, spikes and noise are different problems and need different fixes.',
    'Remove spikes before smoothing; a moving average spreads a spike into its neighbours.',
    'Normalising by the nominal value puts machines on one scale without changing the shape of the signal.',
  ],
  hood: {
    method: [
      'The stream is the labeller\'s (M6) vibration from a seeded healthy simulator run. The simulator\'s readings already include its own sensor noise and it does not expose a noise-free signal, so "clean" here means the channel as simulated. This level adds Gaussian noise (8 % of nominal), three gaps and five spikes on top, with a fixed seed.',
      'Fixes: fill gaps by straight lines between neighbours; remove spikes with a Hampel filter (a reading more than 3.5 robust spreads from the median of its 7-reading window is replaced by that median); smooth with a centred 5-reading moving average; normalise by dividing by the nominal vibration.',
      'Score: the root-mean-square error against the clean signal, before and after your pipeline (a missing reading counts as a guess at the mean). The task needs a 91 % reduction.',
      'The live models do not use these fixes. Their features skip missing readings, and a shock guard drops a short transient before the anomaly score.',
    ],
    reference: 'zhong2023',
  },
};
