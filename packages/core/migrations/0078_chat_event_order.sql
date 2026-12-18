-- ADR-0089, A16. UUIDv7 supplies identity. These positions record insertion
-- order separately for each learner and stream. Preserve older rows as NULL.
-- SQLite holds the writer through each insert, including its trigger.
ALTER TABLE questions ADD COLUMN event_position INTEGER CHECK (event_position > 0);
CREATE UNIQUE INDEX questions_position ON questions (learner_id, event_position);
CREATE TRIGGER position_question AFTER INSERT ON questions WHEN NEW.event_position IS NULL
BEGIN
  UPDATE questions SET event_position = (
    SELECT COALESCE(MAX(event_position), 0) + 1 FROM questions WHERE learner_id = NEW.learner_id
  ) WHERE id = NEW.id;
END;

-- Chat answers and explicit attempts share this stream.
ALTER TABLE answers ADD COLUMN event_position INTEGER CHECK (event_position > 0);
CREATE UNIQUE INDEX answers_position ON answers (learner_id, event_position);
CREATE TRIGGER position_answer AFTER INSERT ON answers WHEN NEW.event_position IS NULL
BEGIN
  UPDATE answers SET event_position = (
    SELECT COALESCE(MAX(event_position), 0) + 1 FROM answers WHERE learner_id = NEW.learner_id
  ) WHERE id = NEW.id;
END;

ALTER TABLE notes ADD COLUMN event_position INTEGER CHECK (event_position > 0);
CREATE UNIQUE INDEX notes_position ON notes (learner_id, event_position);
CREATE TRIGGER position_note AFTER INSERT ON notes WHEN NEW.event_position IS NULL
BEGIN
  UPDATE notes SET event_position = (
    SELECT COALESCE(MAX(event_position), 0) + 1 FROM notes WHERE learner_id = NEW.learner_id
  ) WHERE id = NEW.id;
END;
