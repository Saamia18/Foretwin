import type { LevelDef } from '../steps';

export const LEVEL_3: LevelDef = {
  n: 3,
  title: 'Spot the Anomaly',
  summary: 'See how an isolation forest separates unusual windows, then try flagging them yourself.',
  steps: [
    {
      kind: 'read',
      title: 'What counts as an anomaly',
      body: 'An [[anomaly]] is behaviour unlike what healthy machines show. Foretwin looks at [[window|windows]] of 60 samples and summarises each one with [[feature|features]], such as the mean temperature or the kurtosis of vibration.',
    },
    {
      kind: 'explore',
      title: 'The window cloud',
      body: 'Each dot is one window from the labeller (M6), placed by three features. Turn the cloud with the slider and select a dot to see its values. Healthy windows sit close together.',
      goals: ['cloud-point'],
      widget: 'cloud',
    },
    {
      kind: 'task',
      title: 'Isolate a point',
      body: 'An [[isolation forest]] splits the data with random cuts. Isolate one outlying window and one from the dense middle, cut by cut, and compare their [[path length|path lengths]].',
      goals: ['isolated-outlier', 'isolated-dense'],
      widget: 'isolate',
    },
    {
      kind: 'task',
      title: 'Spot them yourself',
      body: 'Thirty windows arrive, one per second. Flag the ones you think are anomalous. You are scored on [[precision]] and [[recall]] against the simulator\'s ground truth, next to the model\'s own result.',
      goals: ['round-done'],
      widget: 'round',
    },
    {
      kind: 'quiz',
      title: 'Check your understanding',
      questions: [
        {
          q: 'Why does an isolation forest give unusual windows a higher score?',
          options: ['They take fewer random cuts to isolate, on average', 'Their feature values are larger', 'They were labelled as faults during training', 'They occur less often in time'],
          answer: 0,
          explain: 'Random cuts separate points in sparse regions quickly, so their average path length is short. The score s = 2^(−E[h]/c) rises as the path gets shorter.',
          hint: 'Picture making random cuts: a point far from the crowd gets separated after only a few of them.',
        },
        {
          q: "Which windows was Foretwin's anomaly model trained on?",
          options: ['Healthy and faulty windows, with labels', 'Healthy windows only', 'Faulty windows only', 'Windows recorded in a real plant'],
          answer: 1,
          explain: 'It learns what healthy looks like from healthy windows only. A machine that is merely starved or blocked counts as healthy, because it is behaving normally.',
          hint: 'The model learns what normal looks like. Remember that a starved or blocked machine is behaving normally.',
        },
        {
          q: 'How is the alert threshold chosen?',
          options: ['Fixed at a score of 0.5', 'The 99th percentile of scores on healthy validation windows', 'Tuned until every fault in the test runs is caught', 'Set by the operator on the day'],
          answer: 1,
          explain: 'About 1 in 100 healthy validation windows scores above the 99th percentile, which keeps false alarms bounded. It is set before the test runs are used.',
          hint: 'The threshold is set so that only about 1 in 100 normal windows would cross it.',
        },
      ],
    },
  ],
  recap: [
    'A window is 60 samples, summarised by features divided by the machine\'s nominal values.',
    'An isolation forest isolates unusual windows in fewer random cuts; a shorter average path means a higher score.',
    'Precision is how many of your flags were right; recall is how many of the anomalies you caught.',
  ],
  hood: {
    method: [
      'Model: IsolationForest(n_estimators=100, max_samples=256, random_state=42) in scikit-learn, trained on healthy windows only and exported to JSON. The browser walks the same trees; a parity test checks the scores agree to within 1e-6.',
      'Score: s = 2^(−E[h]/c(n)), where E[h] is the mean path length over the trees and c(n) is the average path length of an unsuccessful search in a binary tree of n points.',
      'Threshold: the 99th percentile of scores on healthy validation windows, per machine type and running or idle regime. The live twin also needs the alert to persist before raising it.',
      'This level cuts only three features with one random tree at a time; the real model uses every feature listed in anomaly.json and 100 trees.',
    ],
    reference: 'liu2008',
  },
};
