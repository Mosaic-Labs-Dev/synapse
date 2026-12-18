# ADR-0155: Retire ask_question and record_answer; study_next is the one way to study in chat

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** Pending review
- **Supersedes:** None. It changes one sentence of [ADR-0143](0143-chat-study-one-call-per-question.md): "`ask_question` stays for quizzing outside a saved course."
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0143](0143-chat-study-one-call-per-question.md) added `study_next`, which saves the mark for the last answer through the shared practice store before it selects the next item. `ask_question` and `record_answer` only wrote a chat log and never reached the student model, so a learner quizzed with them was not tracked against marks per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)). Two ways to quiz also left the chat model to choose between them.

## Decision

- The MCP server no longer offers `ask_question` or `record_answer`. Server instructions and tool descriptions send "quiz me" to `study_next`. When there is no course they name `list_courses` and, where the server can read a local folder, `build_course`.
- `get_learner_record` and `save_learner_note` stay. Answers and notes saved by the retired tools remain readable: no table or row is deleted, and the core functions that read and write the chat log are unchanged.
- Code marking of multiple-choice and numerical answers continues through `previous.spec` on `study_next` ([ADR-0080](0080-question-spec.md)).

## Consequences

- Quizzing without a saved course is not available in chat; the learner builds a course first.
- [ADR-0092](0092-chat-request-id.md) describes a `requestId` on `ask_question`. With the tool gone it has no chat caller; retry handling for `study_next` stays with [#250](https://github.com/Mosaic-Labs-Dev/vanilla/issues/250).
- The learner record no longer grows from chat quizzes; practice history lives in the practice store.
