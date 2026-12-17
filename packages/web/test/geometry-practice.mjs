// A scripted provider for the local geometry demo only. All questions ask for
// a number, so no paid service or language judgement is needed. Production
// still runs the same generation, validation, marking and persistence paths.
const exercises = [
  {
    prompt: "A rectangle measures 3 cm by 4 cm. What is its area in cm²? Enter a number.",
    answer: 12,
    explanation: "Multiply the side lengths. \\(3 \\times 4 = 12\\) square centimetres.",
  },
  {
    prompt:
      "A box has a base of 6 cm² and a height of 5 cm. What is its volume in cm³? Enter a number.",
    answer: 30,
    explanation: "Multiply base area by height. \\(6 \\times 5 = 30\\) cubic centimetres.",
  },
];

export function geometryProvider() {
  return {
    async complete(request) {
      const input = JSON.parse(request.messages[0].content);
      if (Array.isArray(input)) {
        const exercise = exercises[input[0].label.includes("cuboid") ? 1 : 0];
        return {
          text: JSON.stringify({
            difficulty: 0,
            question: {
              version: 1,
              format: "free-text",
              answerType: "text",
              itemIds: ["target"],
              prompt: exercise.prompt,
              rubric: [{ itemId: "target", marks: 1, criteria: exercise.explanation }],
            },
          }),
        };
      }
      const exercise = exercises.find((q) => q.prompt === input.prompt);
      if (!exercise) throw new Error("Unknown demo question");
      const numeric = input.answer.trim();
      const correct = /^\d+(?:\.\d+)?$/u.test(numeric) && Number(numeric) === exercise.answer;
      return {
        text: JSON.stringify({
          parts: [
            {
              itemId: "target",
              score: correct ? 1 : 0,
              markingConfidence: 1,
              feedback: correct ? "Correct." : exercise.explanation,
            },
          ],
        }),
      };
    },
  };
}
