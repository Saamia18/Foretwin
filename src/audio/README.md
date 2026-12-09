# src/audio

The Web Audio engine. All sound is synthesised at runtime, no audio files.

- `mix.ts`: pure rules (pitch, gain curves, pan, audible-machine choice, rate limits, alarm timing). Unit-tested.
- `settings.ts`: volume, sound on/off and the separate Alarms mute, persisted in localStorage.
- `engine.ts`: the AudioContext (created on the first user gesture), buses, master gain, limiter, tab-hidden fade.
- `sfx.ts`: one-shots: UI sounds, glass clinks, pneumatic puff, alarm chime, relay clicks.
- `plant.ts` + `usePlantAudio.ts`: ambient tone, conveyor rumble, machine hums (focused + 3 nearest), process sounds and alarms, all driven by simulator state.

UI hooks for training mode: `ui.success()`, `ui.wrong()`, `ui.levelComplete()`.
