# ADR-0146: Keep several courses in the chat app, one record each

- **Status:** Proposed
- **Date:** 2026-12-17
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

A learner often sits several papers, each with its own materials and exam date. The chat app kept one course, the record the web app uses, and refuses to replace it ([ADR-0144](0144-build-the-course-in-chat-by-replay.md)).

## Decision proposed

1. Each course is its own saved record in the data folder, named by a short course name (lower-case letters, digits and hyphens). The web app's record stays the default course.
2. `build_course` takes an optional course name and never replaces a saved course. `list_courses` lists the saved courses.
3. Every study tool takes an optional course name. With one course saved, it is used; with several and no name, the tool lists them so the chat model asks the learner which.
4. Practice history and exam dates are already keyed by a digest of the record, which includes its name, so courses never share history.

## Alternatives

- **One combined course for every paper, with several exam dates** (#175): one plan across papers, but it needs per-exam weights in the selector and one very large build.
- **A "current course" setting:** fewer arguments, but a hidden state the chat model can lose track of between conversations.

## Consequences

Courses are planned separately: time spent on one does not trade off against another. A combined plan can come later with #175.
