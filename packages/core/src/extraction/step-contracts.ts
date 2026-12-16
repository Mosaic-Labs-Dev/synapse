// What each checkpointed extraction step asks the model (#137). A step's
// checkpoint key includes its system prompts and reply schemas, so an update
// that changes either recomputes the step instead of replaying old output.
// Changes to the code that checks or reshapes a reply are not seen here:
// those still need a CHECKPOINT_VERSION bump in checkpoints.ts.
import { z } from "zod";
import { Classification, CLASSIFY_SYSTEM } from "./classify.js";
import { INFER_SYLLABUS_SYSTEM, SyllabusNaming } from "./emergent-syllabus.js";
import {
  LECTURE_ITEMS_SYSTEM,
  LectureExtraction,
  MARK_SCHEME_ITEMS_SYSTEM,
  SUPERVISION_ITEMS_SYSTEM,
} from "./lecture-items.js";
import { LinkReply, LINKS_SYSTEM } from "./links.js";
import { MERGE_SYSTEM, MergeJudgement } from "./merge.js";
import {
  PAPER_STRUCTURE_SYSTEM,
  PAPER_TAG_SYSTEM,
  PaperStructure,
  PaperTagging,
} from "./past-papers.js";
import { SYLLABUS_SYSTEM, SyllabusContent } from "./syllabus.js";

export type CheckpointedStep =
  "classify" | "syllabus" | "items" | "merge" | "links" | "inferred-syllabus" | "paper";

interface StepContract {
  prompts: string[];
  replies: unknown[];
}

const contract = (prompts: string[], replies: z.ZodType[]): StepContract => ({
  prompts,
  replies: replies.map((schema) => z.toJSONSchema(schema, { unrepresentable: "any" })),
});

/** Mutable only so tests can simulate an updated prompt. */
export const STEP_CONTRACTS: Record<CheckpointedStep, StepContract> = {
  classify: contract([CLASSIFY_SYSTEM], [Classification]),
  syllabus: contract([SYLLABUS_SYSTEM], [SyllabusContent]),
  items: contract(
    [LECTURE_ITEMS_SYSTEM, SUPERVISION_ITEMS_SYSTEM, MARK_SCHEME_ITEMS_SYSTEM],
    [LectureExtraction],
  ),
  merge: contract([MERGE_SYSTEM], [MergeJudgement]),
  links: contract([LINKS_SYSTEM], [LinkReply]),
  "inferred-syllabus": contract([INFER_SYLLABUS_SYSTEM], [SyllabusNaming]),
  paper: contract([PAPER_STRUCTURE_SYSTEM, PAPER_TAG_SYSTEM], [PaperStructure, PaperTagging]),
};
