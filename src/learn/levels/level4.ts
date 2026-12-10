import type { LevelDef } from '../steps';

export const LEVEL_4: LevelDef = {
  n: 4,
  title: 'Predict the Failure',
  summary: 'Read the trend of a real simulated chiller leak, choose when to service it, and see what happened.',
  steps: [
    {
      kind: 'read',
      title: 'Faults that build over time',
      body: 'A [[gradual fault]] builds over time, so its trend can warn you before the machine stops. This is a real seeded run of a chiller refrigerant leak. You see the run up to a decision point; the rest is hidden until you decide.',
    },
    {
      kind: 'explore',
      title: 'Read the trend',
      body: 'Look at the chiller\'s temperature and its pressure, each with its fixed alarm limit. Switch between the two channels.',
      goals: ['viewed-temp', 'viewed-press'],
      widget: 'trend',
    },
    {
      kind: 'task',
      title: 'Choose when to service',
      body: 'Pick a maintenance time with the slider. Servicing early gives up useful life; waiting until after the failure costs an unplanned stop. Then reveal what really happened in this run, with the [[risk]] model\'s own curve.',
      goals: ['decided'],
      widget: 'decide',
    },
    {
      kind: 'read',
      title: 'Why this worked',
      body: 'The chiller\'s temperature climbed and its pressure fell for hours before it failed, so a planned stop was possible. A [[sudden fault]], such as a seized bearing, gives no such trend. For those, what helps is fast detection and diagnosis, not prediction.',
    },
    {
      kind: 'quiz',
      title: 'Check your understanding',
      questions: [
        {
          q: 'Why could this failure be anticipated?',
          options: ['It was a gradual fault: temperature and pressure drifted for hours before the stop', 'Chillers always fail at the same time of day', 'Every fault gives an early warning', 'The fixed alarm fired hours early'],
          answer: 0,
          explain: 'A refrigerant leak builds gradually, so the trend carries a warning. Sudden faults stop the machine abruptly and cannot be predicted this way.',
          hint: 'Look at the chart before the stop: did the readings change all at once, or drift for a long time?',
        },
        {
          q: 'In this run, what did the fixed temperature alarm do before the chiller failed?',
          options: ['It fired well before the failure', 'Its limit was not reached before the chiller failed', 'It fired at the moment of failure', 'There is no fixed alarm on the chiller'],
          answer: 1,
          explain: 'In this run, the smoothed temperature was still below the fixed limit when the chiller failed, while its upward trend was already visible at the decision point. This describes this one run only.',
          hint: 'Compare the smoothed temperature line with the alarm limit, right up to the moment of failure.',
        },
        {
          q: 'What does the risk model estimate?',
          options: ['The exact sample of the failure', 'The probability that the machine fails within the next 120 samples', 'Remaining useful life in hours', 'The cost of a repair'],
          answer: 1,
          explain: 'It is a random forest giving P(failure within the next 120 samples). Time-to-threshold estimates elsewhere in Foretwin are labelled illustrative, not remaining useful life.',
          hint: 'The risk model gives a probability over a fixed horizon, counted in samples.',
        },
      ],
    },
  ],
  recap: [
    'A gradual fault leaves a trend: here the chiller\'s temperature rose and its pressure fell long before it stopped.',
    'Servicing too early gives up useful life; servicing after the failure costs an unplanned stop. The best time is shortly before the failure.',
    'This works because the fault is gradual. Sudden faults cannot be predicted this way; for them, fast detection and diagnosis matter.',
  ],
  hood: {
    method: [
      'The run is the named scenario "chiller refrigerant leak" on a fixed seed, from the same simulator as the live twin. The failure time is the simulator\'s ground truth for that run.',
      'The trend is a 15-sample trailing mean. The alarm limits are the fixed thresholds from config (the baseline the models are compared against). The decision point is where the smoothed temperature is halfway from nominal to its limit.',
      'Cost model, in illustrative cost units (not money): a planned stop costs 20, plus 6 per hour of useful life given up by servicing early; a failure costs 100. Your score is the best possible cost over your cost.',
      'Risk curve: the exported RandomForestClassifier (60 trees, depth 8, balanced class weights) estimating P(failure within the next 120 samples), run on this run\'s samples in the browser.',
    ],
    reference: 'vandinter2022',
  },
};
