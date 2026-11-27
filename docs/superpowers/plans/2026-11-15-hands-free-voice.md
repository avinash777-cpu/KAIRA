# Hands-Free Voice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the old voice widget with fully hands-free voice: wake word "Hey KAIRA" (on-device Vosk), auto language detection via Whisper STT, reply in detected language (spoken native script, displayed as romanized for Hindi/Telugu), fallback to Web Speech when no STT key.

**Architecture:** 
1. Remove VoiceStatusPanel widget and all its UI/state code
2. Show voice state (SLEEPING/LISTENING/PROCESSING/SPEAKING/FOLLOW-UP/PAUSED) in TopBar's existing Core label
3. Start Vosk wake engine on load (not waiting for gesture), with getUserMedia fallback on first click
4. After wake, capture utterance → send to new `/api/stt` → Whisper auto-detects language → reply streams with `|||` separator for hi/te
5. Frontend parses `|||` lines: native part → TTS, romanized part → display
6. Add `?voiceDebug=1` diagnostic panel and `window.__kairaVoice` API

**Tech Stack:** Vosk WASM (on-device wake), node-edge-tts (TTS), Whisper-compatible STT API (Groq whisper-large-v3 recommended), Web Speech API fallback, existing React/Vite/Three.js stack

**Spec:** This plan implements the requirements in the user's prompt.

## Global Constraints

- Name is **KAIRA**, never Nemotron/Jarvis
- AI Core geometry/particles/colors/activation — monochrome only, no wireframes (protected)
- HUD/answer visuals and animation — do not restyle (protected)
- `computeHudPlacement` semantics — do not change (protected)
- `CoreStateController` public API and existing `SPEAKING` label/visual behavior — unchanged (protected)
- Preserve uncommitted changes. No commit/reset/revert/clean/stash
- Never touch `.env` or `vite.config.js`
- No new runtime dependencies (devDependencies only if essential). Only approved voice dependency: `node-edge-tts@1.2.12`
- Run `npm run verify` at the end (runs `tsc --noEmit && vitest run src && vite build`)
- Any `useSyncExternalStore` `getSnapshot` must return cached, referentially stable value
- Never mutate state during render
- Every `ResizeObserver.observe` / `getTotalLength` / `animate` call must be null-guarded
- Never read a mutable ref during render to drive UI

## Review Focus

1. **Wake word never fires** — Vosk model fails to load or mic permission denied; must show clear error in debug panel and fall back gracefully
2. **Language detection wrong** — Short utterances misdetected; script cross-check must override; fallback to previous language must work
3. **STT provider unavailable** — Missing API key must not crash; Web Speech fallback must activate with clear console message
4. **TTS/display mismatch** — `|||` parser must handle split chunks, missing separators, English lines; never show native script in UI
5. **AudioContext suspended** — First click must resume it and start mic; "click once to activate audio" hint must appear only when suspended

---

### Task 1: Remove VoiceStatusPanel widget and clean up App.jsx

**Files:**
- Modify: `src/App.jsx:652-716` (remove VoiceStatusPanel component)
- Modify: `src/App.jsx:1081` (remove VoiceStatusPanel from render)
- Modify: `src/App.jsx:235` (remove `voice` from LeftNav)
- Modify: `src/App.jsx:254` (remove `isListening` from LeftNav)
- Modify: `src/App.jsx:285-290` (remove voice-dot from LeftNav)

**Interfaces:**
- Consumes: `useVoiceSession` hook (will be repurposed for state only)
- Produces: Clean App.jsx without old widget

- [ ] **Step 1: Write failing test** - Extend appSmoke test to verify VoiceStatusPanel is gone
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Remove VoiceStatusPanel component and references**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 2: Show voice state in TopBar Core label

**Files:**
- Modify: `src/App.jsx:134-231` (TopBar component)
- Modify: `src/App.jsx:227` (replace `aiState` with voice state)

**Interfaces:**
- Consumes: `useVoiceSession()` for voice state, `useAppState()` for aiState
- Produces: TopBar showing voice state in the Core label position

- [ ] **Step 1: Write failing test** - Test that TopBar shows voice state
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Update TopBar to display voice state instead of aiState**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 3: Start Vosk wake engine on app load (early mic initialization)

**Files:**
- Modify: `src/voice/session/VoiceSession.ts:136-158` (arm() and installGestureArm())
- Modify: `src/voice/session/sessionStore.ts:26-38` (createVoiceSession)
- Modify: `src/App.jsx:934-949` (App component initialization)

