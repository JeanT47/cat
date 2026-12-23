/**
 * Which Mistral model runs each job. One setting per job, so a cheaper model can take a short job
 * without touching the others (see docs/10, sections 3b and 3c).
 *
 *   MISTRAL_MODEL_CHAT    assistant chat and skills
 *   MISTRAL_MODEL_INGEST  reading emails and meeting transcripts
 *   MISTRAL_MODEL_SMALL   short jobs: reword an alert, short summary (none built yet)
 *   MISTRAL_MODEL_EMBED   search by meaning (an embedding model, never a chat model)
 *
 * A job without its own setting uses MISTRAL_MODEL, then mistral-large-latest. The embedding job only falls back to mistral-embed.
 */
export type ModelTask = 'chat' | 'ingest' | 'small' | 'embed';

export const MODEL_SETTING: Record<ModelTask, string> = {
  chat: 'MISTRAL_MODEL_CHAT',
  ingest: 'MISTRAL_MODEL_INGEST',
  small: 'MISTRAL_MODEL_SMALL',
  embed: 'MISTRAL_MODEL_EMBED',
};

const DEFAULT_CHAT_MODEL = 'mistral-large-latest';
const DEFAULT_EMBED_MODEL = 'mistral-embed';

/** Name of the model that runs a job, read from the environment on each call. */
export function modelFor(task: ModelTask): string {
  const own = process.env[MODEL_SETTING[task]];
  if (own) return own;
  return task === 'embed' ? DEFAULT_EMBED_MODEL : process.env.MISTRAL_MODEL || DEFAULT_CHAT_MODEL;
}
