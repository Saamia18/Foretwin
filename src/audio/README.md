# src/audio

The Web Audio engine. All sound is synthesised at runtime, no audio files.

- `mix.ts`: pure rules (pitch, gain curves, pan, audible-machine choice, rate limits, alarm timing). Unit-tested.
- `settings.ts`: volume, sound on/off and the separate Alarms mute, persisted in localStorage.
- `engine.ts`: the AudioContext (created on the first user gesture), buses, master gain, limiter, tab-hidden fade.
- `sfx.ts`: one-shots: UI sounds, glass clinks, pneumatic puff, alarm chime, relay clicks.
- `plant.ts` + `usePlantAudio.ts`: ambient tone, conveyor rumble, machine hums (focused + 3 nearest), process sounds and alarms, all driven by simulator state. Mounted on every 3D page (Twin, Level 1, Shift Manager, What-If Lab, Energy replay), each with its own scene source.
- Unlock: every click, tap or key retries until the AudioContext is running (a touch pointerdown alone is not allowed to start audio); the "Tap to enable sound" hint stays until it is.

UI hooks for training mode: `ui.success()`, `ui.wrong()`, `ui.levelComplete()`.