**Interfaces:**
- Consumes: `VoskWakeWordEngine` (existing)
- Produces: Voice session that starts wake engine on load, resumes AudioContext on first gesture

- [ ] **Step 1: Write failing test** - Test that wake engine starts without gesture
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Modify VoiceSession to call startWake() in constructor when enabled/armed**
- [ ] **Step 4: Add getUserMedia call on first click/keypress as fallback**
- [ ] **Step 5: Resume AudioContext on first user gesture**
- [ ] **Step 6: Run test to verify it passes**
- [ ] **Step 7: Commit**

---

### Task 4: Update wake word variants in Vosk engine

**Files:**
- Modify: `src/voice/wake/voskWakeWord.ts:30-45` (WAKE_VARIANTS and FUZZY_WAKE)

**Interfaces:**
- Consumes: Existing VoskWakeWordEngine
- Produces: Updated wake word matching for "kaira", "hey kaira", "hi kaira", "a kaira", "kyra", "kira", "kara", "hey kyra", "hey kira", "hey kara"

- [ ] **Step 1: Write failing test** - Test wake word variants
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Update WAKE_VARIANTS and FUZZY_WAKE regex**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 5: Create STT backend route `/api/stt` with Whisper integration

**Files:**
- Create: `src/backend/sttService.ts` (new STT service)
- Modify: `src/backend/server.ts` (add POST /v1/stt route)
- Modify: `src/backend/types.ts` (add STT types if needed)

**Interfaces:**
- Consumes: Whisper-compatible API (Groq whisper-large-v3 recommended), env vars for provider URL/key
- Produces: `/v1/stt` endpoint accepting audio blob, returning `{text, language}`

- [ ] **Step 1: Write failing test** - Test STT endpoint with mock provider
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Create SttService class with synthesize/transcribe method**
- [ ] **Step 4: Add POST /v1/stt route to server.ts**
- [ ] **Step 3: Document required env vars (GROQ_API_KEY or similar)**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 6: Frontend STT integration — send utterance to `/api/stt` after wake

**Files:**
- Modify: `src/voice/session/VoiceSession.ts` (replace WebSpeechCommandRecognizer with STT flow)
- Modify: `src/voice/session/commandRecognizer.ts` (replace or extend)
- Create: `src/voice/stt/sttClient.ts` (new STT client)

**Interfaces:**
- Consumes: `/v1/stt` endpoint, audio blob from mic
- Produces: `{text, language}` from STT, language auto-detection

- [ ] **Step 1: Write failing test** - Test STT client sends audio and receives language
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Create sttClient.ts with transcribe(audioBlob) function**
- [ ] **Step 4: Modify VoiceSession to capture audio after wake and call STT**
- [ ] **Step 5: Implement silence detection (max 15s) for utterance capture**
- [ ] **Step 6: Run test to verify it passes**
- [ ] **Step 7: Commit**

---

### Task 7: Language auto-detection logic with script cross-check and fallback

**Files:**
- Modify: `src/shared/language.ts` (add detection logic)
- Create: `src/voice/stt/languageSelect.ts` (language selection logic)

**Interfaces:**
- Consumes: STT result `{text, language}`, previous turn language
- Produces: Final detected language (en/hi/te) with script cross-check

- [ ] **Step 1: Write failing test** - Unit test for language selection (script cross-check, short utterance rule, fallback)
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement language selection logic**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

---

### Task 8: Backend system prompt and response format for `|||` separator

**Files:**
- Modify: `src/backend/responseService.ts` (update KAIRA_SYSTEM_PROMPT and buildKairaSystemPrompt)

**Interfaces:**
- Consumes: Detected language from frontend
- Produces: System prompt instructing model to reply with `|||` format for hi/te

- [ ] **Step 1: Write failing test** - Test system prompt includes format instructions
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Update KAIRA_SYSTEM_PROMPT with format instructions for hi/te**
- [ ] **Step 4: Pass detected language to provider via clientContext**
- [ ] **Step 5: Run test to verify it passes**
- [ ] **Step 6: Commit**

---

### Task 9: Frontend `|||` parser for streaming response

**Files:**
- Modify: `src/services/assistant.ts` (parse streaming response)
- Create: `src/voice/tts/streamParser.ts` (new parser)

**Interfaces:**
- Consumes: SSE stream with `response_chunk` deltas
- Produces: Parsed native parts (for TTS) and display parts (romanized for hi/te, same for en)

