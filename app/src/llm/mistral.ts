/**
 * Thin adapter around Mistral. The rest of the app only knows `ChatModel`, so another provider
 * can replace Mistral by writing one more small file like this one.
 */
import { Mistral } from '@mistralai/mistralai';
import { modelFor, type ModelTask } from './models';

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON schema of the arguments. */
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; content: string; toolCallId: string; name: string };

export interface ChatModel {
  complete(messages: ChatMessage[], tools: ToolSpec[]): Promise<{ content: string; toolCalls: ToolCall[] }>;
}

/** True when a Mistral API key is set, so the assistant and the inbox extraction can run. */
export const llmConfigured =(): boolean => Boolean(process.env.MISTRAL_API_KEY);

/** Creates the Mistral-backed `ChatModel` for a job (model chosen by `modelFor`, temperature 0.2). Throws if the API key is missing. */
export function mistralModel(task: Exclude<ModelTask, 'embed'> = 'chat'): ChatModel {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) throw new Error('The assistant is not configured: set MISTRAL_API_KEY in app/.env.local.');
  const client = new Mistral({ apiKey });
  const model = modelFor(task);

  return {
    async complete(messages, tools) {
      const response = await client.chat.complete({
        model,
        temperature: 0.2,
        messages: messages.map((m) => {
          if (m.role === 'assistant') {
            return { role: 'assistant' as const, content: m.content, toolCalls: m.toolCalls?.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: JSON.stringify(c.arguments) } })) };
          }
          if (m.role === 'tool') return { role: 'tool' as const, content: m.content, toolCallId: m.toolCallId, name: m.name };
          return m;
        }),
        tools: tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.parameters } })),
        toolChoice: tools.length ? 'auto' : undefined,
      });
      const message = response.choices?.[0]?.message;
      const content = typeof message?.content === 'string' ? message.content : (message?.content ?? []).map((c) => ('text' in c ? c.text : '')).join('');
      const toolCalls = (message?.toolCalls ?? []).map((c, i): ToolCall => ({
        id: c.id ?? `call-${i}`,
        name: c.function.name,
        arguments: typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : c.function.arguments,
      }));
      return { content, toolCalls };
    },
  };
}
