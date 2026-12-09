/** Glossary for the hover terms in training mode. Short and accurate to what Foretwin does. */
export const GLOSSARY: Record<string, string> = {
  'digital twin': 'A live software model of a physical system, kept in step with it by data. Here the plant itself is simulated.',
  sample: 'One reading of every sensor channel. In Foretwin one sample is one simulated minute.',
  'data link': 'The connection that carries samples from the plant to the twin. If it drops, the twin can only show the last sample it received.',
  stale: 'The twin is showing old data because no new samples have arrived.',
  starved: 'A machine that is fine but has nothing to work on, because the buffer before it is empty.',
  blocked: 'A machine that is fine but cannot pass work on, because the buffer after it is full.',
  window: 'A block of 60 consecutive samples. Features are computed per window, every 5 samples.',
  feature: 'A number summarising a window, such as the mean or the kurtosis of vibration, divided by the machine\'s nominal value.',
  anomaly: 'Behaviour that differs from what healthy machines show. Not every anomaly is a fault.',
  'isolation forest': 'An anomaly detector that splits data with random cuts. Unusual points end up alone after fewer cuts (Liu, Ting and Zhou, 2008).',
  'path length': 'How many random cuts it takes to isolate a point. Shorter on average means more anomalous.',
  threshold: 'The score above which a window counts as anomalous: the 99th percentile of scores on healthy validation windows.',
  precision: 'Of the windows you flagged, the share that really were anomalous.',
  recall: 'Of the windows that really were anomalous, the share you flagged.',
  gap: 'A run of missing readings, for example when a sensor drops out.',
  spike: 'A single reading far from its neighbours, for example from a knock on the sensor.',
  'moving average': 'Each reading replaced by the average of itself and its neighbours. It reduces noise but blurs sharp changes.',
  normalise: 'Divide by a reference, here the machine\'s nominal value, so different machines share one scale.',
  'gradual fault': 'A fault that builds over time, such as wear or a leak, so its trend can give warning.',
  'sudden fault': 'A fault that stops a machine within a few samples, such as a seized bearing or a jam. It gives no trend to predict from.',
  risk: 'The risk model\'s probability that the machine fails within the next 120 samples.',
};

export type GlossaryTerm = keyof typeof GLOSSARY;
