import { LlmOutputError } from "@synapse/core";

// Do not forward SDK messages, prompts, local paths or credential fragments.
export function studyError(error: unknown) {
  if (error instanceof LlmOutputError) return "The model’s reply failed validation. Try again.";
  if (!error || typeof error !== "object") return;
  // node:sqlite exposes the SQLite primary result code separately.
  // https://www.sqlite.org/rescode.html#full
  if (
    "code" in error &&
    (error.code === "ENOSPC" ||
      error.code === "SQLITE_FULL" ||
      (error.code === "ERR_SQLITE_ERROR" && "errcode" in error && error.errcode === 13))
  )
    return "Local storage is full. Free some space before retrying.";
  if (!("status" in error)) return;
  switch (error.status) {
    case 401:
      return "Check your API key in .env and restart Vanilla.";
    case 403:
    case 404:
      return "Check model access with your provider, then restart Vanilla.";
    case 429:
      return "Your provider reached a usage limit. Check your quota or retry later.";
    case 503:
      return "Your model is unavailable. Try again later.";
  }
}
