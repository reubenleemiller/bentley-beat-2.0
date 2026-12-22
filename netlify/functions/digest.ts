import type { Handler } from '@netlify/functions';
import { processDigests } from '../../src/lib/digest';

export const handler: Handler = async () => {
  try { const result = await processDigests(); return { statusCode: 200, body: JSON.stringify(result) }; }
  catch (error) { return { statusCode: 500, body: JSON.stringify({ error: error instanceof Error ? error.message : 'Digest failed' }) }; }
};
