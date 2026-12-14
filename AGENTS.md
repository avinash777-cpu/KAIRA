# KAIRA — Agent Rules

## Project
- KAIRA desktop AI assistant (React + Vite + Three.js, frontend in `frontend/`, backend in `backend/`).
- Name is **KAIRA**, never Nemotron/Jarvis.

## Protected (do not change)
- AI Core geometry/particles/colors/activation — monochrome only, no wireframes.
- HUD/answer visuals and animation, including the wave and text entrance — do not restyle.
- `computeHudPlacement` semantics (≥24px Core clearance, bottom-right preference) — do not change; implementation lives in `frontend/src/features/answer-hud/hudLayout.ts`.
- `CoreStateController` public API and its existing `SPEAKING` label/visual behavior.

## Workflow Rules
- Preserve uncommitted changes. No commit/reset/revert/clean/stash.
- Never touch `.env` or `frontend/vite.config.js`.
- No unrelated refactors. No new runtime dependencies (devDependencies only if essential, and say so). The only approved voice dependency is `node-edge-tts@1.2.12` (MIT).
- Don't launch the browser. Keep reports short but COMPLETE (never truncate). Always include root cause with `file:line`.

## Verification (mandatory before saying done)
- Run `npm run verify` (type check, tests and build for both folders).
- Never run bare `npm test` (times out on `.agents/skills` tests).
- Ignore expected "Rate limited" stderr and pre-existing `css-syntax-error` build warning.

## React Rules
- Any `useSyncExternalStore` `getSnapshot` must return a cached, referentially stable value.
- Never mutate state during render.
- Every `ResizeObserver.observe` / `getTotalLength` / `animate` call must be null-guarded.
- Never read a mutable ref during render to drive UI.

## HUD Behavior Spec
- Hidden on load.
- Mounts only after a question is submitted in this session.
- Entry animation → one wire → fixed 380x240 box → ≥24px gap from Core → clear of the mode bar → avoids widget columns when space allows; never jumps across the Core to the left column.
- Exit animation before unmount; a question during exit returns to `open` in place (never remounts, never `closed`).
- One phase source (`useHudPhase`); `HudRoot` owns both the frame and the single wire.

## Voice: TTS-First Plan
- Phase 1 (current): text-to-speech only. The answer text shown in the HUD is the single source of truth; one reply becomes one ordered speech queue. No microphone capture, wake word, or speech recognition yet.
- Voice path: reply → `frontend/src/features/voice/tts` (language detection + speech chunks) → backend `POST /v1/tts` → Edge TTS. Browser `speechSynthesis` is fallback; a silent skip is the last resort.
- Required female voices: `te-IN-ShrutiNeural`, `hi-IN-SwaraNeural`, `en-IN-NeerjaNeural` (en-US female fallback if needed).
- Never log the spoken text or write audio to disk; Edge audio is buffered/streamed in memory.
- Settings persist under `kairaTtsEnabled`; `?tts=off` is a hard session lock. `Ctrl/Cmd+Shift+M` toggles mute.
- The adaptive HUD hold must not run while TTS is `loading`/`speaking`; it starts when speech ends, or at response completion when TTS is disabled or failed. HUD dismissal must never interrupt speech.
- Keep `CoreStateController`'s existing `SPEAKING` label/visual unchanged; do not add a second speaking state.

## Voice Roadmap (wake word APPROVED for Phase 2+)
1. TTS only: speak HUD answers in Telugu, Hindi, English (this phase).
2. Add wake word detection; keep visual and spoken answers aligned.
3. Add microphone capture and speech recognition.
4. Add barge-in / interrupt handling and full voice conversation flow.
5. Polish latency, fallback behavior, and cross-browser coverage.

## Tests Rule
- Integration tests must use the real `CoreStateController` and real components, not `mounted={true}` or mock the visibility path.