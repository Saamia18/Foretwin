import type { LevelDef } from '../steps';

export const LEVEL_6: LevelDef = {
  n: 6,
  title: 'Trace the Cascade',
  summary: 'An assessment case: read a multi-machine incident, name the root cause, choose an action and be scored on the outcome.',
  steps: [
    {
      kind: 'read',
      title: 'One fault, many stops',
      body: 'In a [[cascade]], one machine\'s problem spreads: machines downstream are [[starved]], machines upstream are [[blocked]], and machines on a shared supply lose it. The [[root cause]] is not always the first machine you see stop. This case is a real seeded run, and the clock keeps running while you decide.',
    },
    {
      kind: 'explore',
      title: 'Read the incident',
      body: 'Read the board: each machine\'s run state when the case opened and its alert level. The case clock has started.',
      goals: ['read-board'],
      widget: 'board',
    },
    {
      kind: 'task',
      title: 'Name the root cause',
      body: 'Which machine started this? After one attempt, the Likely root cause card becomes available as a hint.',
      goals: ['named'],
      widget: 'root',
    },
    {
      kind: 'task',
      title: 'Choose an action',
      body: 'Pick one action. It is scored on the bottles packed over the next two hours, from forward runs of the simulator on the same seed, and on how quickly you decided.',
      goals: ['acted'],
      widget: 'respond',
    },
    {
      kind: 'quiz',
      title: 'Check your understanding',
      questions: [
        {
          q: 'In this run, why did the capper and packer trip?',
          options: ['Each had its own mechanical fault', 'They lost compressed air from the compressor', 'The labeller blocked them', 'The chiller warmed the product'],
          answer: 1,
          explain: 'Both are fed compressed air by the compressor. Its air leak cut the supply, so both tripped while the compressor itself was still running.',
          hint: 'The two machines that tripped share one utility supply. Which machine provides it?',
        },
        {
          q: 'In this run, what happened over the next two hours if nobody acted?',
          options: ['The line recovered by itself', 'The compressor failed and the line packed no bottles', 'Only the labeller stopped', 'Output fell by a small amount'],
          answer: 1,
          explain: 'The forward run with no action shows the compressor failing soon after the case opened, with no bottles packed over the two hours.',
          hint: 'Look at the forward run for carrying on with no action.',
        },
        {
          q: 'What does the Likely root cause card use to rank machines?',
          options: ['The simulator\'s hidden fault labels', 'The plant graph, run states, alert levels and when each began', 'Only which machine stopped first', 'The energy tariff'],
          answer: 1,
          explain: 'It works only from what an operator can observe: how the machines are connected, their run states and alerts, and the order things happened. It never reads the simulator\'s labels.',
          hint: 'The card only uses what an operator could see on screen, not anything hidden inside the simulator.',
        },
      ],
    },
  ],
  recap: [
    'In this run, the capper and packer tripped first, but the root cause was the compressor\'s air leak on their shared supply.',
    'Repairing the root cause quickly kept the most bottles; every sample of delay cost output, and repairing the wrong machine saved nothing.',
    'Your score came from forward runs of the simulator on the same seed, not from a fixed answer key alone.',
  ],
  hood: {
    method: [
      'The case is the named scenario "compressor air leak" on a fixed seed. It opens two samples after two or more machines first stop running. The root cause is the scenario\'s ground truth, shown only after you answer.',
      'The case clock advances one sim-minute every 2 real seconds from when the board opens. Until you decide, the line carries on.',
      'Each action is a forward run of the simulator from the moment you decided, over two hours from when the case opened: repair = stop the machine for 30 samples, then repair it (as in the What-If Lab); slow = line speed 70 %; carry on = do nothing.',
      'Score out of 100: root cause 30 on the first try or 15 on the second; action 50 times (your bottles minus doing nothing) divided by (the best action\'s bottles minus doing nothing) at your response time; speed 20, falling to 0 at 60 samples. 60 passes.',
      'The hint is the twin\'s Likely root cause ranking (plant graph, run states, alert levels and onset order). If the ML models are not available it uses run states only.',
    ],
    reference: 'errandonea2020',
  },
};
