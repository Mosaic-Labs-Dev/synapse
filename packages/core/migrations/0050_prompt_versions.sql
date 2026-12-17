-- The prompt files that produced a generated question or lesson (#595), as a
-- JSON array of {"name", "version"} pairs naming packages/core/prompts/
-- <name>.v<version>.txt. NULL when the content did not come from a prompt
-- file, such as questions written in chat or rows from before this migration.
-- Never edit this file once merged: add a new numbered migration.
ALTER TABLE content_cache ADD COLUMN prompts TEXT;
ALTER TABLE questions ADD COLUMN prompts TEXT;
