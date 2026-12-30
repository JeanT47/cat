/**
 * Updates the search-by-meaning index from the command line: `npm run embeddings`.
 * `npm run embeddings -- person` sends only the profiles (kinds: person, role, deal).
 * Reads MISTRAL_API_KEY (and the model settings) from app/.env.local, sends only new or changed texts, prints what it did.
 */
import fs from 'node:fs';

if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local');

async function main() {
  const { embeddingStatus, syncEmbeddings } = await import('../services/embeddings');
  const before = embeddingStatus();
  console.log(`Embedding model: ${before.model}. To update: ${before.pending} of ${before.kinds.reduce((s, k) => s + k.total, 0)} items.`);
  const kinds = process.argv.slice(2).filter((k): k is 'person' | 'role' | 'deal' => ['person', 'role', 'deal'].includes(k));
  const result = await syncEmbeddings('command-line', undefined, undefined, kinds.length ? kinds : undefined);
  console.log(`Updated ${result.embedded}, unchanged ${result.unchanged}, removed ${result.removed}. Tokens used: ${result.tokens}.`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
