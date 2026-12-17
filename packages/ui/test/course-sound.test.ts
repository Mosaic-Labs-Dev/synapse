import { expect, it } from "vitest";
import { courseView } from "@synapse/ui/course";

it("gives the sound switch one name independent of playback", () => {
  const button = courseView.html.match(/<button\b[^>]*id="sound"[^>]*>/)?.[0];
  expect(button).toContain('role="switch"');
  expect(button).toContain('aria-label="Sound"');
  expect(button).toContain('aria-checked="false"');
});
