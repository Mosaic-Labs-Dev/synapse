// Bind values separately from the column names below. Prepare each insert
// once per upload, including on courses with many paper parts and links.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { MapData } from "./map-data.js";
import { utcNow, uuidv7 } from "./ids.js";

/** Writes a new course and returns its id. */
export function writeMap(db: DatabaseSync, learner: string, data: MapData, name = ""): string {
  const { syllabus, map } = data;
  const course = uuidv7();
  const now = utcNow();
  db.prepare(
    `INSERT INTO courses
    (id, learner_id, name, title, academic_year, exam_format, syllabus_source, syllabus_file, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    course,
    learner,
    name,
    syllabus.courseTitle,
    syllabus.academicYear,
    syllabus.examFormat,
    syllabus.source,
    syllabus.fileName,
    now,
    now,
  );

  function writer(table: string, columns: string) {
    const values = columns
      .split(",")
      .map(() => "?")
      .join(", ");
    const insert = db.prepare(`INSERT INTO ${table}
      (id, learner_id, course_id, created_at, updated_at, ${columns}) VALUES (?, ?, ?, ?, ?, ${values})`);
    return (...row: SQLInputValue[]) => insert.run(uuidv7(), learner, course, now, now, ...row);
  }

  const file = writer("source_files", "position, file_name, kind, number, year, timed_reserved");
  data.files.forEach((f, i) =>
    file(
      i,
      f.fileName,
      f.kind,
      f.number,
      f.year,
      f.reservation ? Number(f.reservation === "timed") : null,
    ),
  );
  const topic = writer("topics", "position, topic_key, title, summary, lectures");
  syllabus.topics.forEach((t, i) => topic(i, t.id, t.title, t.summary, JSON.stringify(t.lectures)));

  const item = writer(
    "items",
    "position, item_key, label, topic_key, subtopic, source_quote, source_file, source_pages, example_question",
  );
  map.items.forEach((v, i) =>
    item(
      i,
      v.id,
      v.label,
      v.topicId ?? null,
      v.subtopic ?? null,
      v.sourceQuote ?? null,
      v.source?.fileName ?? null,
      v.source ? JSON.stringify(v.source.pages) : null,
      v.exampleQuestion ?? null,
    ),
  );
  const link = writer(
    "item_links",
    "position, from_key, to_key, confidence, source, any_of_group, ambiguous",
  );
  map.edges.forEach((e, i) =>
    link(
      i,
      e.from,
      e.to,
      e.confidence,
      e.source,
      e.anyOfGroup ?? null,
      e.ambiguous === undefined ? null : Number(e.ambiguous),
    ),
  );
  const member = writer("learn_together_members", "group_position, member_position, item_key");
  map.learnTogether.forEach(({ itemIds }, group) =>
    itemIds.forEach((id, i) => member(group, i, id)),
  );
  const merged = writer(
    "item_merges",
    "position, merged_key, survivor_key, pass, reason, original_item",
  );
  data.merges.forEach((m, i) =>
    merged(i, m.mergedId, m.survivorId, m.pass, m.reason, JSON.stringify(m.merged)),
  );
  const check = writer("link_checks", "position, message");
  data.linkLog.forEach((message, i) => check(i, message));

  const paper = writer("papers", "position, file_name, sections");
  const part = writer(
    "paper_parts",
    "file_name, part_key, position, question, label, body, share, printed_marks, full_text, primary_guessed",
  );
  const tag = writer("paper_part_items", "file_name, part_key, item_key, is_primary, position");
  data.papers.forEach((p, i) => {
    paper(i, p.fileName, JSON.stringify(p.sections));
    p.parts.forEach((v, j) =>
      part(
        p.fileName,
        v.id,
        j,
        v.question,
        v.label,
        v.text,
        v.share,
        v.marks ?? null,
        v.fullText ?? null,
        p.tags[j]!.guessed ? 1 : 0,
      ),
    );
    for (const t of p.tags) {
      t.primary.forEach((id, j) => tag(p.fileName, t.partId, id, 1, j));
      t.secondary.forEach((id, j) => tag(p.fileName, t.partId, id, 0, j));
    }
  });
  return course;
}