- [ ] **Step 1: Write failing test** - Unit test for `|||` parser (normal, missing separator, split chunks, English)
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement streaming parser that buffers lines and splits on `|||`**
- [ ] **Step 4: Send native part to TTS sentence-by-sentence, display romanized part**
- [ ] **Step 5: Handle missing separator (display as-is, speak as-is)**
- [ ] **Step 6: Run test to verify it passes**
- [ ] **Step 7: Commit**

---

### Task 10: Web Speech fallback when no STT key

**Files:**
- Modify: `src/voice/session/commandRecognizer.ts` (add fallback mode)
- Modify: `src/voice/session/VoiceSession.ts` (use fallback when STT unavailable)

**Interfaces:**
- Consumes: Last detected language, Web Speech API
- Produces: Recognition with fixed language (no auto-detect), clear console message

- [ ] **Step 1: Write failing test** - Test fallback mode activates without STT key
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Add fallback detection and Web Speech recognizer with fixed lang**
- [ ] **Step 4: Log "fallback mode: language auto-detect disabled"**
- [ ] **Step 5: Run test to verify it passes**
- [ ] **Step 6: Commit**

---

### Task 11: Diagnostics panel `?voiceDebug=1` and `window.__kairaVoice` API

**Files:**
- Create: `src/voice/debug/VoiceDebugPanel.tsx` (new debug panel)
- Modify: `src/App.jsx` (conditionally render debug panel)
- Modify: `src/voice/session/VoiceSession.ts` (expose getState, simulateWake, pause)
- Modify: `src/voice/wake/voskWakeWord.ts` (expose model load status)

**Interfaces:**
- Consumes: Voice session state, Vosk model status, STT mode, last errors
- Produces: Debug panel, `window.__kairaVoice` API

- [ ] **Step 1: Write failing test** - Test debug panel renders with `?voiceDebug=1`
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Create VoiceDebugPanel component**
- [ ] **Step 4: Add to App.jsx with query param check**
- [ ] **Step 5: Expose window.__kairaVoice with getState, simulateWake, pause**
- [ ] **Step 6: Keep Ctrl+Space, Ctrl+Shift+V, Ctrl+Shift+M shortcuts**
- [ ] **Step 7: Run test to verify it passes**
- [ ] **Step 8: Commit**

---

### Task 12: Update tests - extend appSmoke and add language selection unit test

**Files:**
- Modify: `src/__tests__/appSmoke.test.tsx` (verify no VoiceStatusPanel, no crash)
- Create: `src/voice/stt/__tests__/languageSelect.test.ts` (language selection logic)
- Create: `src/voice/tts/__tests__/streamParser.test.ts` (||| parser)

**Interfaces:**
- Consumes: All above implementations
- Produces: Passing test suite

- [ ] **Step 1: Write failing tests** - All new test cases
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Implement test helpers and assertions**
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Run `npm run verify`**
- [ ] **Step 6: Commit**

---

### Task 13: Clean up unused code and verify build

**Files:**
- Remove: Any unused imports in modified files
- Check: No dead code, no duplicated logic

**Interfaces:**
- Consumes: All previous tasks
- Produces: Clean codebase passing `npm run verify`

- [ ] **Step 1: Run `npm run verify`**
- [ ] **Step 2: Fix any typecheck/lint/build errors**
- [ ] **Step 3: Verify app runs without errors**
- [ ] **Step 4: Final report**

---

## Required Environment Variables

The user must add these to `.env` (not touched by this plan):

```
# For Whisper STT (recommended: Groq free tier)
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxx
# OR any OpenAI-compatible Whisper endpoint:
# WHISPER_API_URL=https://api.groq.com/openai/v1/audio/transcriptions
# WHISPER_API_KEY=...
```

**Suggested free-tier provider:** Groq `whisper-large-v3` at `https://api.groq.com/openai/v1/audio/transcriptions` — free tier available, OpenAI-compatible API.

---

## How to Test

1. Start backend: `npm run backend` (or `node src/backend/server.ts`)
2. Start frontend: `npm run dev`
3. Open `http://localhost:5173?voiceDebug=1`
4. Click anywhere to activate audio (if AudioContext suspended)
5. Say "Hey KAIRA" → should wake, show LISTENING in TopBar
6. Speak in English/Hindi/Telugu → should detect language, reply in same language
7. Switch language next utterance → should switch automatically
8. Check debug panel for: mic active, Vosk loaded, voice state, detected language, STT mode
9. Run `npm run verify` to confirm all tests pass