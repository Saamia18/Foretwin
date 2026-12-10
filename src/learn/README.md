# src/learn

Training mode: level definitions, quiz data, the step engine and the progress store. Content is data, kept short and accurate.

- `levels.ts`: the six level titles (step content not built yet).
- `progressRules.ts`: ranks, eight badges and the daily streak (pure, tested); `progress.ts` persists them.
- `shift/`: the Shift Manager assessment: a seeded shift on the same simulator (`engine.ts`) and its scoring (`scoring.ts`).
- `steps.ts`: the step engine (read, explore, task, quiz; each question has a hint, and Show answer locks it and scores it as not correct); `levelRuns.ts` persists where each level is up to, including hints used and answers shown (older saves load with these empty).
- `levels/`: level data (`level1.ts`, `level3.ts`), Level 1's follow-the-product rule and Level 3's windows, random-cut isolation and precision/recall.
- `trail.ts`: trail-map node status; `terms.ts`: [[term]] glossary markup (definitions in src/content/glossary.ts).
