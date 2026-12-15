// Sends one tiny request through the configured LLM provider, to check the
// key and model work. Prints only the provider, model reply and timing,
// never the key.  Run: npm run smoke:llm

import { llmFromEnv } from "./llm-provider.js";

const { provider, llm, missingKey } = llmFromEnv();
if (!llm) {
  console.error(`${missingKey} is not set. Add it to .env (see .env.example).`);
  process.exit(1);
}

const started = Date.now();
const { text } = await llm.complete({
  system: "Reply with exactly one word.",
  messages: [{ role: "user", content: "Say ok." }],
  maxTokens: 500,
});
console.log(`${provider} replied "${text.trim()}" in ${Date.now() - started} ms`);
