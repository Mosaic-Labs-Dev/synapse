// Scripted replies for the synthetic, offline geometry course. All checks
// retain the same one-mark, zero-logit fixture as the original two problems.
const areaRule = "The area of a rectangle is its length times its width.";
const questions = {
  worded: {
    prompt: "A rectangle measures 3 cm by 4 cm. What is its area in cm²?",
    criteria: "12, with or without square centimetres.",
    feedback: areaRule,
    accepts: (s) =>
      /^(?:(?:the )?area is )?0*12(?:\.0+)? ?(?:(?:square|sq\.?) ?cm|cm ?(?:²|\^?2|squared))?$/u.test(
        s,
      ),
  },
  open: {
    prompt:
      "A box has a base area of 6 cm² and a height of 5 cm. How would you find its volume in cm³?",
    criteria: "Multiply 6 by 5, or give 30 with or without cubic centimetres.",
    feedback: "Multiply the base area by the height. Five layers of 6 cm³ give 30 cm³.",
    accepts: (s) => {
      const result =
        /^(?:(?:the )?volume is )?0*30(?:\.0+)? ?(?:(?:cubic|cu\.?) ?cm|cm ?(?:³|\^?3|cubed))?$/u;
      if (result.test(s)) return true;
      const [calculation, total, ...extra] = s.split(/ ?(?:=|gives|equals|is|to get) ?/u);
      const factors = calculation.replace(/^multiply /u, "").split(/ ?(?:×|x|\*|times|by) ?/u);
      const product =
        factors.length === 2 &&
        factors.some((f) => /^5(?: ?cm)?$/u.test(f)) &&
        factors.some((f) => /^6(?: ?cm(?:²|\^?2))?$/u.test(f));
      return product && !extra.length && (total === undefined || result.test(total));
    },
  },
  drawing: {
    prompt: "Sketch a rectangle made of 12 unit squares. Describe your grid in rows and columns.",
    criteria: "Two positive whole numbers of rows and columns with product 12.",
    feedback: "Try three rows of four squares. Together they cover 12 square units.",
    accepts: (s) => {
      const grid =
        /^(?:a rectangle with )?(\d+)(?: rows?)? ?(?:×|x|by|of|,|and) ?(\d+)(?: (?:columns?|(?:unit )?squares?))?$/u.exec(
          s,
        );
      return grid && Number(grid[1]) * Number(grid[2]) === 12;
    },
  },
  choice: {
    prompt: "A cuboid has a base area of 8 cm² and a height of 3 cm. What is its volume?",
    options: ["11 cm³", "24 cm³", "8 cm³"],
    correctOption: 1,
    distractors: [
      "Adding the height to the base area mixes length and area.",
      "",
      "Counting just the bottom layer leaves out the other two layers.",
    ],
    criteria: "Multiply 8 cm² by 3 cm to get 24 cm³.",
  },
  memory: {
    prompt: "What is the formula for the area of a rectangle?",
    tag: "memorisation",
    criteria: "Length multiplied by width, in words or symbols.",
    feedback: areaRule,
    accepts: (s) => {
      const formula = s
        .replace(/^(?:(?:the )?area(?: of a rectangle)?|a) ?(?:=|is|equals) ?/u, "")
        .replace(/^multiply /u, "")
        .replace(/(?:its |the )?length/gu, "l")
        .replace(/(?:its |the )?width/gu, "w")
        .replace(/(?<=[lw]) ?(?:×|x|\*|·|times|multiplied by|by) ?(?=[lw])/u, "");
      return formula === "lw" || formula === "wl";
    },
  },
};

