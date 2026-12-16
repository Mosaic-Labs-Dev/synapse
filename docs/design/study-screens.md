# Study screens

Mockups of the screens used while studying. See [the status of these drafts](README.md). The kinds of question are listed in [Testing and teaching formats](formats.md).

## Worded question

![A quantum mechanics question with typeset maths and a mark allocation, above an answer box with microphone and camera buttons](images/question-worded.jpg)

The question can include an image or diagram where needed. The student can type, speak or photograph an answer.

## Multiple choice

A question with a short list of options, centred on the page. The student marks one with a cross. There is no mockup here yet.

## Drawing question

A question that asks for a graph or diagram, above a box with microphone and camera buttons. The student photographs their drawing, or, if they can't, describes it in great detail. There is no mockup here yet.

## Telling the tutor what to change

![The logo expanded into a "What would you like to change?" box above a question](images/instructions-flyout.jpg)

Clicking the logo opens a box where the student says what they want to change, in their own words. [The walkthrough](onboarding.md#4-walkthrough) gives examples.

## Open questions

- "Remove this question from my learning" may amount to editing the map, which [ADR-0020](../decisions/0020-no-student-map-editing.md) rules out, including by typing to the chatbot. Supporting it needs either a narrower meaning or a new decision record.
- No decision record covers how a student's requests, such as moving on or repeating a question, change what the [selector](../decisions/0051-score-by-change-in-exam-day-marks.md) picks.
- [ADR-0066](../decisions/0066-prior-learning-gain-per-format.md) describes drawing questions as drawn on paper with a self-check. The mockup has the student submit a photo or a description instead.
- No decision record covers answering by voice or photo yet.
- Whether chat appears on the study screen is still to be decided ([#124](https://github.com/Mosaic-Labs-Dev/vanilla/issues/124)).
