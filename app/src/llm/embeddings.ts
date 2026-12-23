/**
 * Thin adapter around Mistral's embedding model: texts in, vectors out.
 * The rest of the app only knows `Embedder`, so another provider is one more small file like this one.
 */
import { Mistral } from '@mistralai/mistralai';
import { modelFor } from './models';

export interface Embedder {
  model: string;
  /** One vector per text, in the same order, and the number of tokens that were billed. */
  embed(texts: string[]): Promise<{ vectors: number[][]; tokens: number }>;
}

/** Texts sent in one request. */
const BATCH_SIZE = 64;

/** Creates the Mistral-backed `Embedder`. Throws if the API key is missing. */
export function mistralEmbedder(): Embedder {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) throw new Error('Search by meaning is not configured: set MISTRAL_API_KEY in app/.env.local.');
  const client = new Mistral({ apiKey });
  const model = modelFor('embed');

  return {
    model,
    async embed(texts) {
      const vectors: number[][] = [];
      let tokens = 0;
      for (let i = 0; i < texts.length; i += BATCH_SIZE) {
        const response = await client.embeddings.create({ model, inputs: texts.slice(i, i + BATCH_SIZE) });
        for (const item of response.data) {
          if (!item.embedding) throw new Error('Mistral returned an item without a vector.');
          vectors.push(item.embedding);
        }
        tokens += response.usage?.promptTokens ?? 0;
      }
      if (vectors.length !== texts.length) throw new Error('Mistral returned a different number of vectors than texts.');
      return { vectors, tokens };
    },
  };
}
