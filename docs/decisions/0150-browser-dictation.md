# ADR-0150: Use the browser's built-in speech recognition for dictation

- **Status:** Proposed
- **Date:** 2026-12-17
- **Deciders:** vishnu72-dev
- **Supersedes:** None. Qualifies [ADR-0068](0068-local-and-self-hosted-only-for-now.md) for dictation only.
- **Superseded by:** None
- **Parameters:** None

## Context

The answer area takes typed text, dictated text and a photo of working ([#180](https://github.com/Mosaic-Labs-Dev/vanilla/issues/180)). [ADR-0068](0068-local-and-self-hosted-only-for-now.md) keeps Vanilla local or self-hosted, with no calls to our own servers. The browser's Web Speech API ([`SpeechRecognition`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)) is the only speech-to-text built into browsers. MDN notes that "on some browsers, speech recognition uses a server-based recognition engine by default" ([MDN source](https://github.com/mdn/content/blob/main/files/en-us/web/api/speechrecognition/index.md)); which browsers do so is not checked here (unverified). The course page offered dictation only where the browser could process speech on the device (`processLocally`), and the answer area had none.

## Decision

Use the browser's built-in speech recognition for dictation, accepting that the browser may send audio to its maker's servers (decided by V on 2026-12-17).

1. A microphone button appears only where the browser has `SpeechRecognition` (or `webkitSpeechRecognition`). Elsewhere there is no button and typing works as before.
2. One line of the interface says that the browser's speech service may send audio to its maker: under the answer area in the shared `mountAnswerInput`, and in the status line while the course page is listening.
3. Listening starts only on a tap and stops on a second tap, an error, or the first result. Recognised words are inserted at the caret for the student to correct before sending. Vanilla never records, stores or sends audio itself.

This is an exception for dictation only. Vanilla still runs no hosted service and calls no servers of its own; any audio goes from the student's browser to the browser's maker, under the browser's own permission prompt.

## Alternatives

- **On-device recognition only:** keeps everything local, but works only where the browser supports `processLocally`.
- **A bundled local speech model:** keeps audio local, but adds a large download and a new dependency; worth revisiting if dictation is used a lot.
- **No dictation:** students rely on their keyboard's or operating system's own dictation.

## Consequences

- Dictation works only in browsers that ship the Web Speech API; elsewhere no button is shown. Which browsers ship it is not checked here (unverified).
- A student who doesn't want audio sent can ignore the button and type.

## Rollback

Revert this ADR's PR. No stored data changes.