const path = (...points) => ({ points });
const lessons = {
  text: {
    prompt:
      "Picture a box filled with 1 cm cubes. The base area in cm² tells you how many cubes fit in one layer. The height in cm tells you how many layers to stack.",
  },
  image: {
    prompt:
      "Each square covers 1 cm². Two rows of four squares give this rectangle an area of 8 cm².",
    visual: {
      type: "shape",
      alt: "A rectangle split into two rows and four columns of equal squares.",
      paths: [
        path([0, 0], [4, 0], [4, 2], [0, 2], [0, 0]),
        path([0, 1], [4, 1]),
        ...[1, 2, 3].map((x) => path([x, 0], [x, 2])),
      ],
    },
  },
  video: {
    prompt:
      "This box has a base area of 12 cm². Each 1 cm layer adds 12 cm³. Three layers hold 36 cm³.",
    visual: {
      type: "shape",
      alt: "Three layers stack up to form a box 6 cm long, 2 cm wide and 3 cm high.",
      paths: [
        path([0, 0], [6, 0], [7.5, 0.75]),
        ...[0, 1, 2].flatMap((y) => [
          path([0, y], [0, y + 1], [6, y + 1], [7.5, y + 1.75], [7.5, y + 0.75]),
          path([6, y], [6, y + 1]),
        ]),
        path([0, 3], [1.5, 3.75], [7.5, 3.75]),
      ],
    },
  },
  worked: {
    prompt:
      "A rectangular label is 7 cm long and 2 cm wide. Multiply the side lengths to find its area. \\[A = 7\\,\\mathrm{cm} \\times 2\\,\\mathrm{cm} = 14\\,\\mathrm{cm}^2\\]",
  },
};

const checks = { text: "open", image: "drawing", video: "choice", worked: "memory" };
const sequence = ["worded", ...Object.keys(checks)];

function requestedKind({ instruction, turn, previous }, volume) {
  const request = instruction.toLowerCase();
  const current = previous?.target === volume.key ? "open" : "worded";
  const topic = /\b(?:volume|cuboids?|box|boxes)\b/u.test(request)
    ? "open"
    : /\b(?:area|rectangles?)\b/u.test(request)
      ? "worded"
      : undefined;

  if (previous && /\b(?:repeat|again|retry)\b/u.test(request)) return previous.kind;
  if (/\b(?:move on|skip|next topic|something else)\b/u.test(request))
    return topic ?? (current === "open" ? "worded" : "open");
  if (/\b(?:worked|example)\b/u.test(request)) return "worked";
  if (/\b(?:image|diagram|picture)\b/u.test(request)) return "image";
  if (/\b(?:animation|animate|video)\b/u.test(request)) return "video";
  if (/\btext\b/u.test(request)) return "text";
  if (/\b(?:teach|explain|lesson)\b/u.test(request))
    return (topic ?? current) === "open" ? "text" : "image";
  if (/\b(?:choice|mcq)\b/u.test(request)) return "choice";
  if (/\b(?:draw|drawing|sketch)\b/u.test(request)) return "drawing";
  if (/\b(?:memory|memorisation|flashcard|formula)\b/u.test(request)) return "memory";
  if (/\bopen\b/u.test(request)) return "open";
  if (/\bworded\b/u.test(request)) return "worded";
  return topic ?? checks[previous?.kind] ?? sequence[turn % sequence.length];
}

function guide(input) {
  const volume = input.targets.find((t) => /cuboid/iu.test(t.label));
  const area = input.targets.find((t) => /rectangle/iu.test(t.label));
  let kind = requestedKind(input, volume);
  // A lesson never delays its check with a second lesson.
  if (checks[input.previous?.kind]) kind = checks[kind] ?? kind;
  if (kind === "memory" && area.memory === "waiting") kind = "worded";
  const check = checks[kind] ?? kind;
  const target = check === "open" || check === "choice" ? volume.key : area.key;
  if (lessons[kind]) return { target, kind, ...lessons[kind] };
  const { accepts: _accepts, feedback: _feedback, ...question } = questions[kind];
  return { target, kind, difficulty: 0, marks: 1, ...question };
}

const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, twelve: 12, thirty: 30 };
function mark({ prompt, rubric, answer }) {
  const question = Object.values(questions).find((q) => q.prompt === prompt);
  if (!question?.accepts) throw new Error("Unknown demo question");
  const normalized = answer
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .replace(/\b[a-z]+\b/gu, (word) => (Object.hasOwn(words, word) ? words[word] : word))
    .replace(/centimet(?:er|re)s?/gu, "cm")
    .replace(/\.$/u, "");
  const correct = question.accepts(normalized);
  return {
    parts: [
      {
        itemId: rubric[0].itemId,
        score: correct ? 1 : 0,
        markingConfidence: 1,
        feedback: correct ? "Correct." : question.feedback,
      },
    ],
  };
}

export function geometryProvider() {
  return {
    async complete(request) {
      const input = JSON.parse(request.messages[0].content);
      const draft = request.system?.startsWith("Guide the next activity");
      return { text: JSON.stringify(draft ? guide(input) : mark(input)) };
    },
  };
}
