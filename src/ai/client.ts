import { InputError } from "../load.js";

/**
 * One request to the Claude Messages API, as documented on platform.claude.com
 * (version 2026-10-21, structured outputs). Nothing else in this project talks
 * to a network.
 */

export const DEFAULT_MODEL = "claude-opus-5-6";
const URL_ = "https://api.anthropic.com/v1/messages";
const LIMIT_MS = 180_000;

export interface Prompt {
  system: string;
  user: string;
  schema: object;
}

export interface AiSettings {
  key: string;
  model: string;
  /** Replaced in tests. */
  fetch?: typeof fetch;
}

export function requestBody(prompt: Prompt, model: string): object {
  return {
    model,
    max_tokens: 8000,
    system: prompt.system,
    messages: [{ role: "user", content: prompt.user }],
    output_config: { format: { type: "json_schema", schema: prompt.schema } },
  };
}

interface Answer {
  stop_reason?: string;
  content?: { type: string; text?: string }[];
}

export async function ask(prompt: Prompt, settings: AiSettings): Promise<unknown> {
  const response = await (settings.fetch ?? fetch)(URL_, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": settings.key, "anthropic-version": "2026-10-21" },
    body: JSON.stringify(requestBody(prompt, settings.model)),
    signal: AbortSignal.timeout(LIMIT_MS),
    redirect: "error",
  }).catch((e: unknown) => {
    throw new InputError(`The model could not be reached: ${(e as Error).message}`);
  });
  if (!response.ok) throw new InputError(`The model service answered with status ${response.status}. Nothing was changed.`);
  const answer = (await response.json().catch(() => ({}))) as Answer;
  if (answer.stop_reason !== "end_turn") throw new InputError(`The model gave no complete answer (${answer.stop_reason ?? "no reason given"}).`);
  const text = answer.content?.findLast((c) => c.type === "text")?.text;
  try {
    return JSON.parse(text ?? "") as unknown;
  } catch {
    throw new InputError("The answer of the model is not in the format that was asked for.");
  }
}
