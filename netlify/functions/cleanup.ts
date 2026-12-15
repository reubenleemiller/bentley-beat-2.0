import type { Handler } from '@netlify/functions';
import { cleanupUnusedData } from '../../src/lib/cleanup';

export const handler: Handler = async () => {
  try { return { statusCode: 200, body: JSON.stringify(await cleanupUnusedData()) }; }
  catch (error) { return { statusCode: 500, body: JSON.stringify({ error: error instanceof Error ? error.message : 'Cleanup failed' }) }; }
};
