import type { LevelDef } from '../steps';

export const LEVEL_1: LevelDef = {
  n: 1,
  title: 'Meet the Twin',
  summary: 'Follow the product through the plant, then see what happens when the data stops.',
  steps: [
    {
      kind: 'read',
      title: 'A plant in your browser',
      body: 'This is a [[digital twin]] of a simplified bottling plant: nine machines and eleven connections. Every number comes from a seeded simulator, so all data is simulated. Each [[sample]] is one simulated minute.',
    },
    {
      kind: 'explore',
      title: 'Follow the product',
      body: 'Select each stage the product passes through, in order, from the syrup mixer to the pallet. Click the machines in the scene or use the buttons. Between the pump and the filler, the chiller cools the product in a heat exchanger.',
      goals: ['followed'],
      widget: 'follow',
    },
    {
      kind: 'read',
      title: 'Machines that support the line',
      body: 'Three machines never touch the product. The chiller (M3) cools it, the air compressor (M9) supplies the capper and the case packer, and the conveyor drive (M8) moves the belt under the capper, labeller and packer. If one of them stops, healthy machines can end up [[starved]] or stopped.',
    },
    {
      kind: 'task',
      title: 'Cut the data link',
      body: 'The twin is only as current as its [[data link]]. Switch the link off and watch the twin go [[stale]], then switch it back on.',
      goals: ['link-cut', 'link-restored'],
      widget: 'link',
    },
    {
      kind: 'quiz',
      title: 'Check your understanding',
      questions: [
        {
          q: 'After the transfer pump, which machine does the product reach next?',
          options: ['Chiller', 'Rotary filler', 'Capper', 'Case packer'],
          answer: 1,
          explain: 'The pump sends the product through the heat exchanger to the filler bowl. The chiller cools it on the way, but the product does not flow through the chiller itself.',
          hint: 'Follow the product beads in the scene: after the pump they pass through the heat exchanger and end at the machine that puts product into bottles.',
        },
        {
          q: 'What does the twin show while the data link is cut?',
          options: ['Readings the twin estimates by itself', 'The last readings it received, marked stale', 'Nothing: the scene goes blank', 'Readings from a backup sensor'],
          answer: 1,
          explain: 'With no new samples the twin freezes at the last one it received and shows how long ago that was. The simulated plant keeps running in the meantime.',
          hint: 'Cut the link and watch the readings: does the twin make up new values, or hold on to what it already has?',
        },
        {
          q: "Where does Foretwin's sensor data come from?",
          options: ['A real bottling plant', 'A seeded simulator running in the browser', 'A public dataset of plant recordings', 'Random numbers with no model behind them'],
          answer: 1,
          explain: 'All data comes from a seeded simulator, and the same seed gives the same run. The data interface is built so that a real feed could replace it later.',
          hint: 'The same seed always gives the same run. Think about what kind of source can repeat itself exactly.',
        },
      ],
    },
  ],
  recap: [
    'The product flows from the mixer through the pump, filler, capper and labeller to the case packer.',
    'The chiller, air compressor and conveyor drive support the line without touching the product.',
    'One sample is one simulated minute of every sensor channel.',
    'When the data link drops, the twin freezes at the last sample and says it is stale. It never invents readings.',
  ],
  hood: {
    method: [
      'The simulator is pure, seeded TypeScript (src/sim). Each step computes every machine\'s run state, throughput, buffer fills and four sensor channels: temperature, vibration, pressure and energy.',
      'The twin receives those samples through a data interface. Cutting the link stops delivery; the twin keeps the last sample it received and its time, so it can show how stale it is.',
      'The same code runs headless to generate the training data, so the models learn from exactly the model you see here.',
    ],
    reference: 'errandonea2020',
  },
};
