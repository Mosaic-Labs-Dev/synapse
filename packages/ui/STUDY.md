# Learner screens

The shared UI owns the paper frame, welcome artwork slot, menu, answer area and navigation styles. Each adapter supplies the content and handles feedback. Keep the controls outside the question region so a screen change can preserve focus and sound preferences. The presentation layer does not select questions, submit course material or score answers.

[ADR-0064](../../docs/decisions/0064-share-everything-thin-platform-adapters.md) places shared screens here. [ADR-0068](../../docs/decisions/0068-local-and-self-hosted-only-for-now.md) keeps the assets local.
