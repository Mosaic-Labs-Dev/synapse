# Onboarding

## Current proposal

[ADR-0132](../decisions/0132-minimal-first-run.md) proposes three screens.

1. Show the large Vanilla mark beside **hi.** Fade to the next screen. Keep the greeting readable without motion.
2. **tell us about yourself, it’s okay to ramble.** One optional field with a microphone and **Next**. Expand downwards as the learner types.
3. **drop content**. Offer a file picker as well as drag and drop. Show a small page with a filename for each selection. End the introduction here.

A faint line encloses the page. After the greeting, put a small mark in the upper left corner. It opens the [feedback and sound controls](study-screens.md#telling-the-tutor-what-to-change). Closing it hides both. A selected PDF can appear before processing. Its icon confirms selection only.

Keep the screen usable without sound, motion or a pointer. No date, course questionnaire, tier picker or walkthrough in this sequence. Keep unresolved permissions and course review separate. The [decision on timing](https://github.com/Mosaic-Labs-Dev/vanilla/issues/599) remains open. The current app still uses its existing upload and review flow.

## Earlier drafts

The mockups below preserve the earlier exploration. See [the status of these drafts](README.md).

### 1. Welcome

![Welcome screen: the Vanilla logo beside a large "hi.", with a "Sound on" control in the top-right corner](images/onboarding-welcome.jpg)

### 2. About you

![A single text box with a microphone button under "tell us about yourself, it's okay to ramble.", followed by prompts about what, where and how the student studies](images/onboarding-about-you.jpg)

The student answers in their own words, by typing or speaking.

### 3. Add course material

![A drop area holding three lecture PDFs, under which the student is asked to add all the course content they have](images/onboarding-add-content.jpg)

Lectures, tutorials, past papers, the module syllabus, handwritten notes: everything the student has.

### 4. Walkthrough

![An arrow pointing to the logo with "Click on the vanilla logo to access everything else", above "Organising your material, while we wait, lets do a tour."](images/onboarding-walkthrough.jpg)

While the material is being processed, a walkthrough highlights the app's key features: what it does and the ideas behind it.

It should show that clicking the logo lets the student say how they feel about their progress, and make clear what they can ask for. Emphasise examples, such as:

- "Let's move on from this topic."
- "Can we rep this question a few times more?"
- "I don't know the equations from this question, everything else seems fine."
- "Remove this question from my learning, it is already on the formula sheet."

### Open questions in the earlier drafts

- The mockups don't show the lesson richness question ([ADR-0033](../decisions/0033-onboarding-lesson-richness.md)), the quality and cost tier picker used with an API key ([ADR-0067](../decisions/0067-model-quality-cost-picker.md)), the optional exam date ([ADR-0045](../decisions/0045-exam-date-optional.md)) or the placement diagnostic ([ADR-0012](../decisions/0012-placement-diagnostic.md)). Where each fits in this flow is undecided.
- Voice input and audio settings remain unresolved. The [current proposal](../decisions/0132-minimal-first-run.md) keeps both optional.
